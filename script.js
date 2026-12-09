/* =========================================================
   👷 Caderno de Obras — script.js
   Dados salvos no navegador (localStorage). Use Backup/Restaurar
   para levar os dados para outro computador/celular.
   ========================================================= */

'use strict';

/* ---------------------------------------------------------
   CONFIGURAÇÕES — edite aqui os padrões institucionais
   --------------------------------------------------------- */
const CONFIG = {
  storageKey: 'caderno_obras_v4',
  storageKeysAntigas: ['diario_obra_registros_v3'], // migra dados do "Diário de Obra"
  storageKeyFornecedores: 'caderno_obras_fornecedores_v1',
  storageKeyFiscais: 'caderno_obras_fiscais_v1',
  sync: {
    // Endereço do Worker no Cloudflare (sistemapaulo-api)
    url: 'https://sistemapaulo-api.pedrosindeaux.workers.dev',
    storageKey: 'caderno_obras_sync_v1',
    // Usado só enquanto o Worker publicado não confere o usuário no servidor
    usuario: 'paulosindeaux',
    senhaPadrao: '123456',
    intervaloMs: 60000,
    esperaMs: 1500
  },
  ata: {
    numeroProvisorio: 'XXX',
    unidade: '1717',
    localEmissao: 'Fortaleza - CE',
    classificacao: 'Interno',
    imagemCabecalho: 'assets/cabecalho-ata.jpg',
    horaReuniao: '10:00',
    emailContato: '1717_cotacao@bnb.gov.br',
    fiscalCargo: 'Engenheiro Civil',
    horarioExecucao: 'na semana de 08:00hs às 18:00hs, e aos finais de semana 07:00hs às 17:00hs'
  }
};

const STATUS = [
  { valor: 'planejamento', rotulo: 'Em Planejamento', cor: '#c98a00' },
  { valor: 'andamento', rotulo: 'Em Andamento', cor: '#0a7fb0' },
  { valor: 'pausado', rotulo: 'Pausado', cor: '#b04a7a' },
  { valor: 'finalizado', rotulo: 'Finalizado', cor: '#2f8f4e' }
];

const TRAMITACAO_FISCAL = {
  nao_iniciado: 'Pendente',
  encaminhada_isabele: 'Encaminhada a Isabele',
  anexada_ged: 'Anexada no GED',
  ata_assinada: 'Ata assinada'
};

const ASSINATURA_FORNECEDOR = {
  nao: 'Não enviado',
  enviado: 'Enviado para fornecedor',
  sim: 'Assinado'
};

const ART_ETAPAS = [
  { valor: 'art_cobrada', rotulo: 'ART cobrada' },
  { valor: 'rascunho_encaminhado', rotulo: 'Rascunho encaminhado' },
  { valor: 'rascunho_correcao', rotulo: 'Rascunho enviado para correção' },
  { valor: 'rascunho_definitivo', rotulo: 'Rascunho enviado para definitivo' },
  { valor: 'art_definida', rotulo: 'ART definida' }
];

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
  'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
  'quinta-feira', 'sexta-feira', 'sábado'];

/* ---------------------------------------------------------
   Dados de exemplo (usados só se não houver nada salvo)
   --------------------------------------------------------- */
const DADOS_EXEMPLO = [
  {
    uid: 'exemplo-obr-2026-001', // uid fixo: permite descartar o exemplo ao conectar na nuvem
    id: 'OBR-2026-001',
    af: 'AF 2026/419',
    status: 'andamento',
    estado: 'MG',
    cidade: 'Januária',
    valorInicial: 185000,
    pastaServidor: '',
    objeto: 'serviços de alteração de leiaute no imóvel utilizado pela Agência Januária – MG.',
    agencia: { nome: 'Agência Januária', gerente: 'Carlos Eduardo Mendes', contato: '(38) 98877-1122' },
    fiscal: { nome: 'Mauro César do Nascimento', matricula: 'F086096', email: '1717_cotacao@bnb.gov.br', contato: '(85) 9 9857-1695' },
    fornecedor: {
      empresa: 'DECORA VIDROS LTDA', cnpj: '10.513.493/0001-17', representante: 'Márcio Gonçalves',
      contato: '(38) 99988-7766', email: 'contato@decoravidros.com.br'
    },
    datas: { prazoInicial: '2026-08-03', prazoFinal: '2026-10-17', realInicial: '', realFinal: '' },
    aditivo: { possui: false, tipo: '', diasPrazo: 0, valorAditivo: 0, justificativa: '' },
    ata: {
      numero: 'XXX',
      fase: 'elaborando',
      minhaAssinatura: 'sim',
      assinaturaFornecedor: 'nao',
      assinaturaFiscal: 'encaminhada_isabele',
      dataReuniao: '2026-06-23',
      horaReuniao: '10:00',
      auxiliarNome: 'Francisca Nycole Lira Aguiar',
      auxiliarCargo: 'Arquiteta e Urbanista',
      auxiliarMatricula: 'C021219',
      auxiliarContato: '(85) 9 9439-7608'
    }
  }
];

/* ---------------------------------------------------------
   Estado
   --------------------------------------------------------- */
let obras = [];
const cadastros = { fornecedor: [], fiscal: [] };
const expandidos = new Set();
let ultimoFoco = null;

const $ = (id) => document.getElementById(id);

/* =========================================================
   Utilitários
   ========================================================= */
function escapeHTML(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function gerarUid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Data local (não UTC) no formato AAAA-MM-DD — evita "virar o dia" após 21h no Brasil. */
function hojeISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function dataValida(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function formatarMoeda(valor) {
  const num = Number(valor) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function parseMoeda(texto) {
  if (typeof texto === 'number') return texto;
  if (!texto) return 0;
  const limpo = String(texto).replace(/[^\d,-]/g, '').replace(',', '.');
  return parseFloat(limpo) || 0;
}

function aplicarMascaraMoeda(input) {
  if (!input) return;
  input.addEventListener('input', () => {
    const digitos = input.value.replace(/\D/g, '').slice(0, 15);
    input.value = digitos ? formatarMoeda(Number(digitos) / 100) : '';
  });
}

function formatarDataBR(dataStr) {
  if (!dataValida(dataStr)) return '—';
  const [ano, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}/${ano}`;
}

function dataPorExtenso(dataStr) {
  if (!dataValida(dataStr)) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

function diaSemana(dataStr) {
  if (!dataValida(dataStr)) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return DIAS_SEMANA[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()];
}

function diferencaDias(deStr, ateStr) {
  if (!dataValida(deStr) || !dataValida(ateStr)) return null;
  const [a1, m1, d1] = deStr.split('-').map(Number);
  const [a2, m2, d2] = ateStr.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

function somarDias(dataStr, dias) {
  if (!dataValida(dataStr) || !dias) return dataStr;
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  d.setUTCDate(d.getUTCDate() + Number(dias));
  return d.toISOString().slice(0, 10);
}

function plural(n, singular, pluralStr) {
  return `${n} ${Math.abs(n) === 1 ? singular : pluralStr}`;
}

/** "AF 2026/419" fica como está; "2026/419" vira "AF 2026/419". */
function rotuloAF(af) {
  if (!af) return '—';
  return /^AF\b/i.test(af) ? af : `AF ${af}`;
}

function rotuloStatus(valor) {
  return (STATUS.find((s) => s.valor === valor) || STATUS[0]).rotulo;
}

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2800);
}

/* =========================================================
   Normalização / migração dos registros
   ========================================================= */
function txt(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function ataPadrao() {
  return {
    numero: CONFIG.ata.numeroProvisorio,
    unidade: CONFIG.ata.unidade,
    localEmissao: CONFIG.ata.localEmissao,
    fase: 'elaborando',
    minhaAssinatura: 'nao',
    assinaturaFornecedor: 'nao',
    assinaturaFiscal: 'nao_iniciado',
    dataReuniao: '',
    horaReuniao: CONFIG.ata.horaReuniao,
    emailContato: CONFIG.ata.emailContato,
    auxiliarNome: '',
    auxiliarCargo: '',
    auxiliarMatricula: '',
    auxiliarContato: '',
    fiscalCargo: CONFIG.ata.fiscalCargo,
    horarioExecucao: CONFIG.ata.horarioExecucao,
    observacoes: '',
    obsNoDocumento: false
  };
}

function normalizarAta(raw) {
  const a = Object.assign(ataPadrao(), raw && typeof raw === 'object' ? raw : {});

  // Versões antigas guardavam "Cargo - Matrícula" num único campo
  if (raw && raw.auxiliarCargoMatricula && !raw.auxiliarCargo && !raw.auxiliarMatricula) {
    const m = String(raw.auxiliarCargoMatricula).match(/^(.*?)\s*[-–]\s*([A-Za-z]?\d[\w.]*)\s*$/);
    if (m) {
      a.auxiliarCargo = m[1].trim();
      a.auxiliarMatricula = m[2].trim();
    } else {
      a.auxiliarCargo = String(raw.auxiliarCargoMatricula).trim();
    }
  }
  delete a.auxiliarCargoMatricula;

  a.numero = txt(a.numero) || CONFIG.ata.numeroProvisorio;
  a.unidade = txt(a.unidade) || CONFIG.ata.unidade;
  a.localEmissao = txt(a.localEmissao) || CONFIG.ata.localEmissao;
  a.fase = a.fase === 'elaborada' ? 'elaborada' : 'elaborando';
  a.minhaAssinatura = a.minhaAssinatura === 'sim' ? 'sim' : 'nao';
  a.assinaturaFornecedor = ASSINATURA_FORNECEDOR[a.assinaturaFornecedor] ? a.assinaturaFornecedor : 'nao';
  a.assinaturaFiscal = TRAMITACAO_FISCAL[a.assinaturaFiscal] ? a.assinaturaFiscal : 'nao_iniciado';
  a.dataReuniao = dataValida(a.dataReuniao) ? a.dataReuniao : '';
  a.horaReuniao = /^\d{2}:\d{2}$/.test(a.horaReuniao) ? a.horaReuniao : CONFIG.ata.horaReuniao;
  ['emailContato', 'auxiliarNome', 'auxiliarCargo', 'auxiliarMatricula', 'auxiliarContato',
    'fiscalCargo', 'horarioExecucao', 'observacoes'].forEach((k) => { a[k] = txt(a[k]); });
  a.obsNoDocumento = Boolean(a.obsNoDocumento);
  return a;
}

/** Lista de e-mails sem vazios/duplicados. Aceita o campo antigo "email" (texto único). */
function normalizarEmails(lista, legado) {
  const base = Array.isArray(lista) ? lista : [];
  const todos = [...base, legado].map(txt).filter(Boolean);
  const vistos = new Set();
  return todos.filter((e) => {
    const k = e.toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

function normalizarArt(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const notas = {};
  const datas = {};
  ART_ETAPAS.forEach(({ valor }) => {
    notas[valor] = txt(r.notas?.[valor]);
    datas[valor] = dataValida(r.datas?.[valor]) ? r.datas[valor] : '';
  });
  return {
    etapa: ART_ETAPAS.some((e) => e.valor === r.etapa) ? r.etapa : '',
    notas,
    datas
  };
}

function rotuloEtapaArt(valor) {
  const e = ART_ETAPAS.find((x) => x.valor === valor);
  return e ? e.rotulo : 'Não iniciada';
}

function normalizarObra(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const datas = o.datas || {};
  const ad = o.aditivo || {};
  const tipo = ['prazo', 'valor', 'ambos'].includes(ad.tipo) ? ad.tipo : '';

  return {
    uid: txt(o.uid) || gerarUid(),
    id: txt(o.id),
    af: txt(o.af),
    status: STATUS.some((s) => s.valor === o.status) ? o.status : 'planejamento',
    estado: txt(o.estado).toUpperCase(),
    cidade: txt(o.cidade),
    valorInicial: Number(o.valorInicial) || 0,
    pastaServidor: txt(o.pastaServidor),
    objeto: txt(o.objeto),
    agencia: { nome: txt(o.agencia?.nome), gerente: txt(o.agencia?.gerente), contato: txt(o.agencia?.contato) },
    fiscal: {
      nome: txt(o.fiscal?.nome), matricula: txt(o.fiscal?.matricula),
      email: txt(o.fiscal?.email), contato: txt(o.fiscal?.contato)
    },
    fornecedor: (() => {
      const emails = normalizarEmails(o.fornecedor?.emails, o.fornecedor?.email);
      return {
        empresa: txt(o.fornecedor?.empresa), cnpj: txt(o.fornecedor?.cnpj),
        representante: txt(o.fornecedor?.representante), contato: txt(o.fornecedor?.contato),
        emails,
        email: emails[0] || '' // mantido por compatibilidade com backups antigos
      };
    })(),
    observacoes: txt(o.observacoes),
    art: normalizarArt(o.art),
    datas: {
      prazoInicial: dataValida(datas.prazoInicial) ? datas.prazoInicial : '',
      prazoFinal: dataValida(datas.prazoFinal) ? datas.prazoFinal : '',
      realInicial: dataValida(datas.realInicial) ? datas.realInicial : '',
      realFinal: dataValida(datas.realFinal) ? datas.realFinal : ''
    },
    aditivo: {
      possui: Boolean(ad.possui) && Boolean(tipo),
      tipo,
      diasPrazo: Math.max(0, Number(ad.diasPrazo) || 0),
      valorAditivo: Math.max(0, Number(ad.valorAditivo) || 0),
      justificativa: txt(ad.justificativa)
    },
    ata: normalizarAta(o.ata),
    criadoEm: o.criadoEm || new Date().toISOString(),
    atualizadoEm: o.atualizadoEm || o.criadoEm || new Date().toISOString()
  };
}

/* =========================================================
   Persistência
   ========================================================= */
function lerStorage(chave) {
  try {
    const salvo = localStorage.getItem(chave);
    if (!salvo) return null;
    const parsed = JSON.parse(salvo);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    console.error('Erro ao ler dados salvos:', e);
    return null;
  }
}

function carregarObras() {
  let lista = lerStorage(CONFIG.storageKey);
  let migrou = false;

  if (!lista) {
    for (const chave of CONFIG.storageKeysAntigas) {
      lista = lerStorage(chave);
      if (lista) { migrou = true; break; }
    }
  }

  const resultado = (lista || DADOS_EXEMPLO).map(normalizarObra);
  if (!lista || migrou) gravarStorage(resultado);
  if (migrou) setTimeout(() => toast('Dados do antigo Diário de Obra importados ✅'), 400);
  return resultado;
}

function gravarStorage(lista) {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(lista));
    agendarSync();
    return true;
  } catch (e) {
    console.error('Erro ao salvar:', e);
    toast('⚠️ Não foi possível salvar no navegador. Faça um backup agora.');
    return false;
  }
}

function salvarERenderizar() {
  gravarStorage(obras);
  atualizarOpcoesLocalidade();
  renderizarTudo();
}

/* =========================================================
   Cadastros (Fornecedores e Fiscais)
   Cada cadastro fica numa chave própria do localStorage.
   O vínculo com as obras é calculado na hora:
   fornecedor → CNPJ (ou nome, se faltar CNPJ);
   fiscal → matrícula (ou nome, se faltar matrícula).
   ========================================================= */
function soDigitos(v) {
  return String(v || '').replace(/\D/g, '');
}

function chaveNome(v) {
  return txt(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}

const CAD_CFG = {
  fornecedor: {
    storageKey: CONFIG.storageKeyFornecedores,
    rotulo: 'fornecedor',
    rotuloPlural: 'fornecedores',
    normalizar(raw) {
      const r = raw && typeof raw === 'object' ? raw : {};
      return {
        uid: txt(r.uid) || gerarUid(),
        empresa: txt(r.empresa),
        cnpj: txt(r.cnpj),
        representante: txt(r.representante),
        contato: txt(r.contato),
        emails: normalizarEmails(r.emails, r.email),
        criadoEm: r.criadoEm || new Date().toISOString(),
        atualizadoEm: r.atualizadoEm || r.criadoEm || new Date().toISOString()
      };
    },
    daObra: (o) => o.fornecedor,
    vazio: (d) => !txt(d.empresa) && !soDigitos(d.cnpj),
    mesmo(a, b) {
      const ca = soDigitos(a.cnpj);
      const cb = soDigitos(b.cnpj);
      if (ca && cb) return ca === cb;
      const na = chaveNome(a.empresa);
      return Boolean(na) && na === chaveNome(b.empresa);
    },
    nome: (r) => r.empresa,
    paraObra: (r) => ({
      empresa: r.empresa, cnpj: r.cnpj, representante: r.representante,
      contato: r.contato, emails: [...r.emails], email: r.emails[0] || ''
    })
  },
  fiscal: {
    storageKey: CONFIG.storageKeyFiscais,
    rotulo: 'fiscal',
    rotuloPlural: 'fiscais',
    normalizar(raw) {
      const r = raw && typeof raw === 'object' ? raw : {};
      return {
        uid: txt(r.uid) || gerarUid(),
        nome: txt(r.nome),
        matricula: txt(r.matricula),
        email: txt(r.email),
        contato: txt(r.contato),
        criadoEm: r.criadoEm || new Date().toISOString(),
        atualizadoEm: r.atualizadoEm || r.criadoEm || new Date().toISOString()
      };
    },
    daObra: (o) => o.fiscal,
    vazio: (d) => !txt(d.nome) && !txt(d.matricula),
    mesmo(a, b) {
      const ma = txt(a.matricula).toLowerCase();
      const mb = txt(b.matricula).toLowerCase();
      if (ma && mb) return ma === mb;
      const na = chaveNome(a.nome);
      return Boolean(na) && na === chaveNome(b.nome);
    },
    nome: (r) => r.nome,
    paraObra: (r) => ({ nome: r.nome, matricula: r.matricula, email: r.email, contato: r.contato })
  }
};

function gravarCadastro(tipo) {
  try {
    localStorage.setItem(CAD_CFG[tipo].storageKey, JSON.stringify(cadastros[tipo]));
    agendarSync();
    return true;
  } catch (e) {
    console.error('Erro ao salvar cadastro:', e);
    toast('⚠️ Não foi possível salvar o cadastro no navegador. Faça um backup agora.');
    return false;
  }
}

/** Acrescenta ao cadastro os itens das obras que ainda não estão nele. Retorna quantos entraram. */
function sincronizarCadastroComObras(tipo, lista = obras) {
  const cfg = CAD_CFG[tipo];
  let novos = 0;
  lista.forEach((o) => {
    const d = cfg.daObra(o);
    if (cfg.vazio(d)) return;
    if (cadastros[tipo].some((item) => cfg.mesmo(item, d))) return;
    cadastros[tipo].push(cfg.normalizar(d));
    novos++;
  });
  return novos;
}

function carregarCadastros() {
  Object.keys(CAD_CFG).forEach((tipo) => {
    const cfg = CAD_CFG[tipo];
    let salvo = null;
    try {
      const bruto = localStorage.getItem(cfg.storageKey);
      if (bruto) {
        const parsed = JSON.parse(bruto);
        if (Array.isArray(parsed)) salvo = parsed;
      }
    } catch (e) {
      console.error('Erro ao ler cadastro:', e);
    }
    if (salvo) {
      cadastros[tipo] = salvo.map(cfg.normalizar);
    } else {
      // Primeira vez: monta o cadastro a partir das obras existentes
      cadastros[tipo] = [];
      sincronizarCadastroComObras(tipo);
      gravarCadastro(tipo);
    }
  });
}

function obrasVinculadas(tipo, item) {
  const cfg = CAD_CFG[tipo];
  return obras.filter((o) => {
    const d = cfg.daObra(o);
    return !cfg.vazio(d) && cfg.mesmo(item, d);
  });
}

function obraPorUid(uid) {
  return obras.find((o) => o.uid === uid);
}

/* =========================================================
   Regras de prazo / atraso
   ========================================================= */
function avaliarAtrasos(datas, aditivo) {
  const hoje = hojeISO();
  const temAditivoPrazo = aditivo.possui && (aditivo.tipo === 'prazo' || aditivo.tipo === 'ambos');
  const diasAditivo = temAditivoPrazo ? Number(aditivo.diasPrazo || 0) : 0;
  // Aditivo de prazo prorroga a partir do prazo final previsto
  const dataComAditivo = diasAditivo > 0 && datas.prazoFinal ? somarDias(datas.prazoFinal, diasAditivo) : null;
  const limiteFinal = dataComAditivo || datas.prazoFinal;

  // Início
  let inicio = { atrasado: false, texto: '⏳ Início ainda não registrado', classe: 'atraso-pendente' };
  if (datas.realInicial && datas.prazoInicial) {
    const d = diferencaDias(datas.prazoInicial, datas.realInicial);
    if (d > 0) inicio = { atrasado: true, texto: `⚠️ Começou com ${plural(d, 'dia', 'dias')} de atraso`, classe: 'atraso-sim' };
    else if (d === 0) inicio = { atrasado: false, texto: '✅ Começou na data prevista', classe: 'atraso-nao' };
    else inicio = { atrasado: false, texto: `✅ Começou ${plural(-d, 'dia', 'dias')} antes`, classe: 'atraso-nao' };
  } else if (datas.realInicial) {
    inicio = { atrasado: false, texto: '✅ Obra iniciada', classe: 'atraso-nao' };
  } else if (datas.prazoInicial && hoje > datas.prazoInicial) {
    const d = diferencaDias(datas.prazoInicial, hoje);
    inicio = { atrasado: true, texto: `🚨 Não iniciou — prazo vencido há ${plural(d, 'dia', 'dias')}`, classe: 'atraso-sim' };
  }

  // Término
  let fim = null;
  if (datas.realFinal && limiteFinal) {
    const d = diferencaDias(limiteFinal, datas.realFinal);
    fim = d > 0
      ? { atrasado: true, texto: `⚠️ Entregue com ${plural(d, 'dia', 'dias')} de atraso`, classe: 'atraso-sim' }
      : { atrasado: false, texto: d === 0 ? '✅ Entregue no prazo exato' : `✅ Entregue ${plural(-d, 'dia', 'dias')} antes do prazo`, classe: 'atraso-nao' };
  } else if (!datas.realFinal && limiteFinal && hoje > limiteFinal) {
    const d = diferencaDias(limiteFinal, hoje);
    fim = { atrasado: true, texto: `🚨 Prazo final estourado há ${plural(d, 'dia', 'dias')}`, classe: 'atraso-sim' };
  }

  return {
    possuiAtraso: inicio.atrasado || Boolean(fim && fim.atrasado),
    diasAditivo,
    dataComAditivo,
    inicio,
    fim
  };
}

function valorAditivoDe(obra) {
  const ad = obra.aditivo;
  return ad.possui && (ad.tipo === 'valor' || ad.tipo === 'ambos') ? Number(ad.valorAditivo || 0) : 0;
}

function rotuloAditivo(ad) {
  if (!ad.possui) return '';
  if (ad.tipo === 'prazo') return `📑 Aditivo de prazo (${ad.diasPrazo || 0} dias)`;
  if (ad.tipo === 'valor') return `📑 Aditivo de valor (${formatarMoeda(ad.valorAditivo)})`;
  return `📑 Aditivo de prazo (${ad.diasPrazo || 0} dias) e valor`;
}

/* =========================================================
   Ata — helpers
   ========================================================= */
/** Data usada em "Obra prevista para iniciar dia…": início real; se vazio, prazo inicial previsto. */
function dataInicioAta(obra) {
  if (obra.datas.realInicial) return { data: obra.datas.realInicial, real: true };
  return { data: obra.datas.prazoInicial, real: false };
}

function numeroAta(obra) {
  const a = obra.ata;
  const ano = dataValida(a.dataReuniao) ? a.dataReuniao.slice(0, 4) : String(new Date().getFullYear());
  return `${ano}/${a.unidade} – ${a.numero}`;
}

function ataProvisoria(obra) {
  return !obra.ata.numero || obra.ata.numero.toUpperCase() === CONFIG.ata.numeroProvisorio;
}

function etapasAta(ata) {
  return [
    ata.fase === 'elaborada',
    ata.minhaAssinatura === 'sim',
    ata.assinaturaFornecedor === 'sim',
    ata.assinaturaFiscal === 'ata_assinada'
  ];
}

/* =========================================================
   Filtros de localidade
   ========================================================= */
function atualizarOpcoesLocalidade() {
  const fEstado = $('filtroEstado');
  const fCidade = $('filtroCidade');
  const estadoSel = fEstado.value;
  const cidadeSel = fCidade.value;

  const estados = [...new Set(obras.map((o) => o.estado).filter(Boolean))].sort();
  fEstado.innerHTML = '<option value="">Todos</option>' +
    estados.map((uf) => `<option value="${escapeHTML(uf)}">${escapeHTML(uf)}</option>`).join('');
  fEstado.value = estados.includes(estadoSel) ? estadoSel : '';

  const base = fEstado.value ? obras.filter((o) => o.estado === fEstado.value) : obras;
  const cidades = [...new Set(base.map((o) => o.cidade).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  fCidade.innerHTML = '<option value="">Todas</option>' +
    cidades.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  fCidade.value = cidades.includes(cidadeSel) ? cidadeSel : '';
}

/* =========================================================
   Renderização
   ========================================================= */
function renderizarTudo() {
  renderizarObras();
  renderizarAtas();
  renderizarCadastros();
  atualizarDatalists();
}

function renderizarObras() {
  const termo = $('filtroBusca').value.toLowerCase().trim();
  const statusF = $('filtroStatus').value;
  const estadoF = $('filtroEstado').value;
  const cidadeF = $('filtroCidade').value;
  const atrasoF = $('filtroAtraso').value;

  let atrasadas = 0;

  const itens = obras.map((obra) => {
    const avaliacao = avaliarAtrasos(obra.datas, obra.aditivo);
    if (avaliacao.possuiAtraso) atrasadas++;
    return { obra, avaliacao };
  });

  const filtradas = itens.filter(({ obra, avaliacao }) => {
    if (statusF && obra.status !== statusF) return false;
    if (estadoF && obra.estado !== estadoF) return false;
    if (cidadeF && obra.cidade.toLowerCase() !== cidadeF.toLowerCase()) return false;
    if (atrasoF === 'atrasada' && !avaliacao.possuiAtraso) return false;
    if (atrasoF === 'no_prazo' && avaliacao.possuiAtraso) return false;
    if (termo) {
      const alvo = [obra.id, obra.af, obra.cidade, obra.estado, obra.objeto, obra.agencia.nome,
        obra.agencia.gerente, obra.fiscal.nome, obra.fiscal.matricula, obra.fornecedor.empresa,
        obra.fornecedor.cnpj, obra.fornecedor.emails.join(' '), obra.observacoes].join(' ').toLowerCase();
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });

  // KPIs
  $('kpiTotal').textContent = obras.length;
  $('kpiAndamento').textContent = obras.filter((o) => o.status === 'andamento').length;
  $('kpiAtrasadas').textContent = atrasadas;
  $('kpiFinalizadas').textContent = obras.filter((o) => o.status === 'finalizado').length;
  $('kpiPausadas').textContent = obras.filter((o) => o.status === 'pausado').length;

  renderizarGraficoStatus();

  $('obrasMeta').textContent = filtradas.length === obras.length
    ? plural(obras.length, 'obra cadastrada', 'obras cadastradas')
    : `Mostrando ${filtradas.length} de ${obras.length} obras`;

  const grid = $('obrasGrid');
  if (filtradas.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>Nenhuma obra encontrada</h3>
        <p>Ajuste os filtros ou clique em <strong>+ Nova Obra</strong> para cadastrar.</p>
      </div>`;
    return;
  }

  grid.innerHTML = filtradas.map(({ obra, avaliacao }) => cardObraHTML(obra, avaliacao)).join('');
}

function pastaHTML(caminho) {
  if (!caminho) return '<span class="sem-pasta">Sem pasta cadastrada</span>';
  if (/^https?:\/\//i.test(caminho)) {
    try {
      const url = new URL(caminho);
      return `<a href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer" class="link-pasta">📁 Abrir pasta ↗</a>`;
    } catch { /* cai no caminho de rede abaixo */ }
  }
  return `<span class="pasta-caminho" title="Caminho da pasta">📁 ${escapeHTML(caminho)}</span>
          <button type="button" class="btn-copiar" data-action="copiar" data-valor="${escapeHTML(caminho)}">Copiar</button>`;
}

function cardObraHTML(obra, av) {
  const aberto = expandidos.has(obra.uid);
  const ata = obra.ata;
  const vAditivo = valorAditivoDe(obra);
  const detalhesId = `det-${obra.uid}`;
  const local = [obra.cidade, obra.estado ? `(${obra.estado})` : ''].filter(Boolean).join(' ') || 'Local não informado';

  return `
  <article class="obra-card st-${obra.status}${aberto ? ' expandido' : ''}" data-uid="${escapeHTML(obra.uid)}">
    <div class="card-summary" role="button" tabindex="0" aria-expanded="${aberto}" aria-controls="${detalhesId}">
      <div class="card-summary-main">
        <h3 class="card-title">${escapeHTML(local)}</h3>
        <div class="card-af"><strong>${escapeHTML(rotuloAF(obra.af))}</strong></div>
        <p class="card-objeto-resumo">${escapeHTML(obra.objeto || 'Objeto não informado')}</p>
      </div>
      <span class="chevron" aria-hidden="true">▼</span>
    </div>

    <div class="card-details" id="${detalhesId}" ${aberto ? '' : 'hidden'}>
      <div class="card-tags">
        <span class="badge-status status-${obra.status}">${rotuloStatus(obra.status)}</span>
        <span class="badge-id" title="ID da obra">${escapeHTML(obra.id || 'sem ID')}</span>
        ${obra.aditivo.possui ? `<span class="badge-aditivo">${escapeHTML(rotuloAditivo(obra.aditivo))}</span>` : ''}
        ${pastaHTML(obra.pastaServidor)}
      </div>

      <div class="card-grid">
        <div class="card-col">
          <div class="finance-box">
            <div><strong>💰 Valor da obra:</strong> ${formatarMoeda(obra.valorInicial)}</div>
            ${vAditivo > 0 ? `
              <div class="finance-total">📑 Aditivo de valor: ${formatarMoeda(vAditivo)}</div>
              <div><strong>Total:</strong> ${formatarMoeda(obra.valorInicial + vAditivo)}</div>` : ''}
            ${obra.aditivo.possui && obra.aditivo.justificativa
              ? `<div class="finance-obs">${escapeHTML(obra.aditivo.justificativa)}</div>` : ''}
          </div>
          <div class="info-block">
            <span class="info-block-title">🏦 Agência</span>
            <div><strong>${escapeHTML(obra.agencia.nome || '—')}</strong></div>
            <div>Gerente: ${escapeHTML(obra.agencia.gerente || '—')} • ${escapeHTML(obra.agencia.contato || '—')}</div>
          </div>
        </div>

        <div class="card-col">
          <div class="info-block">
            <span class="info-block-title">👷 Fiscal responsável</span>
            <div><strong>${escapeHTML(obra.fiscal.nome || '—')}</strong>${obra.fiscal.matricula ? ` (Mat. ${escapeHTML(obra.fiscal.matricula)})` : ''}</div>
            <div>${escapeHTML(obra.fiscal.email || '—')} • ${escapeHTML(obra.fiscal.contato || '—')}</div>
          </div>
          <div class="info-block">
            <span class="info-block-title">🏢 Fornecedor</span>
            <div><strong>${escapeHTML(obra.fornecedor.empresa || '—')}</strong></div>
            ${obra.fornecedor.cnpj ? `<div>CNPJ: ${escapeHTML(obra.fornecedor.cnpj)}</div>` : ''}
            <div>Rep.: ${escapeHTML(obra.fornecedor.representante || '—')} • ${escapeHTML(obra.fornecedor.contato || '—')}</div>
            ${obra.fornecedor.emails.map((e) => `<div class="card-email">✉️ ${escapeHTML(e)}</div>`).join('')}
          </div>
        </div>

        <div class="card-col">
          <div class="dates-box">
            <div><strong>Prazo contratual:</strong> ${formatarDataBR(obra.datas.prazoInicial)} a ${formatarDataBR(obra.datas.prazoFinal)}</div>
            ${av.dataComAditivo ? `
              <div class="prazo-aditivado">⏱️ Prorrogado pelo aditivo (+${av.diasAditivo} dias): até ${formatarDataBR(av.dataComAditivo)}</div>` : ''}
            <div><strong>Execução real:</strong> ${formatarDataBR(obra.datas.realInicial)} a ${formatarDataBR(obra.datas.realFinal)}</div>
            <div class="alert-atraso ${av.inicio.classe}">${av.inicio.texto}</div>
            ${av.fim ? `<div class="alert-atraso ${av.fim.classe}">${av.fim.texto}</div>` : ''}
          </div>

          <div class="ata-summary-box">
            <div class="ata-summary-header">
              <span>📄 Ata ${escapeHTML(numeroAta(obra))}</span>
              <span class="ata-fase-pill fase-${ata.fase}">${ata.fase === 'elaborada' ? 'Elaborada' : 'Elaborando'}</span>
            </div>
            <div class="ata-checks">${tagsAssinaturaHTML(ata)}</div>
          </div>
        </div>
      </div>

      <div class="card-extra">
        <div class="art-box${obra.art.etapa ? ` art-${obra.art.etapa}` : ''}">
          <div class="art-box-head">
            <span class="info-block-title">📋 ART / Rascunho</span>
            <span class="art-pill${obra.art.etapa ? '' : ' vazio'}">${escapeHTML(rotuloEtapaArt(obra.art.etapa))}</span>
          </div>
          ${obra.art.etapa && obra.art.datas[obra.art.etapa] ? `<div class="art-data">desde ${formatarDataBR(obra.art.datas[obra.art.etapa])}</div>` : ''}
          ${obra.art.etapa && obra.art.notas[obra.art.etapa] ? `<div class="art-nota">${escapeHTML(obra.art.notas[obra.art.etapa])}</div>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" data-action="art">Atualizar ART</button>
        </div>
        <div class="obs-box">
          <label class="info-block-title" for="obs-${escapeHTML(obra.uid)}">📝 Observações da obra</label>
          <textarea id="obs-${escapeHTML(obra.uid)}" data-obs="${escapeHTML(obra.uid)}" rows="3"
            placeholder="Anotações gerais desta obra (salva automaticamente)">${escapeHTML(obra.observacoes)}</textarea>
          <small class="obs-status" aria-live="polite"></small>
        </div>
      </div>

      <div class="card-footer">
        <button type="button" class="btn btn-ata btn-sm" data-action="ata">📄 Ata & Assinaturas</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="art">📋 ART / Rascunho</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="preview">👁️ Ver Ata</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="editar">✏️ Editar</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="excluir">🗑️ Excluir</button>
      </div>
    </div>
  </article>`;
}

function tagsAssinaturaHTML(ata) {
  const minha = ata.minhaAssinatura === 'sim';
  const forn = ata.assinaturaFornecedor === 'sim';
  const fornEnviado = ata.assinaturaFornecedor === 'enviado';
  const fiscal = ata.assinaturaFiscal === 'ata_assinada';
  const iconeForn = forn ? ' ✅' : fornEnviado ? ' 📨' : ' ⏳';
  return `
    <span class="ata-tag${minha ? ' ok' : ''}">Minha: <strong>${minha ? 'Assinado ✅' : 'Não Assinado ⏳'}</strong></span>
    <span class="ata-tag${forn ? ' ok' : fornEnviado ? ' enviado' : ''}">Fornecedor: <strong>${ASSINATURA_FORNECEDOR[ata.assinaturaFornecedor]}${iconeForn}</strong></span>
    <span class="ata-tag${fiscal ? ' ok' : ''}">Fiscal: <strong>${TRAMITACAO_FISCAL[ata.assinaturaFiscal]}${fiscal ? ' ✅' : ''}</strong></span>`;
}

/* ---------- Gráfico de status ---------- */
function renderizarGraficoStatus() {
  const total = obras.length;
  const max = Math.max(1, ...STATUS.map((s) => obras.filter((o) => o.status === s.valor).length));
  const filtroAtual = $('filtroStatus').value;

  $('chartTotal').textContent = plural(total, 'obra', 'obras');

  $('statusChart').innerHTML = STATUS.map((s) => {
    const lista = obras.filter((o) => o.status === s.valor);
    const n = lista.length;
    const pct = total ? (n / total) * 100 : 0;
    const valor = lista.reduce((acc, o) => acc + o.valorInicial + valorAditivoDe(o), 0);
    const largura = (n / max) * 100;
    const pctTxt = pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
    return `
      <button type="button" class="chart-row${filtroAtual === s.valor ? ' ativo' : ''}" role="listitem"
        data-status="${s.valor}" data-tip="${escapeHTML(`${s.rotulo}: ${plural(n, 'obra', 'obras')} (${pctTxt}%) · ${formatarMoeda(valor)}`)}"
        aria-pressed="${filtroAtual === s.valor}"
        aria-label="${escapeHTML(`${s.rotulo}: ${n} de ${total} obras. Clique para filtrar.`)}">
        <span class="chart-label"><span class="chart-swatch" style="background:${s.cor}"></span>${s.rotulo}</span>
        <span class="chart-track"><span class="chart-bar" style="display:block;width:${largura}%;background:${s.cor}"></span></span>
        <span class="chart-value"><strong>${n}</strong> <small>${pctTxt}%</small></span>
      </button>`;
  }).join('');
}

/* ---------- Aba de Atas ---------- */
const PRESETS_ATA = [
  { chave: 'todas', rotulo: 'Todas as atas', filtros: {} },
  { chave: 'elaborando', rotulo: 'Elaborando', filtros: { fase: 'elaborando' } },
  { chave: 'elaborada', rotulo: 'Elaboradas', filtros: { fase: 'elaborada' } },
  { chave: 'minha', rotulo: 'Aguardando minha assinatura', filtros: { minha: 'nao' } },
  { chave: 'fornecedor', rotulo: 'Aguardando fornecedor', filtros: { fornecedor: 'pendente' } },
  { chave: 'fornecedor_enviado', rotulo: 'Enviadas ao fornecedor', filtros: { fornecedor: 'enviado' } },
  { chave: 'assinadas', rotulo: 'Assinadas pelo fiscal', filtros: { fiscal: 'ata_assinada' } },
  { chave: 'provisoria', rotulo: 'Numeração XXX', filtros: { numero: 'provisoria' } }
];

function lerFiltrosAta() {
  return {
    busca: $('ataFiltroBusca').value.toLowerCase().trim(),
    fase: $('ataFiltroFase').value,
    minha: $('ataFiltroMinha').value,
    fornecedor: $('ataFiltroFornecedor').value,
    fiscal: $('ataFiltroFiscal').value,
    numero: $('ataFiltroNumero').value
  };
}

function ataPassaFiltros(obra, f) {
  const a = obra.ata;
  if (f.fase && a.fase !== f.fase) return false;
  if (f.minha && a.minhaAssinatura !== f.minha) return false;
  if (f.fornecedor === 'pendente') {
    if (a.assinaturaFornecedor === 'sim') return false;
  } else if (f.fornecedor && a.assinaturaFornecedor !== f.fornecedor) return false;
  if (f.fiscal && a.assinaturaFiscal !== f.fiscal) return false;
  if (f.numero === 'provisoria' && !ataProvisoria(obra)) return false;
  if (f.numero === 'oficial' && ataProvisoria(obra)) return false;
  if (f.busca) {
    const alvo = [numeroAta(obra), obra.af, obra.id, obra.cidade, obra.estado, obra.agencia.nome,
      obra.fornecedor.empresa, obra.objeto, a.observacoes].join(' ').toLowerCase();
    if (!alvo.includes(f.busca)) return false;
  }
  return true;
}

function renderizarAtas() {
  const f = lerFiltrosAta();

  const pendentesFiscal = obras.filter((o) => o.ata.assinaturaFiscal !== 'ata_assinada').length;
  $('tabAtasPendentes').textContent = pendentesFiscal;
  $('tabAtasPendentes').hidden = pendentesFiscal === 0;

  // Resumo clicável
  const semBusca = { ...f, busca: '' };
  $('ataResumo').innerHTML = PRESETS_ATA.map((p) => {
    const filtrosPreset = { busca: '', fase: '', minha: '', fornecedor: '', fiscal: '', numero: '', ...p.filtros };
    const qtd = obras.filter((o) => ataPassaFiltros(o, filtrosPreset)).length;
    const ativo = Object.keys(filtrosPreset).every((k) => k === 'busca' || filtrosPreset[k] === semBusca[k]);
    return `<button type="button" class="ata-resumo-item${ativo ? ' ativo' : ''}" data-preset="${p.chave}" aria-pressed="${ativo}">
              <strong>${qtd}</strong><span>${p.rotulo}</span>
            </button>`;
  }).join('');

  const lista = obras
    .filter((o) => ataPassaFiltros(o, f))
    .sort((a, b) => {
      const ca = etapasAta(a.ata).every(Boolean) ? 1 : 0;
      const cb = etapasAta(b.ata).every(Boolean) ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return (b.ata.dataReuniao || '').localeCompare(a.ata.dataReuniao || '');
    });

  $('atasMeta').textContent = lista.length === obras.length
    ? plural(obras.length, 'ata', 'atas')
    : `Mostrando ${lista.length} de ${obras.length} atas`;

  if (lista.length === 0) {
    $('atasLista').innerHTML = `
      <div class="empty-state">
        <h3>Nenhuma ata encontrada</h3>
        <p>Ajuste os filtros de fase e assinaturas acima.</p>
      </div>`;
    return;
  }

  $('atasLista').innerHTML = lista.map((obra) => {
    const a = obra.ata;
    const etapas = etapasAta(a);
    const feitas = etapas.filter(Boolean).length;
    const local = [obra.cidade, obra.estado ? `(${obra.estado})` : ''].filter(Boolean).join(' ') || 'Local não informado';
    return `
    <article class="ata-row" data-uid="${escapeHTML(obra.uid)}">
      <div>
        <div class="ata-numero">${escapeHTML(numeroAta(obra))}</div>
        ${ataProvisoria(obra) ? '<span class="ata-provisoria">Numeração provisória</span>' : ''}
        <div class="ata-data">Reunião: ${formatarDataBR(a.dataReuniao)}${a.dataReuniao ? ` às ${escapeHTML(a.horaReuniao)}` : ''}</div>
      </div>
      <div>
        <div class="ata-obra-titulo">${escapeHTML(local)} — ${escapeHTML(rotuloAF(obra.af))}</div>
        <div class="ata-obra-sub">${escapeHTML(obra.agencia.nome || '—')} • ${escapeHTML(obra.fornecedor.empresa || '—')}</div>
        ${a.observacoes ? `<div class="ata-obs" title="${escapeHTML(a.observacoes)}">📝 ${escapeHTML(a.observacoes)}</div>` : ''}
      </div>
      <div class="ata-status-col">
        <div class="ata-summary-header" style="color:inherit">
          <span class="ata-fase-pill fase-${a.fase}">${a.fase === 'elaborada' ? '🟢 Elaborada' : '🟡 Elaborando'}</span>
        </div>
        <div class="ata-checks">${tagsAssinaturaHTML(a)}</div>
        <div class="ata-progresso" aria-hidden="true">${etapas.map((ok) => `<i class="${ok ? 'ok' : ''}"></i>`).join('')}</div>
        <div class="ata-progresso-label">${feitas} de 4 etapas concluídas</div>
      </div>
      <div class="ata-acoes">
        <button type="button" class="btn btn-ata btn-sm" data-action="ata">✏️ Editar ata</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="preview">👁️ Ver / PDF</button>
      </div>
    </article>`;
  }).join('');
}

/* =========================================================
   Modais (abrir/fechar, ESC, foco)
   ========================================================= */
function abrirModal(id, focoId) {
  const m = $(id);
  if (!m) return;
  ultimoFoco = document.activeElement;
  m.classList.add('open');
  m.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-aberto');
  m.scrollTop = 0;
  const alvo = focoId ? $(focoId) : m.querySelector('input:not([type=hidden]), select, textarea, button');
  if (alvo && window.matchMedia('(pointer: fine)').matches) setTimeout(() => alvo.focus(), 30);
}

function fecharModal(id) {
  const m = $(id);
  if (!m) return;
  m.classList.remove('open');
  m.setAttribute('aria-hidden', 'true');
  if (!document.querySelector('.modal-backdrop.open')) document.body.classList.remove('modal-aberto');
  if (ultimoFoco && document.contains(ultimoFoco)) ultimoFoco.focus();
  if (renderPendente && podeRenderizarAgora()) renderizarAposSync();
}

function modalAbertoNoTopo() {
  const abertos = [...document.querySelectorAll('.modal-backdrop.open')];
  return abertos[abertos.length - 1];
}

/* =========================================================
   Modal de Obra
   ========================================================= */
function atualizarCamposAditivo() {
  const teve = $('teveAditivo').value === 'sim';
  const tipo = $('tipoAditivo').value;
  $('grupoTipoAditivo').hidden = !teve;
  $('grupoCamposAditivo').hidden = !teve;
  $('grupoJustificativaAditivo').hidden = !teve;
  $('campoAditivoPrazo').hidden = !(teve && (tipo === 'prazo' || tipo === 'ambos'));
  $('campoAditivoValor').hidden = !(teve && (tipo === 'valor' || tipo === 'ambos'));
}

function abrirNovaObra() {
  $('formObra').reset();
  $('obraEditUid').value = '';
  montarListaEmails($('obraEmails'), []);
  atualizarDatalists();
  $('modalTitulo').textContent = 'Nova Obra';
  atualizarCamposAditivo();
  abrirModal('modalObra', 'idObra');
}

function abrirEdicaoObra(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  $('formObra').reset();
  $('obraEditUid').value = o.uid;
  $('modalTitulo').textContent = `Editar Obra — ${o.id || o.cidade}`;

  $('idObra').value = o.id;
  $('afCodigo').value = o.af;
  $('statusObra').value = o.status;
  $('estadoObra').value = o.estado;
  $('cidadeObra').value = o.cidade;
  $('valorObra').value = o.valorInicial ? formatarMoeda(o.valorInicial) : '';
  $('pastaServidor').value = o.pastaServidor;
  $('objetoContrato').value = o.objeto;

  $('agenciaNome').value = o.agencia.nome;
  $('gerenteNome').value = o.agencia.gerente;
  $('gerenteContato').value = o.agencia.contato;

  $('fiscalNome').value = o.fiscal.nome;
  $('fiscalMatricula').value = o.fiscal.matricula;
  $('fiscalEmail').value = o.fiscal.email;
  $('fiscalContato').value = o.fiscal.contato;

  $('fornecedorEmpresa').value = o.fornecedor.empresa;
  $('fornecedorCnpj').value = o.fornecedor.cnpj;
  $('representanteNome').value = o.fornecedor.representante;
  $('representanteContato').value = o.fornecedor.contato;
  montarListaEmails($('obraEmails'), o.fornecedor.emails);
  atualizarDatalists();

  $('prazoInicial').value = o.datas.prazoInicial;
  $('prazoFinal').value = o.datas.prazoFinal;
  $('realInicial').value = o.datas.realInicial;
  $('realFinal').value = o.datas.realFinal;

  $('teveAditivo').value = o.aditivo.possui ? 'sim' : 'nao';
  $('tipoAditivo').value = o.aditivo.tipo || 'prazo';
  $('aditivoDias').value = o.aditivo.diasPrazo || '';
  $('aditivoValor').value = o.aditivo.valorAditivo ? formatarMoeda(o.aditivo.valorAditivo) : '';
  $('aditivoJustificativa').value = o.aditivo.justificativa;
  atualizarCamposAditivo();

  abrirModal('modalObra', 'idObra');
}

function validarDatasObra() {
  const pi = $('prazoInicial');
  const pf = $('prazoFinal');
  const ri = $('realInicial');
  const rf = $('realFinal');
  pf.setCustomValidity(pi.value && pf.value && pf.value < pi.value
    ? 'O prazo final não pode ser anterior ao prazo inicial.' : '');
  rf.setCustomValidity(ri.value && rf.value && rf.value < ri.value
    ? 'O término real não pode ser anterior ao início real.' : '');
  const valor = $('valorObra');
  valor.setCustomValidity(valor.value && parseMoeda(valor.value) <= 0 ? 'Informe um valor maior que zero.' : '');
}

function salvarObra(e) {
  e.preventDefault();
  const form = $('formObra');
  validarDatasObra();
  if (!form.reportValidity()) return;

  const uidEdicao = $('obraEditUid').value;
  const existente = uidEdicao ? obraPorUid(uidEdicao) : null;
  const idNovo = $('idObra').value.trim();

  const duplicada = obras.find((o) => o.id.toLowerCase() === idNovo.toLowerCase() && o.uid !== uidEdicao);
  if (duplicada && !confirm(`Já existe uma obra com o ID "${idNovo}" (${duplicada.cidade}). Salvar mesmo assim?`)) return;

  const possui = $('teveAditivo').value === 'sim';
  const tipo = possui ? $('tipoAditivo').value : '';

  const dados = normalizarObra({
    uid: existente ? existente.uid : gerarUid(),
    id: idNovo,
    af: $('afCodigo').value,
    status: $('statusObra').value,
    estado: $('estadoObra').value,
    cidade: $('cidadeObra').value,
    valorInicial: parseMoeda($('valorObra').value),
    pastaServidor: $('pastaServidor').value,
    objeto: $('objetoContrato').value,
    agencia: { nome: $('agenciaNome').value, gerente: $('gerenteNome').value, contato: $('gerenteContato').value },
    fiscal: {
      nome: $('fiscalNome').value, matricula: $('fiscalMatricula').value,
      email: $('fiscalEmail').value, contato: $('fiscalContato').value
    },
    fornecedor: {
      empresa: $('fornecedorEmpresa').value, cnpj: $('fornecedorCnpj').value,
      representante: $('representanteNome').value, contato: $('representanteContato').value,
      emails: lerEmails($('obraEmails'))
    },
    observacoes: existente ? existente.observacoes : '',
    art: existente ? existente.art : undefined,
    datas: {
      prazoInicial: $('prazoInicial').value, prazoFinal: $('prazoFinal').value,
      realInicial: $('realInicial').value, realFinal: $('realFinal').value
    },
    aditivo: {
      possui,
      tipo,
      diasPrazo: tipo === 'prazo' || tipo === 'ambos' ? Number($('aditivoDias').value || 0) : 0,
      valorAditivo: tipo === 'valor' || tipo === 'ambos' ? parseMoeda($('aditivoValor').value) : 0,
      justificativa: possui ? $('aditivoJustificativa').value : ''
    },
    ata: existente ? existente.ata : ataPadrao(), // nova obra → nova ata com número XXX
    criadoEm: existente ? existente.criadoEm : undefined,
    atualizadoEm: new Date().toISOString()
  });

  if (existente) {
    obras[obras.indexOf(existente)] = dados;
  } else {
    obras.unshift(dados);
    expandidos.add(dados.uid);
  }

  // Fornecedor/fiscal novos entram automaticamente no cadastro
  Object.keys(CAD_CFG).forEach((tipo) => {
    if (sincronizarCadastroComObras(tipo, [dados])) gravarCadastro(tipo);
  });

  salvarERenderizar();
  fecharModal('modalObra');
  toast(existente ? 'Obra atualizada ✅' : 'Obra cadastrada ✅');
}

function excluirObra(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  if (!confirm(`Excluir a obra "${o.id || o.cidade}" (${o.agencia.nome || 'sem agência'})?\nA ata vinculada também será removida.`)) return;
  obras = obras.filter((x) => x.uid !== uid);
  expandidos.delete(uid);
  salvarERenderizar();
  toast('Obra excluída');
}

/* =========================================================
   Modal da Ata
   ========================================================= */
function abrirModalAta(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  const a = o.ata;

  $('ataObraUid').value = o.uid;
  $('modalAtaTitulo').textContent = `📄 Ata — ${[o.cidade, o.estado && `(${o.estado})`].filter(Boolean).join(' ')} • ${rotuloAF(o.af)}`;

  $('ataFase').value = a.fase;
  $('ataMinhaAssinatura').value = a.minhaAssinatura;
  $('ataAssinaturaFornecedor').value = a.assinaturaFornecedor;
  $('ataAssinaturaFiscal').value = a.assinaturaFiscal;

  $('ataNumero').value = a.numero;
  $('ataUnidade').value = a.unidade;
  $('ataLocalEmissao').value = a.localEmissao;

  $('ataDataReuniao').value = a.dataReuniao || hojeISO();
  $('ataHoraReuniao').value = a.horaReuniao;
  $('ataEmailContato').value = a.emailContato || o.fiscal.email || CONFIG.ata.emailContato;
  $('ataAuxiliarNome').value = a.auxiliarNome;
  $('ataAuxiliarCargo').value = a.auxiliarCargo;
  $('ataAuxiliarMatricula').value = a.auxiliarMatricula;
  $('ataAuxiliarContato').value = a.auxiliarContato;
  $('ataFiscalCargo').value = a.fiscalCargo;
  $('ataHorarioExecucao').value = a.horarioExecucao;
  $('ataObservacoes').value = a.observacoes;
  $('ataObsNoDocumento').checked = a.obsNoDocumento;

  const ini = dataInicioAta(o);
  $('ataInicioInfo').innerHTML = ini.data
    ? `📅 "Obra prevista para iniciar dia…" usará <strong>${formatarDataBR(ini.data)}</strong> — ${ini.real ? 'data de <strong>início real</strong> da obra' : 'início real ainda não informado, usando o <strong>prazo inicial previsto</strong>'}.`
    : '📅 Informe o início real (ou o prazo inicial) no cadastro da obra para preencher a data de início da ata.';

  abrirModal('modalAta', 'ataFase');
}

function capturarAta() {
  return normalizarAta({
    numero: $('ataNumero').value,
    unidade: $('ataUnidade').value,
    localEmissao: $('ataLocalEmissao').value,
    fase: $('ataFase').value,
    minhaAssinatura: $('ataMinhaAssinatura').value,
    assinaturaFornecedor: $('ataAssinaturaFornecedor').value,
    assinaturaFiscal: $('ataAssinaturaFiscal').value,
    dataReuniao: $('ataDataReuniao').value,
    horaReuniao: $('ataHoraReuniao').value,
    emailContato: $('ataEmailContato').value,
    auxiliarNome: $('ataAuxiliarNome').value,
    auxiliarCargo: $('ataAuxiliarCargo').value,
    auxiliarMatricula: $('ataAuxiliarMatricula').value,
    auxiliarContato: $('ataAuxiliarContato').value,
    fiscalCargo: $('ataFiscalCargo').value,
    horarioExecucao: $('ataHorarioExecucao').value,
    observacoes: $('ataObservacoes').value,
    obsNoDocumento: $('ataObsNoDocumento').checked
  });
}

function salvarAtaDoFormulario() {
  const o = obraPorUid($('ataObraUid').value);
  if (!o) return null;
  o.ata = capturarAta();
  o.atualizadoEm = new Date().toISOString();
  salvarERenderizar();
  return o;
}

/* =========================================================
   Documento da Ata (modelo institucional)
   ========================================================= */
function campo(valor, marcador) {
  return valor ? escapeHTML(valor) : `<mark class="ata-pendente">[${marcador}]</mark>`;
}

function gerarHTMLAta(obra) {
  const a = obra.ata;
  const objetoLimpo = (obra.objeto || '').replace(/[\s.;,]+$/, '');
  const objeto = campo(objetoLimpo, 'OBJETO DO CONTRATO');
  const empresa = campo(obra.fornecedor.empresa, 'EMPRESA');
  const cnpj = campo(obra.fornecedor.cnpj, 'CNPJ');
  const af = campo(obra.af, 'AF');
  const rep = campo(obra.fornecedor.representante, 'REPRESENTANTE');
  const fiscalNome = campo(obra.fiscal.nome, 'FISCAL');
  const fiscalCargo = escapeHTML(a.fiscalCargo || CONFIG.ata.fiscalCargo);
  const temAux = Boolean(a.auxiliarNome);

  const { data: dataInicio } = dataInicioAta(obra);
  const inicio = dataInicio
    ? `${formatarDataBR(dataInicio)} (${diaSemana(dataInicio)})`
    : '<mark class="ata-pendente">[DATA DE INÍCIO]</mark>';
  const obsDoc = a.obsNoDocumento && a.observacoes
    ? `<p><strong>Observações:</strong></p><p class="ata-observacoes">${escapeHTML(a.observacoes).replace(/\n/g, '<br>')}</p>`
    : '';

  const dataReuniao = a.dataReuniao ? formatarDataBR(a.dataReuniao) : '<mark class="ata-pendente">[DATA]</mark>';
  const localData = `${escapeHTML(a.localEmissao)}${a.dataReuniao ? `, ${dataPorExtenso(a.dataReuniao)}` : ''}.`;

  let letra = 'a';
  const proxLetra = () => { const l = letra; letra = String.fromCharCode(letra.charCodeAt(0) + 1); return l; };

  return `
  <table class="ata-doc">
    <thead>
      <tr><td>
        <div class="ata-cabecalho">
          <img src="${CONFIG.ata.imagemCabecalho}" alt="Cabeçalho institucional" />
          <div class="ata-cabecalho-texto">
            <div class="ata-cabecalho-titulo">Ata de Reunião ${escapeHTML(numeroAta(obra))}</div>
            <div class="ata-cabecalho-local">${localData}</div>
          </div>
        </div>
        <div class="ata-cabecalho-regua"></div>
      </td></tr>
    </thead>
    <tfoot>
      <tr><td>
        <div class="ata-rodape">Este documento está classificado como: <span>${escapeHTML(CONFIG.ata.classificacao)}</span></div>
      </td></tr>
    </tfoot>
    <tbody>
      <tr><td>
        <div class="ata-corpo">
          <div class="ata-bloco-id">
            <h1>ATA DA REUNIÃO - Abertura da Contratação para os ${objeto}.</h1>
            <p class="centro"><strong>Empresa: ${empresa}</strong></p>
            <p class="centro"><strong>CNPJ:</strong> <strong>${cnpj}</strong></p>
            <p class="centro"><strong>AUTORIZAÇÃO DE FORNECIMENTO N° ${af}</strong></p>
          </div>

          <p>Às ${escapeHTML(a.horaReuniao)}h do dia ${dataReuniao} foi realizada reunião de abertura para os ${objeto}, contando com as seguintes participações:</p>

          <table class="ata-participantes">
            <thead>
              <tr><th style="width:50%">FUNÇÕES</th><th>NOME</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>Fiscal técnico(a) do contrato – ${fiscalCargo}</td>
                <td>${fiscalNome}${obra.fiscal.matricula ? ` – ${escapeHTML(obra.fiscal.matricula)}` : ''}</td>
              </tr>
              ${temAux ? `
              <tr>
                <td>Auxiliar da fiscalização${a.auxiliarCargo ? ` – ${escapeHTML(a.auxiliarCargo)}` : ''}</td>
                <td>${escapeHTML(a.auxiliarNome)}${a.auxiliarMatricula ? ` – ${escapeHTML(a.auxiliarMatricula)}` : ''}</td>
              </tr>` : ''}
              <tr>
                <td>Representante – ${empresa}</td>
                <td>${rep}</td>
              </tr>
            </tbody>
          </table>

          <p>Na reunião foram discutidas as seguintes questões de relevância a respeito da referida obra:</p>

          <ol>
            <li>Apresentação do(a) fiscal técnico(a) da obra e auxiliares técnicos da fiscalização;</li>
            <li>Esclarecimento dos canais de comunicação com destaque para o registro de que nenhuma alteração na especificação ou quantidade dos serviços deve ser realizada sem prévio conhecimento e consentimento da fiscalização;</li>
            <li>Esclarecimento que as atividades só podem ser iniciadas após emissão da Anotação de Responsabilidade Técnica (ART) definitiva;</li>
            <li>Verificação de todos os itens da planilha contratual e possíveis divergências com a situação in loco deve acontecer no início do prazo contratual;</li>
            <li>Empresa deve se dirigir à Prefeitura local para obter informações atualizadas sobre a emissão da nota fiscal, como a necessidade de RANFS, ISS retido, base de cálculo e dedução aplicável;</li>
            <li>Caso a empresa opte por aplicar deduções na base de cálculo do ISS, poderá ser necessário apresentar as notas fiscais dos materiais para comprovação. Se a Prefeitura não aceitar a dedução e solicitar a correção da nota, o Banco pedirá o cancelamento e a emissão de uma nova nota, sem dedução ou com valores devidamente comprovados;</li>
            <li>Cumpre ressaltar que, para os serviços de pintura, o termo “similar” deve ser entendido como referência a marcas de tinta de primeira linha ou de qualidade equivalente ou superior. Caso não haja disponibilidade do material compatível com o especificado, a contratada deverá submeter previamente à apreciação e aprovação da fiscalização, por meio do fiscal responsável, somente em caso positivo, efetivar a compra e aplicação do material;</li>
            <li>O executor da obra firmou o compromisso de enviar os dados dos colaboradores (Nome, RG e CPF), que executarão a intervenção na unidade e os vínculos empregatícios;</li>
            <li>Foi realizada uma vistoria técnica pelo contratado à Agência;</li>
            <li>Esclarecimentos referentes aos prazos contratuais, sendo enfatizada a data limite para emissão do documento de responsabilidade técnica, e que o prazo de execução da obra caso não seja cumprido sofrerá sanções contratuais, e o pagamento ocorrerá mediante medições quinzenais (conforme ${af});</li>
            <li>O fornecedor deverá encaminhar as Notas Fiscais dos materiais em conformidade com as especificações da planilha contratual, assim como evidenciá-los no local da obra;</li>
            <li>Esclarecimento sobre o uso obrigatório de fardamento e identificação dos funcionários da empresa que executarão os serviços da AF em questão;</li>
            <li>Esclarecimento sobre a obrigação do uso de EPI’s (Equipamentos de Proteção Individual) assim como a obrigação de execução da obra com a devida segurança de acordo com as atividades desenvolvidas, conforme disciplinado nos normativos de segurança vigentes;</li>
            <li>As evidências deverão ser enviadas diariamente ao longo da obra, com fotos/vídeos do antes, durante execução e após de cada item contratual. As fotos/vídeos devem conter geolocalização, data e horário e o seu envio diário será no grupo de acompanhamento da obra (WhatsApp);</li>
            <li>Justificativa da importância da solicitação de qualquer tipo de aditivo (prazo e/ou valor), no prazo de 10 (dez) dias a contar do início da obra, tendo em vista a necessidade de tramitação do processo internamente;</li>
            <li>Esclarecimento sobre a proibição de execução de quaisquer serviços não previstos na planilha contratual sem validação expressa do Banco através de um processo de aditivo;</li>
            <li>Esclarecimento sobre a execução da obra em concordância com a planilha contratada e projetos disponibilizados. Em caso de solicitação de modificações por parte de funcionários e/ou necessidade de qualquer tipo de ajuste, o(a) fiscal da obra deverá ser comunicado(a) de forma antecipada para se manifestar sobre a solicitação.</li>
          </ol>

          <p>Após manifestação das partes restaram os seguintes compromissos com seus respectivos responsáveis:</p>
          <ol>
            <li>Obra prevista para iniciar dia <strong>${inicio}</strong>;</li>
            <li>Execução dos serviços ${escapeHTML(a.horarioExecucao)}.</li>
          </ol>

          ${obsDoc}

          <p><strong>Contatos para assuntos relacionados à execução:</strong></p>
          <p class="contatos">
            ${proxLetra()}) E-mail: ${campo(a.emailContato, 'E-MAIL')};<br>
            ${proxLetra()}) Fiscal do Contrato: ${obra.fiscal.contato ? `${escapeHTML(obra.fiscal.contato)} – ` : ''}${fiscalNome}${temAux ? ';' : '.'}
            ${temAux ? `<br>${proxLetra()}) Suporte Técnico: ${a.auxiliarContato ? `${escapeHTML(a.auxiliarContato)} – ` : ''}${escapeHTML(a.auxiliarNome)}.` : ''}
          </p>

          <div class="ata-encerramento">
          <p>Não tendo nada mais a registrar, a reunião foi encerrada, sendo elaborada a presente ata que segue assinada pelas partes, que leram o documento e concordaram com todos os termos.</p>

          <div class="ata-assinaturas">
            <div class="ata-assinatura">
              <div class="linha"><strong>${fiscalNome}</strong><br>Fiscal do Contrato – ${fiscalCargo}</div>
            </div>
            ${temAux ? `
            <div class="ata-assinatura">
              <div class="linha"><strong>${escapeHTML(a.auxiliarNome)}</strong>${a.auxiliarCargo ? `<br>${escapeHTML(a.auxiliarCargo)}` : ''}</div>
            </div>` : ''}
            <div class="ata-assinatura">
              <div class="linha"><strong>${empresa}</strong><br>${rep}</div>
            </div>
          </div>
          </div>
        </div>
      </td></tr>
    </tbody>
  </table>`;
}

function abrirPreviewAta(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  $('previewConteudo').innerHTML = gerarHTMLAta(o);
  $('previewConteudo').dataset.uid = o.uid;
  $('modalPreviewTitulo').textContent = `Ata ${numeroAta(o)}`;
  abrirModal('modalPreview', 'btnImprimirAta');
}

async function imprimirAta(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  const root = $('printRoot');
  root.innerHTML = gerarHTMLAta(o);

  // Garante que a imagem do cabeçalho carregou antes de abrir a impressão
  const img = root.querySelector('img');
  if (img && !img.complete) {
    await new Promise((res) => { img.onload = res; img.onerror = res; setTimeout(res, 3000); });
  }

  const tituloOriginal = document.title;
  const local = [o.cidade, o.estado].filter(Boolean).join('-');
  document.title = `ATA DE ABERTURA DE OBRA - ${local} - ${o.af}`.replace(/[\\/:*?"<>|]/g, '_');
  document.body.classList.add('imprimindo-ata');

  const limpar = () => {
    document.body.classList.remove('imprimindo-ata');
    document.title = tituloOriginal;
    root.innerHTML = '';
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar);
  window.print();
}

/* =========================================================
   Lista dinâmica de e-mails (botão "+")
   ========================================================= */
function adicionarLinhaEmail(container, valor, primeiro) {
  const row = document.createElement('div');
  row.className = 'email-row';
  row.innerHTML = `
    <input type="email" class="email-input" placeholder="contato@fornecedor.com.br" aria-label="E-mail do representante" />
    ${primeiro
      ? '<button type="button" class="btn btn-ghost btn-icon" data-email-add title="Adicionar outro e-mail" aria-label="Adicionar outro e-mail">+</button>'
      : '<button type="button" class="btn btn-ghost btn-icon btn-icon-remove" data-email-remove title="Remover este e-mail" aria-label="Remover este e-mail">×</button>'}`;
  row.querySelector('input').value = valor || '';
  container.appendChild(row);
  return row;
}

function montarListaEmails(container, valores) {
  container.innerHTML = '';
  const lista = valores && valores.length ? valores : [''];
  lista.forEach((v, i) => adicionarLinhaEmail(container, v, i === 0));
}

function lerEmails(container) {
  return normalizarEmails([...container.querySelectorAll('.email-input')].map((i) => i.value));
}

/* =========================================================
   Controle de ART / Rascunho
   ========================================================= */
let artNotasRascunho = {};
let artEtapaExibida = '';

function abrirModalArt(uid) {
  const o = obraPorUid(uid);
  if (!o) return;
  $('artObraUid').value = o.uid;
  $('modalArtTitulo').textContent = `📋 ART — ${[o.cidade, o.estado && `(${o.estado})`].filter(Boolean).join(' ')} • ${rotuloAF(o.af)}`;
  $('artEtapa').innerHTML = '<option value="">— Não iniciada —</option>' +
    ART_ETAPAS.map((e) => `<option value="${e.valor}">${escapeHTML(e.rotulo)}</option>`).join('');
  artNotasRascunho = { ...o.art.notas };
  $('artEtapa').value = o.art.etapa;
  exibirNotaEtapaArt(o.art.etapa);
  renderizarHistoricoArt(o);
  abrirModal('modalArt', 'artEtapa');
}

function exibirNotaEtapaArt(etapa) {
  artEtapaExibida = etapa;
  const ta = $('artObservacao');
  ta.value = etapa ? (artNotasRascunho[etapa] || '') : '';
  ta.disabled = !etapa;
  ta.placeholder = etapa
    ? `Observações sobre "${rotuloEtapaArt(etapa)}"...`
    : 'Escolha uma etapa para anotar observações.';
}

function renderizarHistoricoArt(o) {
  const atual = $('artEtapa').value;
  const idxAtual = ART_ETAPAS.findIndex((e) => e.valor === atual);
  $('artHistorico').innerHTML = ART_ETAPAS.map((e, i) => {
    const nota = artNotasRascunho[e.valor];
    const data = o.art.datas[e.valor];
    const estado = i < idxAtual ? 'feita' : i === idxAtual ? 'atual' : '';
    return `<li class="${estado}">
      <strong>${escapeHTML(e.rotulo)}</strong>${data ? ` <small>· ${formatarDataBR(data)}</small>` : ''}
      ${nota ? `<div class="art-hist-nota">${escapeHTML(nota)}</div>` : ''}
    </li>`;
  }).join('');
}

function salvarArt(e) {
  e.preventDefault();
  const o = obraPorUid($('artObraUid').value);
  if (!o) return;
  const etapa = $('artEtapa').value;
  if (artEtapaExibida) artNotasRascunho[artEtapaExibida] = $('artObservacao').value;
  const datas = { ...o.art.datas };
  if (etapa && etapa !== o.art.etapa) datas[etapa] = hojeISO();
  o.art = normalizarArt({ etapa, notas: artNotasRascunho, datas });
  o.atualizadoEm = new Date().toISOString();
  salvarERenderizar();
  fecharModal('modalArt');
  toast('ART atualizada ✅');
}

/* =========================================================
   Abas de cadastro: Fornecedores e Fiscal
   ========================================================= */
const CAD_UI = {
  fornecedor: { lista: 'fornecedoresLista', meta: 'fornecedoresMeta', busca: 'fornFiltroBusca', ordem: 'fornOrdem', contador: 'tabFornecedoresQtd', modal: 'modalFornecedor' },
  fiscal: { lista: 'fiscaisLista', meta: 'fiscaisMeta', busca: 'fiscFiltroBusca', ordem: 'fiscOrdem', contador: 'tabFiscaisQtd', modal: 'modalFiscal' }
};

function detalhesCadastroHTML(tipo, item) {
  if (tipo === 'fornecedor') {
    return `
      ${item.cnpj ? `<div class="cad-sub">CNPJ: ${escapeHTML(item.cnpj)}</div>` : ''}
      <div>Rep.: ${escapeHTML(item.representante || '—')} • ${escapeHTML(item.contato || '—')}</div>
      ${item.emails.map((e) => `<div class="card-email">✉️ ${escapeHTML(e)}</div>`).join('')}`;
  }
  return `
    ${item.matricula ? `<div class="cad-sub">Matrícula: ${escapeHTML(item.matricula)}</div>` : ''}
    <div>${escapeHTML(item.email || '—')} • ${escapeHTML(item.contato || '—')}</div>`;
}

function renderizarCadastro(tipo) {
  const cfg = CAD_CFG[tipo];
  const ui = CAD_UI[tipo];
  const termo = $(ui.busca).value.toLowerCase().trim();
  const ordem = $(ui.ordem).value;

  $(ui.contador).textContent = cadastros[tipo].length;

  const itens = cadastros[tipo]
    .map((item) => ({ item, vinc: obrasVinculadas(tipo, item) }))
    .filter(({ item }) => !termo || JSON.stringify(item).toLowerCase().includes(termo))
    .sort((a, b) => (ordem === 'obras' && b.vinc.length !== a.vinc.length)
      ? b.vinc.length - a.vinc.length
      : cfg.nome(a.item).localeCompare(cfg.nome(b.item), 'pt-BR'));

  const total = cadastros[tipo].length;
  $(ui.meta).textContent = itens.length === total
    ? plural(total, `${cfg.rotulo} cadastrado`, `${cfg.rotuloPlural} cadastrados`)
    : `Mostrando ${itens.length} de ${total} ${cfg.rotuloPlural}`;

  if (!itens.length) {
    $(ui.lista).innerHTML = `
      <div class="empty-state">
        <h3>Nenhum ${cfg.rotulo} encontrado</h3>
        <p>Clique em <strong>+ Novo</strong> ou em <strong>↻ Importar das obras</strong>.</p>
      </div>`;
    return;
  }

  $(ui.lista).innerHTML = itens.map(({ item, vinc }) => `
    <article class="cad-card" data-tipo="${tipo}" data-uid="${escapeHTML(item.uid)}">
      <div class="cad-card-head">
        <h3>${escapeHTML(cfg.nome(item) || '(sem nome)')}</h3>
        <span class="cad-count${vinc.length ? '' : ' zero'}" title="Obras vinculadas"><strong>${vinc.length}</strong> ${vinc.length === 1 ? 'obra' : 'obras'}</span>
      </div>
      <div class="cad-info">${detalhesCadastroHTML(tipo, item)}</div>
      <div class="cad-obras">
        ${vinc.length
          ? vinc.map((o) => `
            <button type="button" class="cad-obra-chip st-${o.status}" data-abrir-obra="${escapeHTML(o.uid)}" title="Abrir esta obra">
              ${escapeHTML([o.cidade, o.estado && `(${o.estado})`].filter(Boolean).join(' ') || o.id || 'Obra')} — ${escapeHTML(rotuloAF(o.af))}
              <small>${rotuloStatus(o.status)}</small>
            </button>`).join('')
          : '<span class="cad-sem-obras">Nenhuma obra vinculada</span>'}
      </div>
      <div class="cad-acoes">
        <button type="button" class="btn btn-ghost btn-sm" data-cad-acao="editar">✏️ Editar</button>
        <button type="button" class="btn btn-danger btn-sm" data-cad-acao="excluir">🗑️ Excluir</button>
      </div>
    </article>`).join('');
}

function renderizarCadastros() {
  Object.keys(CAD_CFG).forEach(renderizarCadastro);
}

function abrirCadastro(tipo, uid) {
  const item = uid ? cadastros[tipo].find((x) => x.uid === uid) : null;
  if (tipo === 'fornecedor') {
    $('formFornecedor').reset();
    $('cadFornUid').value = item ? item.uid : '';
    $('modalFornecedorTitulo').textContent = item ? `Editar Fornecedor — ${item.empresa}` : 'Novo Fornecedor';
    $('cadFornEmpresa').value = item ? item.empresa : '';
    $('cadFornCnpj').value = item ? item.cnpj : '';
    $('cadFornRepresentante').value = item ? item.representante : '';
    $('cadFornContato').value = item ? item.contato : '';
    montarListaEmails($('cadFornEmails'), item ? item.emails : []);
    abrirModal('modalFornecedor', 'cadFornEmpresa');
  } else {
    $('formFiscal').reset();
    $('cadFiscUid').value = item ? item.uid : '';
    $('modalFiscalTitulo').textContent = item ? `Editar Fiscal — ${item.nome}` : 'Novo Fiscal';
    $('cadFiscNome').value = item ? item.nome : '';
    $('cadFiscMatricula').value = item ? item.matricula : '';
    $('cadFiscEmail').value = item ? item.email : '';
    $('cadFiscContato').value = item ? item.contato : '';
    abrirModal('modalFiscal', 'cadFiscNome');
  }
}

function salvarCadastro(tipo, e) {
  e.preventDefault();
  const cfg = CAD_CFG[tipo];
  const form = tipo === 'fornecedor' ? $('formFornecedor') : $('formFiscal');
  if (!form.reportValidity()) return;

  const uid = tipo === 'fornecedor' ? $('cadFornUid').value : $('cadFiscUid').value;
  const existente = uid ? cadastros[tipo].find((x) => x.uid === uid) : null;
  const dados = cfg.normalizar(tipo === 'fornecedor'
    ? {
      empresa: $('cadFornEmpresa').value, cnpj: $('cadFornCnpj').value,
      representante: $('cadFornRepresentante').value, contato: $('cadFornContato').value,
      emails: lerEmails($('cadFornEmails'))
    }
    : {
      nome: $('cadFiscNome').value, matricula: $('cadFiscMatricula').value,
      email: $('cadFiscEmail').value, contato: $('cadFiscContato').value
    });

  const duplicado = cadastros[tipo].find((x) => x.uid !== uid && cfg.mesmo(x, dados));
  if (duplicado && !confirm(`Já existe um ${cfg.rotulo} igual a este ("${cfg.nome(duplicado)}"). Salvar mesmo assim?`)) return;

  if (existente) {
    const vinculadas = obrasVinculadas(tipo, existente); // vínculo pelos dados ANTIGOS
    dados.uid = existente.uid;
    dados.criadoEm = existente.criadoEm;
    dados.atualizadoEm = new Date().toISOString();
    cadastros[tipo][cadastros[tipo].indexOf(existente)] = dados;
    if (vinculadas.length && confirm(`Atualizar também os dados do ${cfg.rotulo} nas ${plural(vinculadas.length, 'obra vinculada', 'obras vinculadas')}?`)) {
      vinculadas.forEach((o) => {
        if (tipo === 'fornecedor') o.fornecedor = cfg.paraObra(dados);
        else o.fiscal = cfg.paraObra(dados);
        o.atualizadoEm = new Date().toISOString();
      });
      gravarStorage(obras);
    }
  } else {
    cadastros[tipo].push(dados);
  }

  gravarCadastro(tipo);
  renderizarTudo();
  fecharModal(CAD_UI[tipo].modal);
  toast(existente ? 'Cadastro atualizado ✅' : 'Cadastro criado ✅');
}

function excluirCadastro(tipo, uid) {
  const cfg = CAD_CFG[tipo];
  const item = cadastros[tipo].find((x) => x.uid === uid);
  if (!item) return;
  const n = obrasVinculadas(tipo, item).length;
  const aviso = n ? `\n${plural(n, 'obra continua', 'obras continuam')} com os dados preenchidos; só o cadastro é removido.` : '';
  if (!confirm(`Excluir o ${cfg.rotulo} "${cfg.nome(item)}" do cadastro?${aviso}`)) return;
  cadastros[tipo] = cadastros[tipo].filter((x) => x.uid !== uid);
  gravarCadastro(tipo);
  renderizarTudo();
  toast('Cadastro excluído');
}

function importarCadastroDasObras(tipo) {
  const n = sincronizarCadastroComObras(tipo);
  if (n) gravarCadastro(tipo);
  renderizarTudo();
  toast(n ? `${plural(n, 'cadastro novo', 'cadastros novos')} a partir das obras ✅` : 'Todos já estavam cadastrados 👍');
}

function irParaObra(uid) {
  mostrarAba('obras');
  ['filtroBusca', 'filtroStatus', 'filtroEstado', 'filtroCidade', 'filtroAtraso'].forEach((id) => { $(id).value = ''; });
  atualizarOpcoesLocalidade();
  expandidos.add(uid);
  renderizarObras();
  const card = document.querySelector(`.obra-card[data-uid="${CSS.escape(uid)}"]`);
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    card.classList.add('destaque');
    setTimeout(() => card.classList.remove('destaque'), 1800);
  }
}

/* ---------- Autopreenchimento no formulário da obra ---------- */
function opcoesDatalist(lista, valor, rotulo) {
  return lista
    .filter((x) => valor(x))
    .map((x) => `<option value="${escapeHTML(valor(x))}">${escapeHTML(rotulo(x))}</option>`)
    .join('');
}

function atualizarDatalists() {
  const forn = [...cadastros.fornecedor].sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'));
  const fisc = [...cadastros.fiscal].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  $('dlFornecedoresNome').innerHTML = opcoesDatalist(forn, (x) => x.empresa, (x) => x.cnpj || x.representante);
  $('dlFornecedoresCnpj').innerHTML = opcoesDatalist(forn, (x) => x.cnpj, (x) => x.empresa);
  $('dlFiscaisNome').innerHTML = opcoesDatalist(fisc, (x) => x.nome, (x) => x.matricula);
  $('dlFiscaisMatricula').innerHTML = opcoesDatalist(fisc, (x) => x.matricula, (x) => x.nome);
}

function preencherFornecedorNaObra(item) {
  $('fornecedorEmpresa').value = item.empresa;
  $('fornecedorCnpj').value = item.cnpj;
  $('representanteNome').value = item.representante;
  $('representanteContato').value = item.contato;
  montarListaEmails($('obraEmails'), item.emails);
  toast(`Dados de ${item.empresa} preenchidos ✍️`);
}

function preencherFiscalNaObra(item) {
  $('fiscalNome').value = item.nome;
  $('fiscalMatricula').value = item.matricula;
  $('fiscalEmail').value = item.email;
  $('fiscalContato').value = item.contato;
  toast(`Dados de ${item.nome} preenchidos ✍️`);
}

function configurarAutopreenchimento() {
  $('fornecedorEmpresa').addEventListener('change', (e) => {
    const k = chaveNome(e.target.value);
    const item = k && cadastros.fornecedor.find((x) => chaveNome(x.empresa) === k);
    if (item) preencherFornecedorNaObra(item);
  });
  $('fornecedorCnpj').addEventListener('change', (e) => {
    const k = soDigitos(e.target.value);
    const item = k && cadastros.fornecedor.find((x) => soDigitos(x.cnpj) === k);
    if (item) preencherFornecedorNaObra(item);
  });
  $('fiscalNome').addEventListener('change', (e) => {
    const k = chaveNome(e.target.value);
    const item = k && cadastros.fiscal.find((x) => chaveNome(x.nome) === k);
    if (item) preencherFiscalNaObra(item);
  });
  $('fiscalMatricula').addEventListener('change', (e) => {
    const k = txt(e.target.value).toLowerCase();
    const item = k && cadastros.fiscal.find((x) => x.matricula.toLowerCase() === k);
    if (item) preencherFiscalNaObra(item);
  });
}

/* =========================================================
   Sincronização com a nuvem (Cloudflare Worker + D1)
   ---------------------------------------------------------
   • O localStorage continua sendo a fonte local (funciona offline).
   • "snap" guarda a versão (atualizadoEm) de cada registro na última
     sincronização: o que mudou desde então é enviado; o que sumiu
     localmente vira exclusão. Na 1ª conexão o snap está vazio, então
     TUDO o que já existe no navegador sobe para a nuvem (migração).
   • Vence a versão com "atualizadoEm" mais recente.
   ========================================================= */
const SYNC_COLECOES = {
  obra: { lista: () => obras, definir: (l) => { obras = l; }, normalizar: (d) => normalizarObra(d), gravar: () => gravarStorage(obras) },
  fornecedor: { lista: () => cadastros.fornecedor, definir: (l) => { cadastros.fornecedor = l; }, normalizar: (d) => CAD_CFG.fornecedor.normalizar(d), gravar: () => gravarCadastro('fornecedor') },
  fiscal: { lista: () => cadastros.fiscal, definir: (l) => { cadastros.fiscal = l; }, normalizar: (d) => CAD_CFG.fiscal.normalizar(d), gravar: () => gravarCadastro('fiscal') }
};

let syncEstado = { token: '', cursor: 0, snap: {}, ultimaSync: '' };
let syncRodando = false;
let syncDeNovo = false;
let syncTimer = null;
let aplicandoRemoto = false;
let renderPendente = false;

function carregarSyncEstado() {
  try {
    const s = JSON.parse(localStorage.getItem(CONFIG.sync.storageKey) || 'null');
    if (s && typeof s === 'object') {
      syncEstado = { token: s.token || '', cursor: Number(s.cursor) || 0, snap: s.snap || {}, ultimaSync: s.ultimaSync || '' };
    }
  } catch { /* estado corrompido: começa desconectado */ }
}

function gravarSyncEstado() {
  try { localStorage.setItem(CONFIG.sync.storageKey, JSON.stringify(syncEstado)); } catch { /* sem espaço */ }
}

function syncConectado() {
  return Boolean(syncEstado.token);
}

function horaCurta(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function definirStatusSync(estado, texto) {
  const btn = $('btnSync');
  if (!btn) return;
  const padrao = {
    off: 'Nuvem',
    sincronizando: 'Sincronizando…',
    ok: `Sincronizado ${horaCurta(syncEstado.ultimaSync)}`.trim(),
    pendente: 'Alterações pendentes',
    offline: 'Sem internet',
    erro: 'Erro na nuvem'
  };
  btn.dataset.estado = estado;
  $('syncTexto').textContent = texto || padrao[estado] || '';
  btn.title = `Conta e sincronização: ${$('syncTexto').textContent}`;
}

async function chamarApi(rota, corpo, comToken = true) {
  const headers = { 'Content-Type': 'application/json' };
  if (comToken) headers.Authorization = `Bearer ${syncEstado.token}`;
  const resp = await fetch(CONFIG.sync.url + rota, {
    method: corpo === undefined ? 'GET' : 'POST',
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const e = new Error(dados.erro || `Erro ${resp.status}`);
    e.status = resp.status;
    throw e;
  }
  return dados;
}

function chaveSync(colecao, id) {
  return `${colecao}:${id}`;
}

function coletarMudancas() {
  const mudancas = [];
  const presentes = new Set();
  Object.entries(SYNC_COLECOES).forEach(([colecao, c]) => {
    c.lista().forEach((reg) => {
      const k = chaveSync(colecao, reg.uid);
      presentes.add(k);
      if (syncEstado.snap[k] !== reg.atualizadoEm) {
        mudancas.push({ colecao, id: reg.uid, atualizadoEm: reg.atualizadoEm, dados: reg });
      }
    });
  });
  const agora = new Date().toISOString();
  Object.keys(syncEstado.snap).forEach((k) => {
    if (presentes.has(k)) return;
    const i = k.indexOf(':');
    mudancas.push({ colecao: k.slice(0, i), id: k.slice(i + 1), atualizadoEm: agora, excluido: true });
  });
  return mudancas;
}

/** Aplica as mudanças vindas da nuvem. Retorna true se algo mudou localmente. */
function aplicarMudancasRemotas(lista) {
  let mudou = false;
  const tocadas = new Set();
  lista.forEach((m) => {
    const c = SYNC_COLECOES[m.colecao];
    if (!c) return;
    const k = chaveSync(m.colecao, m.id);
    const atual = c.lista();
    const idx = atual.findIndex((r) => r.uid === m.id);
    const local = idx >= 0 ? atual[idx] : null;
    // Edição local mais nova que a da nuvem: mantém (será enviada na próxima rodada)
    if (local && local.atualizadoEm > m.atualizadoEm) return;

    if (m.excluido) {
      if (local) {
        atual.splice(idx, 1);
        expandidos.delete(m.id);
        mudou = true;
        tocadas.add(m.colecao);
      }
      delete syncEstado.snap[k];
      return;
    }
    const reg = c.normalizar(m.dados);
    reg.atualizadoEm = m.atualizadoEm;
    if (!local || JSON.stringify(local) !== JSON.stringify(reg)) {
      if (local) atual[idx] = reg; else atual.push(reg);
      mudou = true;
      tocadas.add(m.colecao);
    }
    syncEstado.snap[k] = m.atualizadoEm;
  });

  if (tocadas.has('obra')) obras.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  if (mudou) {
    aplicandoRemoto = true;
    try { tocadas.forEach((col) => SYNC_COLECOES[col].gravar()); } finally { aplicandoRemoto = false; }
  }
  return mudou;
}

function podeRenderizarAgora() {
  const ativo = document.activeElement;
  const digitandoObs = ativo && ativo.matches && ativo.matches('textarea[data-obs]');
  return !digitandoObs && !document.querySelector('.modal-backdrop.open');
}

function renderizarAposSync() {
  renderPendente = false;
  atualizarOpcoesLocalidade();
  renderizarTudo();
}

async function sincronizar({ silencioso = true } = {}) {
  if (!syncConectado()) { definirStatusSync('off'); return false; }
  if (syncRodando) { syncDeNovo = true; return false; }
  if (!navigator.onLine) { definirStatusSync('offline'); return false; }

  syncRodando = true;
  clearTimeout(syncTimer);
  definirStatusSync('sincronizando');
  try {
    const mudancas = coletarMudancas();
    const resp = await chamarApi('/api/sync', { cursor: syncEstado.cursor, mudancas });

    // O que foi enviado passa a ser a versão conhecida da nuvem
    mudancas.forEach((m) => {
      const k = chaveSync(m.colecao, m.id);
      if (m.excluido) delete syncEstado.snap[k];
      else syncEstado.snap[k] = m.atualizadoEm;
    });

    const mudou = aplicarMudancasRemotas(resp.mudancas || []);
    syncEstado.cursor = Number(resp.cursor) || syncEstado.cursor;
    syncEstado.ultimaSync = new Date().toISOString();
    gravarSyncEstado();

    if (mudou) {
      if (podeRenderizarAgora()) renderizarAposSync(); else renderPendente = true;
    }
    definirStatusSync(coletarMudancas().length ? 'pendente' : 'ok');
    if (!silencioso) toast('Sincronizado com a nuvem ☁️');
    return true;
  } catch (e) {
    console.error('Sincronização:', e);
    if (e.status === 401 || e.status === 403) {
      // Sessão expirada ou senha trocada em outro aparelho: volta para o login
      syncEstado.token = '';
      gravarSyncEstado();
      mostrarLogin('Sua sessão terminou. Entre novamente.');
    } else if (!navigator.onLine || e instanceof TypeError) {
      definirStatusSync('offline');
    } else {
      definirStatusSync('erro');
      if (!silencioso) toast(`⚠️ ${e.message}`);
    }
    return false;
  } finally {
    syncRodando = false;
    if (syncDeNovo) { syncDeNovo = false; agendarSync(300); }
  }
}

function agendarSync(espera = CONFIG.sync.esperaMs) {
  if (aplicandoRemoto || !syncConectado()) return;
  definirStatusSync('pendente');
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => sincronizar(), espera);
}

/* ---------- Login do sistema ---------- */
let tokenTroca = '';      // token provisório (senha padrão): só serve para trocar a senha
let senhaDigitada = '';   // senha usada no login, exigida pela troca

function soDadosDeExemplo() {
  return obras.every((o) => String(o.uid).startsWith('exemplo-'));
}

function mostrarLogin(mensagem = '') {
  clearTimeout(syncTimer);
  document.querySelectorAll('.modal-backdrop.open').forEach((m) => fecharModal(m.id));
  document.body.classList.add('sem-sessao');
  $('formLogin').hidden = false;
  $('formNovaSenha').hidden = true;
  $('loginSenha').value = '';
  $('loginErro').textContent = mensagem;
  definirStatusSync('off');
  setTimeout(() => ($('loginUsuario').value ? $('loginSenha') : $('loginUsuario')).focus(), 50);
}

async function liberarSistema(token) {
  syncEstado = { token, cursor: 0, snap: {}, ultimaSync: '' };
  gravarSyncEstado();
  tokenTroca = '';
  senhaDigitada = '';
  document.body.classList.remove('sem-sessao');
  renderizarAposSync();
  const ok = await sincronizar();
  if (ok) renderizarAposSync();
}

async function entrar(e) {
  e.preventDefault();
  const login = $('loginUsuario').value.trim();
  const senha = $('loginSenha').value;
  $('loginErro').textContent = '';
  if (!login || !senha) { $('loginErro').textContent = 'Informe usuário e senha.'; return; }

  const btn = $('btnLogin');
  btn.disabled = true;
  btn.textContent = 'Entrando…';
  try {
    const r = await chamarApi('/api/login', { login, senha }, false);
    // Worker que ainda não confere o usuário (não devolve "usuario"): confere aqui
    if (!r.usuario && login.toLowerCase() !== CONFIG.sync.usuario) {
      const e = new Error('Usuário ou senha incorretos.');
      e.status = 401;
      throw e;
    }
    const trocar = typeof r.trocarSenha === 'boolean' ? r.trocarSenha : senha === CONFIG.sync.senhaPadrao;
    try { localStorage.setItem('caderno_obras_ultimo_login', login); } catch { /* ignore */ }
    // Aparelho novo, só com o exemplo, e a nuvem já tem dados: descarta o exemplo
    if (r.total > 0 && soDadosDeExemplo()) {
      obras = [];
      cadastros.fornecedor = [];
      cadastros.fiscal = [];
      expandidos.clear();
      aplicandoRemoto = true;
      try { gravarStorage(obras); gravarCadastro('fornecedor'); gravarCadastro('fiscal'); } finally { aplicandoRemoto = false; }
    }
    if (trocar) {
      tokenTroca = r.token;
      senhaDigitada = senha;
      $('formLogin').hidden = true;
      $('formNovaSenha').hidden = false;
      $('formNovaSenha').reset();
      $('novaSenhaErro').textContent = '';
      $('novaSenha1').focus();
      return;
    }
    await liberarSistema(r.token);
  } catch (err) {
    $('loginErro').textContent = err.status === 401 ? 'Usuário ou senha incorretos.'
      : err.status ? err.message : 'Sem conexão com a internet. Tente de novo.';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
}

async function salvarNovaSenha(e) {
  e.preventDefault();
  const n1 = $('novaSenha1').value;
  const n2 = $('novaSenha2').value;
  const erro = $('novaSenhaErro');
  erro.textContent = '';
  if (n1.length < 6) { erro.textContent = 'A senha precisa de pelo menos 6 caracteres.'; return; }
  if (n1 !== n2) { erro.textContent = 'As senhas não conferem.'; return; }
  if (n1 === senhaDigitada || n1 === CONFIG.sync.senhaPadrao) { erro.textContent = 'Escolha uma senha diferente da senha padrão.'; return; }

  const btn = $('btnNovaSenha');
  btn.disabled = true;
  try {
    syncEstado.token = tokenTroca; // usado só nesta chamada
    const r = await chamarApi('/api/senha', { senhaAtual: senhaDigitada, novaSenha: n1 });
    toast('Senha criada ✅ Bem-vindo!');
    await liberarSistema(r.token);
  } catch (err) {
    syncEstado.token = '';
    erro.textContent = err.status ? err.message : 'Sem conexão com a internet. Tente de novo.';
  } finally {
    btn.disabled = false;
  }
}

function abrirModalSync() {
  $('syncResumo').innerHTML = `
    <p><strong>Conectado.</strong> ${syncEstado.ultimaSync ? `Última sincronização às ${horaCurta(syncEstado.ultimaSync)}.` : ''}</p>
    <p class="hint-text">${plural(obras.length, 'obra', 'obras')}, ${plural(cadastros.fornecedor.length, 'fornecedor', 'fornecedores')} e ${plural(cadastros.fiscal.length, 'fiscal', 'fiscais')}.
    As alterações vão para a nuvem sozinhas alguns segundos depois de salvas.</p>`;
  abrirModal('modalSync', 'btnSyncAgora');
}

async function sair() {
  const pendentes = coletarMudancas().length;
  if (pendentes && navigator.onLine) await sincronizar();
  const aviso = coletarMudancas().length
    ? '\n\n⚠️ Há alterações que ainda não foram para a nuvem (sem internet). Elas continuam guardadas neste navegador e sobem no próximo login.'
    : '';
  if (!confirm(`Sair do sistema neste aparelho?${aviso}`)) return;
  syncEstado.token = '';
  gravarSyncEstado();
  mostrarLogin();
}

function abrirAlterarSenha() {
  $('formAlterarSenha').reset();
  $('senhaErro').textContent = '';
  abrirModal('modalSenha', 'senhaAtual');
}

async function salvarAlterarSenha(e) {
  e.preventDefault();
  const atual = $('senhaAtual').value;
  const n1 = $('senhaNova1').value;
  const n2 = $('senhaNova2').value;
  const erro = $('senhaErro');
  erro.textContent = '';
  if (!atual) { erro.textContent = 'Informe a senha atual.'; return; }
  if (n1.length < 6) { erro.textContent = 'A nova senha precisa de pelo menos 6 caracteres.'; return; }
  if (n1 !== n2) { erro.textContent = 'As senhas novas não conferem.'; return; }
  if (n1 === atual || n1 === CONFIG.sync.senhaPadrao) { erro.textContent = 'Escolha uma senha diferente da atual e da senha padrão.'; return; }

  const btn = $('btnSalvarSenha');
  btn.disabled = true;
  try {
    const r = await chamarApi('/api/senha', { senhaAtual: atual, novaSenha: n1 });
    syncEstado.token = r.token;
    gravarSyncEstado();
    fecharModal('modalSenha');
    toast('Senha alterada ✅');
  } catch (err) {
    erro.textContent = err.status === 400 ? err.message
      : err.status ? err.message : 'Sem conexão com a internet. Tente de novo.';
  } finally {
    btn.disabled = false;
  }
}

function configurarSync() {
  carregarSyncEstado();
  $('formLogin').addEventListener('submit', entrar);
  $('formNovaSenha').addEventListener('submit', salvarNovaSenha);
  try { $('loginUsuario').value = localStorage.getItem('caderno_obras_ultimo_login') || ''; } catch { /* ignore */ }
  if (syncConectado()) {
    document.body.classList.remove('sem-sessao'); // sessão salva: abre direto (funciona sem internet)
    definirStatusSync('pendente');
  } else {
    mostrarLogin();
  }
  $('btnSync').addEventListener('click', abrirModalSync);
  $('btnAlterarSenha').addEventListener('click', abrirAlterarSenha);
  $('formAlterarSenha').addEventListener('submit', salvarAlterarSenha);
  $('btnSair').addEventListener('click', sair);
  $('btnSyncAgora').addEventListener('click', async () => {
    await sincronizar({ silencioso: false });
    abrirModalSync();
  });
  $('obrasGrid').addEventListener('focusout', (e) => {
    if (e.target.matches('textarea[data-obs]') && renderPendente) setTimeout(() => {
      if (renderPendente && podeRenderizarAgora()) renderizarAposSync();
    }, 0);
  });
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('offline', () => syncConectado() && definirStatusSync('offline'));
  window.addEventListener('focus', () => sincronizar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sincronizar();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') sincronizar();
  }, CONFIG.sync.intervaloMs);
  if (syncConectado()) sincronizar();
}

/* =========================================================
   Backup / Restauração
   ========================================================= */
function exportarBackup() {
  const pacote = {
    app: 'caderno-de-obras',
    versao: 5,
    exportadoEm: new Date().toISOString(),
    obras,
    fornecedores: cadastros.fornecedor,
    fiscais: cadastros.fiscal
  };
  const blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-caderno-de-obras-${hojeISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup baixado ⬇️');
}

function importarBackup(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const dados = JSON.parse(ev.target.result);
      // Aceita o formato antigo (array de obras) e o novo ({ obras, fornecedores, fiscais })
      const listaObras = Array.isArray(dados) ? dados : dados && Array.isArray(dados.obras) ? dados.obras : null;
      if (!listaObras) throw new Error('formato');
      const normalizados = listaObras.map(normalizarObra);
      const temForn = !Array.isArray(dados) && Array.isArray(dados.fornecedores);
      const temFisc = !Array.isArray(dados) && Array.isArray(dados.fiscais);
      const extra = temForn || temFisc
        ? `, ${plural(temForn ? dados.fornecedores.length : 0, 'fornecedor', 'fornecedores')} e ${plural(temFisc ? dados.fiscais.length : 0, 'fiscal', 'fiscais')}`
        : '';
      if (!confirm(`Restaurar ${plural(normalizados.length, 'obra', 'obras')}${extra} do backup?\nOs dados atuais deste navegador serão substituídos.`)) return;
      // A restauração é a versão mais nova de tudo (vence a nuvem na sincronização)
      const agora = new Date().toISOString();
      normalizados.forEach((o) => { o.atualizadoEm = agora; });
      obras = normalizados;
      if (temForn) cadastros.fornecedor = dados.fornecedores.map(CAD_CFG.fornecedor.normalizar);
      if (temFisc) cadastros.fiscal = dados.fiscais.map(CAD_CFG.fiscal.normalizar);
      // Backup antigo (sem cadastros): completa os cadastros a partir das obras restauradas
      Object.keys(CAD_CFG).forEach((tipo) => {
        sincronizarCadastroComObras(tipo);
        cadastros[tipo].forEach((c) => { c.atualizadoEm = agora; });
        gravarCadastro(tipo);
      });
      expandidos.clear();
      salvarERenderizar();
      toast('Backup restaurado ✅');
    } catch {
      alert('Arquivo de backup inválido ou corrompido.');
    }
  };
  reader.readAsText(file);
}

/* =========================================================
   Abas
   ========================================================= */
const ABAS = { obras: 'tabObras', atas: 'tabAtas', fornecedores: 'tabFornecedores', fiscais: 'tabFiscais' };

function mostrarAba(nome) {
  const aba = ABAS[nome] ? nome : 'obras';
  document.querySelectorAll('.tab').forEach((t) => {
    t.setAttribute('aria-selected', String(t.dataset.tab === aba));
  });
  Object.entries(ABAS).forEach(([chave, id]) => { $(id).hidden = chave !== aba; });
  if (location.hash !== `#${aba}`) history.replaceState(null, '', `#${aba}`);
}

/* =========================================================
   Eventos
   ========================================================= */
function configurarEventos() {
  // Abas
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => mostrarAba(t.dataset.tab)));
  window.addEventListener('hashchange', () => mostrarAba(location.hash.slice(1)));

  // Filtros de obras
  $('filtroBusca').addEventListener('input', renderizarObras);
  $('filtroStatus').addEventListener('change', renderizarObras);
  $('filtroEstado').addEventListener('change', () => { atualizarOpcoesLocalidade(); renderizarObras(); });
  $('filtroCidade').addEventListener('change', renderizarObras);
  $('filtroAtraso').addEventListener('change', renderizarObras);
  $('btnLimparFiltros').addEventListener('click', () => {
    ['filtroBusca', 'filtroStatus', 'filtroEstado', 'filtroCidade', 'filtroAtraso'].forEach((id) => { $(id).value = ''; });
    atualizarOpcoesLocalidade();
    renderizarObras();
  });

  // Gráfico: clique filtra; hover mostra tooltip
  const chart = $('statusChart');
  const tip = $('chartTooltip');
  chart.addEventListener('click', (e) => {
    const row = e.target.closest('.chart-row');
    if (!row) return;
    const f = $('filtroStatus');
    f.value = f.value === row.dataset.status ? '' : row.dataset.status;
    renderizarObras();
    $('obrasMeta').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  chart.addEventListener('pointermove', (e) => {
    const row = e.target.closest('.chart-row');
    if (!row || e.pointerType !== 'mouse') { tip.hidden = true; return; }
    tip.textContent = row.dataset.tip;
    tip.hidden = false;
    const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${e.clientY + 16}px`;
  });
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });

  // Cards: expandir/recolher e ações (delegação)
  const grid = $('obrasGrid');
  grid.addEventListener('click', (e) => {
    const card = e.target.closest('.obra-card');
    if (!card) return;
    const uid = card.dataset.uid;
    const acao = e.target.closest('[data-action]');

    if (acao) {
      e.stopPropagation();
      executarAcao(acao.dataset.action, uid, acao);
      return;
    }
    if (e.target.closest('.card-summary')) alternarCard(card);
  });
  grid.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card-summary')) {
      e.preventDefault();
      alternarCard(e.target.closest('.obra-card'));
    }
  });

  // Aba de atas
  $('atasLista').addEventListener('click', (e) => {
    const acao = e.target.closest('[data-action]');
    const row = e.target.closest('.ata-row');
    if (acao && row) executarAcao(acao.dataset.action, row.dataset.uid, acao);
  });
  $('ataResumo').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const p = PRESETS_ATA.find((x) => x.chave === btn.dataset.preset);
    $('ataFiltroFase').value = p.filtros.fase || '';
    $('ataFiltroMinha').value = p.filtros.minha || '';
    $('ataFiltroFornecedor').value = p.filtros.fornecedor || '';
    $('ataFiltroFiscal').value = p.filtros.fiscal || '';
    $('ataFiltroNumero').value = p.filtros.numero || '';
    renderizarAtas();
  });
  ['ataFiltroFase', 'ataFiltroMinha', 'ataFiltroFornecedor', 'ataFiltroFiscal', 'ataFiltroNumero']
    .forEach((id) => $(id).addEventListener('change', renderizarAtas));
  $('ataFiltroBusca').addEventListener('input', renderizarAtas);
  $('btnLimparFiltrosAta').addEventListener('click', () => {
    ['ataFiltroBusca', 'ataFiltroFase', 'ataFiltroMinha', 'ataFiltroFornecedor', 'ataFiltroFiscal', 'ataFiltroNumero']
      .forEach((id) => { $(id).value = ''; });
    renderizarAtas();
  });

  // Topo
  $('btnNovaObra').addEventListener('click', abrirNovaObra);

  // Modais: botões de fechar, ESC e clique fora (só na pré-visualização)
  document.querySelectorAll('[data-fechar]').forEach((b) => {
    b.addEventListener('click', () => fecharModal(b.dataset.fechar));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const topo = modalAbertoNoTopo();
      if (topo) fecharModal(topo.id);
    }
  });
  $('modalPreview').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) fecharModal('modalPreview');
  });

  // Formulário da obra
  $('formObra').addEventListener('submit', salvarObra);
  $('teveAditivo').addEventListener('change', atualizarCamposAditivo);
  $('tipoAditivo').addEventListener('change', atualizarCamposAditivo);
  ['prazoInicial', 'prazoFinal', 'realInicial', 'realFinal', 'valorObra'].forEach((id) => {
    $(id).addEventListener('input', () => $(id).setCustomValidity(''));
  });
  aplicarMascaraMoeda($('valorObra'));
  aplicarMascaraMoeda($('aditivoValor'));

  // Formulário da ata
  $('formAta').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('formAta').reportValidity()) return;
    if (salvarAtaDoFormulario()) {
      fecharModal('modalAta');
      toast('Ata salva ✅');
    }
  });
  $('btnVisualizarAta').addEventListener('click', () => {
    if (!$('formAta').reportValidity()) return;
    const o = salvarAtaDoFormulario(); // salva antes de visualizar
    if (o) abrirPreviewAta(o.uid);
  });

  // Pré-visualização → impressão
  $('btnImprimirAta').addEventListener('click', () => imprimirAta($('previewConteudo').dataset.uid));

  // Observações da obra (no card) — salva enquanto digita
  grid.addEventListener('input', (e) => {
    const ta = e.target.closest('textarea[data-obs]');
    if (!ta) return;
    const o = obraPorUid(ta.dataset.obs);
    if (!o) return;
    o.observacoes = ta.value;
    o.atualizadoEm = new Date().toISOString();
    const status = ta.parentElement.querySelector('.obs-status');
    if (status) status.textContent = 'Salvando…';
    clearTimeout(ta._t);
    ta._t = setTimeout(() => {
      o.observacoes = txt(ta.value);
      const ok = gravarStorage(obras);
      if (status) status.textContent = ok ? 'Salvo ✓' : 'Erro ao salvar';
    }, 400);
  });

  // ART / Rascunho
  $('formArt').addEventListener('submit', salvarArt);
  $('artEtapa').addEventListener('change', () => {
    if (artEtapaExibida) artNotasRascunho[artEtapaExibida] = $('artObservacao').value;
    exibirNotaEtapaArt($('artEtapa').value);
    const o = obraPorUid($('artObraUid').value);
    if (o) renderizarHistoricoArt(o);
  });

  // Listas de e-mail (+ / ×)
  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-email-add]');
    if (add) {
      const row = adicionarLinhaEmail(add.closest('.email-lista'), '', false);
      row.querySelector('input').focus();
      return;
    }
    const rem = e.target.closest('[data-email-remove]');
    if (rem) rem.closest('.email-row').remove();
  });

  // Cadastros (Fornecedores / Fiscal)
  document.querySelectorAll('[data-cad-novo]').forEach((b) => {
    b.addEventListener('click', () => abrirCadastro(b.dataset.cadNovo));
  });
  document.querySelectorAll('[data-cad-importar]').forEach((b) => {
    b.addEventListener('click', () => importarCadastroDasObras(b.dataset.cadImportar));
  });
  Object.entries(CAD_UI).forEach(([tipo, ui]) => {
    $(ui.busca).addEventListener('input', () => renderizarCadastro(tipo));
    $(ui.ordem).addEventListener('change', () => renderizarCadastro(tipo));
    $(ui.lista).addEventListener('click', (e) => {
      const chip = e.target.closest('[data-abrir-obra]');
      if (chip) { irParaObra(chip.dataset.abrirObra); return; }
      const acao = e.target.closest('[data-cad-acao]');
      const card = e.target.closest('.cad-card');
      if (!acao || !card) return;
      if (acao.dataset.cadAcao === 'editar') abrirCadastro(tipo, card.dataset.uid);
      if (acao.dataset.cadAcao === 'excluir') excluirCadastro(tipo, card.dataset.uid);
    });
  });
  $('formFornecedor').addEventListener('submit', (e) => salvarCadastro('fornecedor', e));
  $('formFiscal').addEventListener('submit', (e) => salvarCadastro('fiscal', e));

  configurarAutopreenchimento();
}

function alternarCard(card) {
  if (!card) return;
  const uid = card.dataset.uid;
  const abrir = !expandidos.has(uid);
  if (abrir) expandidos.add(uid); else expandidos.delete(uid);
  card.classList.toggle('expandido', abrir);
  card.querySelector('.card-summary').setAttribute('aria-expanded', String(abrir));
  card.querySelector('.card-details').hidden = !abrir;
}

function executarAcao(acao, uid, el) {
  switch (acao) {
    case 'ata': abrirModalAta(uid); break;
    case 'art': abrirModalArt(uid); break;
    case 'preview': abrirPreviewAta(uid); break;
    case 'editar': abrirEdicaoObra(uid); break;
    case 'excluir': excluirObra(uid); break;
    case 'copiar': copiarTexto(el.dataset.valor); break;
    default: break;
  }
}

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = texto;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Caminho copiado 📋');
}

/* =========================================================
   Inicialização
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  if (!$('obrasGrid') || !$('modalAta') || !$('statusChart')) {
    alert('Arquivos incompletos: confira se index.html, style.css e script.js estão atualizados e recarregue a página.');
    return;
  }
  configurarEventos();
  obras = carregarObras();
  carregarCadastros();
  atualizarOpcoesLocalidade();
  renderizarTudo();
  mostrarAba(location.hash.slice(1));
  configurarSync();
});
