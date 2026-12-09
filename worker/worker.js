/* ==========================================================================
   sistemapaulo-api — Cloudflare Worker (D1)
   Armazenamento e sincronização do Caderno de Obras.
   O site continua no GitHub Pages; este Worker só guarda os dados.
   --------------------------------------------------------------------------
   Binding necessário (Settings → Bindings do Worker):
     DB → D1 database "sistemapaulo-db"
   Variável opcional (Settings → Variables):
     ALLOWED_ORIGINS → ex.: https://pedrosindeaux-dot.github.io
       (se ausente, usa o padrão abaixo)

   Não há segredo para configurar no painel. O usuário, o hash da senha
   (PBKDF2) e a chave que assina os tokens ficam na tabela "config" do D1:
     usuario_login, senha_sal, senha_hash, senha_versao, trocar_senha,
     token_segredo
   Com trocar_senha = 1 (senha padrão), o token só serve para trocar a
   senha; a sincronização fica bloqueada até a troca.

   Rotas:
     GET  /api/status                 → { ok, configurado }
     POST /api/login  {login, senha}  → { token, total, trocarSenha, usuario }
     POST /api/senha  {senhaAtual, novaSenha} → { token }
     POST /api/sync   {cursor, mudancas[]} → { cursor, mudancas[] }

   Modelo: cada registro (obra, fornecedor, fiscal) é um documento JSON.
   Vence a versão com "atualizadoEm" mais recente; exclusões viram
   marcações (excluido = 1) para propagar entre aparelhos.
   ========================================================================== */

const ORIGENS_PADRAO = ['https://pedrosindeaux-dot.github.io'];
const COLECOES = ['obra', 'fornecedor', 'fiscal'];
const TOKEN_DIAS = 365;
const PBKDF2_ITER = 20000;
const MAX_MUDANCAS = 2000;
const MAX_BYTES_DOC = 200 * 1024;
const SENHA_PADRAO = '123456';

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/* ---------------- utilitários ---------------- */
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s) => new TextDecoder().decode(
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const aleatorio = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmac(chave, dados) {
  const k = await crypto.subtle.importKey('raw', enc.encode(chave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(dados)));
}

async function pbkdf2(senha, sal) {
  const k = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sal), iterations: PBKDF2_ITER }, k, 256);
  return b64url(bits);
}

function json(dados, status = 200, headers = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}

function cors(env, req) {
  const origem = req.headers.get('Origin') || '';
  const extras = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const permitidas = [...ORIGENS_PADRAO, ...extras];
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  const ok = permitidas.includes(origem) || local;
  return {
    'Access-Control-Allow-Origin': ok ? origem : permitidas[0],
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

/* ---------------- banco ---------------- */
let esquemaPronto = false;
async function garantirEsquema(env) {
  if (esquemaPronto) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS config (
      chave TEXT PRIMARY KEY,
      valor TEXT NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS docs (
      colecao TEXT NOT NULL,
      id TEXT NOT NULL,
      dados TEXT,
      atualizado_em TEXT NOT NULL,
      excluido INTEGER NOT NULL DEFAULT 0,
      seq INTEGER NOT NULL,
      PRIMARY KEY (colecao, id))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_docs_seq ON docs (seq)')
  ]);
  esquemaPronto = true;
}

async function lerConfig(env, chave) {
  return env.DB.prepare('SELECT valor FROM config WHERE chave = ?').bind(chave).first('valor');
}

/* ---------------- autenticação ---------------- */
async function criarToken(env, segredo, versao, trocar = false) {
  const payload = b64url(enc.encode(JSON.stringify({ v: versao, t: trocar ? 1 : 0, exp: Date.now() + TOKEN_DIAS * 864e5 })));
  return `${payload}.${await hmac(segredo, payload)}`;
}

async function exigirToken(env, req, { permitirTroca = false } = {}) {
  const h = req.headers.get('Authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [payload, assinatura] = tok.split('.');
  const segredo = await lerConfig(env, 'token_segredo');
  if (!payload || !assinatura || !segredo) throw new HttpError(401, 'Sessão inválida. Conecte de novo.');
  if (!iguais(assinatura, await hmac(segredo, payload))) throw new HttpError(401, 'Sessão inválida. Conecte de novo.');
  let dados;
  try { dados = JSON.parse(deB64url(payload)); } catch { throw new HttpError(401, 'Sessão inválida.'); }
  if (Date.now() > dados.exp) throw new HttpError(401, 'Sessão expirada. Conecte de novo.');
  // Trocar a senha invalida todos os tokens antigos
  const versao = Number(await lerConfig(env, 'senha_versao')) || 1;
  if (dados.v !== versao) throw new HttpError(401, 'A senha foi alterada. Entre de novo.');
  if (dados.t && !permitirTroca) throw new HttpError(403, 'Troque a senha padrão antes de continuar.');
}

async function totalDocs(env) {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM docs WHERE excluido = 0').first('n')) || 0;
}

async function login(env, req) {
  const { login: usuario, senha } = await req.json().catch(() => ({}));
  const loginSalvo = await lerConfig(env, 'usuario_login');
  const sal = await lerConfig(env, 'senha_sal');
  const hash = await lerConfig(env, 'senha_hash');
  if (!loginSalvo || !sal || !hash) throw new HttpError(503, 'O acesso ainda não foi configurado.');

  const loginOk = String(usuario || '').trim().toLowerCase() === loginSalvo.toLowerCase();
  const senhaOk = iguais(hash, await pbkdf2(String(senha || ''), sal));
  if (!loginOk || !senhaOk) {
    await new Promise((r) => setTimeout(r, 800)); // freia tentativas
    throw new HttpError(401, 'Usuário ou senha incorretos.');
  }
  const trocar = (await lerConfig(env, 'trocar_senha')) === '1';
  const versao = Number(await lerConfig(env, 'senha_versao')) || 1;
  const token = await criarToken(env, await lerConfig(env, 'token_segredo'), versao, trocar);
  return json({ token, total: await totalDocs(env), trocarSenha: trocar, usuario: loginSalvo });
}

async function trocarSenha(env, req) {
  await exigirToken(env, req, { permitirTroca: true });
  const { senhaAtual, novaSenha } = await req.json().catch(() => ({}));
  const sal = await lerConfig(env, 'senha_sal');
  if (!iguais(await lerConfig(env, 'senha_hash'), await pbkdf2(String(senhaAtual || ''), sal))) {
    throw new HttpError(400, 'A senha atual está incorreta.');
  }
  const nova = String(novaSenha || '');
  if (nova.length < 6) throw new HttpError(400, 'A nova senha precisa de pelo menos 6 caracteres.');
  if (nova === SENHA_PADRAO || nova === String(senhaAtual || '')) {
    throw new HttpError(400, 'Escolha uma senha diferente da atual e da senha padrão.');
  }
  const novoSal = aleatorio(16);
  const versao = (Number(await lerConfig(env, 'senha_versao')) || 1) + 1;
  await env.DB.batch([
    env.DB.prepare('UPDATE config SET valor = ? WHERE chave = ?').bind(novoSal, 'senha_sal'),
    env.DB.prepare('UPDATE config SET valor = ? WHERE chave = ?').bind(await pbkdf2(nova, novoSal), 'senha_hash'),
    env.DB.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor')
      .bind('senha_versao', String(versao)),
    env.DB.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor')
      .bind('trocar_senha', '0')
  ]);
  const token = await criarToken(env, await lerConfig(env, 'token_segredo'), versao);
  return json({ token });
}

/* ---------------- sincronização ---------------- */
function validarMudanca(m) {
  if (!m || typeof m !== 'object') throw new HttpError(400, 'Mudança inválida.');
  if (!COLECOES.includes(m.colecao)) throw new HttpError(400, `Coleção inválida: ${m.colecao}`);
  const id = String(m.id || '');
  if (!id || id.length > 100) throw new HttpError(400, 'Registro sem id.');
  const em = String(m.atualizadoEm || '');
  if (!/^\d{4}-\d{2}-\d{2}T/.test(em)) throw new HttpError(400, 'Registro sem data de atualização.');
  const excluido = m.excluido ? 1 : 0;
  const dados = excluido ? null : JSON.stringify(m.dados ?? {});
  if (dados && dados.length > MAX_BYTES_DOC) throw new HttpError(413, 'Registro grande demais.');
  return { colecao: m.colecao, id, em, excluido, dados };
}

async function sync(env, req) {
  await exigirToken(env, req);
  const corpo = await req.json().catch(() => ({}));
  const cursor = Math.max(0, Number(corpo.cursor) || 0);
  const mudancas = Array.isArray(corpo.mudancas) ? corpo.mudancas : [];
  if (mudancas.length > MAX_MUDANCAS) throw new HttpError(413, 'Mudanças demais de uma vez.');

  if (mudancas.length) {
    // Cada gravação recebe um "seq" crescente; só grava se for mais nova que a do servidor.
    const stmts = mudancas.map(validarMudanca).map((m) => env.DB.prepare(`
      INSERT INTO docs (colecao, id, dados, atualizado_em, excluido, seq)
      VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM docs))
      ON CONFLICT (colecao, id) DO UPDATE SET
        dados = excluded.dados,
        atualizado_em = excluded.atualizado_em,
        excluido = excluded.excluido,
        seq = (SELECT COALESCE(MAX(seq), 0) + 1 FROM docs)
      WHERE excluded.atualizado_em > docs.atualizado_em`)
      .bind(m.colecao, m.id, m.dados, m.em, m.excluido));
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  }

  const { results } = await env.DB.prepare(
    'SELECT colecao, id, dados, atualizado_em, excluido, seq FROM docs WHERE seq > ? ORDER BY seq'
  ).bind(cursor).all();

  const novoCursor = results.length ? results[results.length - 1].seq : cursor;
  return json({
    cursor: novoCursor,
    mudancas: results.map((r) => ({
      colecao: r.colecao,
      id: r.id,
      atualizadoEm: r.atualizado_em,
      excluido: Boolean(r.excluido),
      dados: r.excluido ? null : JSON.parse(r.dados)
    }))
  });
}

/* ---------------- roteador ---------------- */
export default {
  async fetch(req, env) {
    const headers = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      if (!env.DB) throw new HttpError(500, 'Worker sem o binding DB (D1 "sistemapaulo-db").');
      await garantirEsquema(env);
      const { pathname } = new URL(req.url);
      const rota = pathname.replace(/\/+$/, '');
      let res;
      if (rota === '' || rota === '/api' || rota === '/api/status') {
        res = json({ app: 'sistemapaulo-api', ok: true, configurado: Boolean(await lerConfig(env, 'usuario_login')) });
      } else if (rota === '/api/login' && req.method === 'POST') {
        res = await login(env, req);
      } else if (rota === '/api/senha' && req.method === 'POST') {
        res = await trocarSenha(env, req);
      } else if (rota === '/api/sync' && req.method === 'POST') {
        res = await sync(env, req);
      } else {
        throw new HttpError(404, 'Rota não encontrada.');
      }
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e.status || 500;
      let msg = e.message || 'Erro interno.';
      if (/limit|exceeded/i.test(msg) && status === 500) msg = 'Limite do Cloudflare atingido. Tente mais tarde.';
      return json({ erro: msg }, status, headers);
    }
  }
};
