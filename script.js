const STORAGE_KEY = 'diario_obra_registros_v3';

// Dados iniciais de exemplo
const dadosExemplo = [
  {
    id: 'OBR-2026-001',
    af: 'AF 2026/419',
    status: 'andamento',
    estado: 'MG',
    cidade: 'Januária',
    valorInicial: 185000.00,
    pastaServidor: 'https://drive.google.com',
    objeto: 'serviços de alteração de leiaute no imóvel utilizado pela Agência Januária – MG.',
    agencia: {
      nome: 'Agência Januária',
      gerente: 'Carlos Eduardo Mendes',
      contato: '(38) 98877-1122'
    },
    fiscal: {
      nome: 'Mauro César do Nascimento',
      matricula: 'F086096',
      email: '1717_cotacao@bnb.gov.br',
      contato: '(85) 9 9857-1695'
    },
    fornecedor: {
      empresa: 'DECORA VIDROS LTDA',
      cnpj: '10.513.493/0001-17',
      representante: 'Márcio Gonçalves',
      contato: '(38) 99988-7766',
      email: 'contato@decoravidros.com.br'
    },
    datas: {
      prazoInicial: '2026-08-03',
      prazoFinal: '2026-10-17',
      realInicial: '',
      realFinal: ''
    },
    aditivo: {
      possui: false,
      tipo: '',
      diasPrazo: 0,
      valorAditivo: 0,
      justificativa: ''
    },
    ata: {
      fase: 'elaborando',
      minhaAssinatura: 'sim',
      assinaturaFornecedor: 'nao',
      assinaturaFiscal: 'encaminhada_isabele',
      dataReuniao: '2026-06-23',
      horaReuniao: '10:00',
      emailContato: '1717_cotacao@bnb.gov.br',
      auxiliarNome: 'Francisca Nycole Lira Aguiar',
      auxiliarCargoMatricula: 'Arquiteta e Urbanista - C021219',
      auxiliarContato: '(85) 9 9439-7608',
      fiscalCargo: 'Engenheiro Civil',
      horarioExecucao: 'na semana de 08:00hs às 18:00hs, e aos finais de semana 07:00hs às 17:00hs'
    }
  }
];

let obras = [];

// Referências DOM
let obrasGrid, modalObra, formObra, modalAta, formAta;
let filtroBusca, filtroStatus, filtroEstado, filtroCidade, filtroAtraso;
let teveAditivoSelect, tipoAditivoSelect, valorObraInput, aditivoValorInput;

document.addEventListener('DOMContentLoaded', () => {
  obrasGrid = document.getElementById('obrasGrid');
  modalObra = document.getElementById('modalObra');
  formObra = document.getElementById('formObra');
  modalAta = document.getElementById('modalAta');
  formAta = document.getElementById('formAta');

  filtroBusca = document.getElementById('filtroBusca');
  filtroStatus = document.getElementById('filtroStatus');
  filtroEstado = document.getElementById('filtroEstado');
  filtroCidade = document.getElementById('filtroCidade');
  filtroAtraso = document.getElementById('filtroAtraso');

  teveAditivoSelect = document.getElementById('teveAditivo');
  tipoAditivoSelect = document.getElementById('tipoAditivo');
  valorObraInput = document.getElementById('valorObra');
  aditivoValorInput = document.getElementById('aditivoValor');

  if (!valorObraInput || !teveAditivoSelect || !obrasGrid || !modalAta) {
    alert('Atenção: Salve todos os 3 arquivos (index.html, style.css e script.js) no VS Code e recarregue a página.');
    return;
  }

  aplicarMascaraMoeda(valorObraInput);
  aplicarMascaraMoeda(aditivoValorInput);

  teveAditivoSelect.addEventListener('change', atualizarCamposAditivoModal);
  tipoAditivoSelect.addEventListener('change', atualizarCamposAditivoModal);

  configurarEventos();

  obras = carregarObras();
  atualizarOpcoesFiltrosLocalidade();
  renderizar();
});

// Formatação de Moeda (R$)
function formatarMoeda(valor) {
  const num = Number(valor) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function parseMoeda(texto) {
  if (typeof texto === 'number') return texto;
  if (!texto) return 0;
  const limpo = String(texto).replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.');
  return parseFloat(limpo) || 0;
}

function aplicarMascaraMoeda(input) {
  if (!input) return;
  input.addEventListener('input', () => {
    const apenasDigitos = input.value.replace(/\D/g, '');
    const numero = Number(apenasDigitos) / 100;
    input.value = apenasDigitos ? formatarMoeda(numero) : '';
  });
}

// Controle visual dos campos de Aditivo no Modal
function atualizarCamposAditivoModal() {
  if (!teveAditivoSelect || !tipoAditivoSelect) return;

  const teve = teveAditivoSelect.value === 'sim';
  const tipo = tipoAditivoSelect.value;

  const grupoTipo = document.getElementById('grupoTipoAditivo');
  const grupoCampos = document.getElementById('grupoCamposAditivo');
  const grupoJust = document.getElementById('grupoJustificativaAditivo');
  const campoPrazo = document.getElementById('campoAditivoPrazo');
  const campoValor = document.getElementById('campoAditivoValor');

  if (grupoTipo) grupoTipo.style.display = teve ? 'flex' : 'none';
  if (grupoCampos) grupoCampos.style.display = teve ? 'grid' : 'none';
  if (grupoJust) grupoJust.style.display = teve ? 'flex' : 'none';

  if (teve) {
    if (campoPrazo) campoPrazo.style.display = (tipo === 'prazo' || tipo === 'ambos') ? 'flex' : 'none';
    if (campoValor) campoValor.style.display = (tipo === 'valor' || tipo === 'ambos') ? 'flex' : 'none';
  }
}

// Persistência
function carregarObras() {
  const salvo = localStorage.getItem(STORAGE_KEY);
  if (salvo) {
    try {
      const parsed = JSON.parse(salvo);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      console.error('Erro ao ler localStorage:', e);
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(dadosExemplo));
  return [...dadosExemplo];
}

function salvarNoStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(obras));
  atualizarOpcoesFiltrosLocalidade();
  renderizar();
}

// Manipulação Segura de Datas (UTC)
function calcularDiferencaDias(dataPrevistaStr, dataRealStr) {
  if (!dataPrevistaStr || !dataRealStr) return null;

  const [pAno, pMes, pDia] = dataPrevistaStr.split('-').map(Number);
  const [rAno, rMes, rDia] = dataRealStr.split('-').map(Number);

  const utcPrevista = Date.UTC(pAno, pMes - 1, pDia);
  const utcReal = Date.UTC(rAno, rMes - 1, rDia);

  const msPorDia = 1000 * 60 * 60 * 24;
  return Math.round((utcReal - utcPrevista) / msPorDia);
}

function somarDiasNaData(dataStr, dias) {
  if (!dataStr || !dias) return dataStr;
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dataUTC = new Date(Date.UTC(ano, mes - 1, dia));
  dataUTC.setUTCDate(dataUTC.getUTCDate() + Number(dias));
  return dataUTC.toISOString().split('T')[0];
}

function formatarDataBR(dataStr) {
  if (!dataStr) return '—';
  const [ano, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}/${ano}`;
}

function obterDiaSemanaPT(dataStr) {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dataUTC = new Date(Date.UTC(ano, mes - 1, dia));
  const dias = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado'
  ];
  return dias[dataUTC.getUTCDay()];
}

function avaliarAtrasos(datas, aditivo) {
  const hojeStr = new Date().toISOString().split('T')[0];

  const diasAditivo = (aditivo && aditivo.possui && (aditivo.tipo === 'prazo' || aditivo.tipo === 'ambos'))
    ? Number(aditivo.diasPrazo || 0)
    : 0;

  const dataComAditivo = (diasAditivo > 0 && datas.prazoInicial)
    ? somarDiasNaData(datas.prazoInicial, diasAditivo)
    : null;

  const dataLimiteFinal = dataComAditivo || datas.prazoFinal;

  // 1. Análise de Início
  let infoInicio = { atrasado: false, texto: 'Início não registrado', classe: 'atraso-pendente' };

  if (datas.realInicial) {
    const diffInicio = calcularDiferencaDias(datas.prazoInicial, datas.realInicial);
    if (diffInicio > 0) {
      infoInicio = {
        atrasado: true,
        texto: `⚠️ Começou atrasado (${diffInicio} ${diffInicio === 1 ? 'dia' : 'dias'} de atraso)`,
        classe: 'atraso-sim'
      };
    } else if (diffInicio === 0) {
      infoInicio = {
        atrasado: false,
        texto: '✅ Começou na data exata prevista',
        classe: 'atraso-nao'
      };
    } else {
      infoInicio = {
        atrasado: false,
        texto: `✅ Começou adiantado (${Math.abs(diffInicio)} ${Math.abs(diffInicio) === 1 ? 'dia' : 'dias'} antes)`,
        classe: 'atraso-nao'
      };
    }
  } else if (datas.prazoInicial && hojeStr > datas.prazoInicial) {
    const diasSemIniciar = calcularDiferencaDias(datas.prazoInicial, hojeStr);
    infoInicio = {
      atrasado: true,
      texto: `🚨 Não iniciou! Prazo vencido há ${diasSemIniciar} ${diasSemIniciar === 1 ? 'dia' : 'dias'}`,
      classe: 'atraso-sim'
    };
  }

  // 2. Análise de Término
  let infoFim = null;
  if (datas.realFinal) {
    const diffFim = calcularDiferencaDias(dataLimiteFinal, datas.realFinal);
    if (diffFim > 0) {
      infoFim = {
        atrasado: true,
        texto: `⚠️ Entregue com ${diffFim} ${diffFim === 1 ? 'dia' : 'dias'} de atraso`,
        classe: 'atraso-sim'
      };
    } else {
      infoFim = {
        atrasado: false,
        texto: diffFim === 0
          ? '✅ Entregue no prazo exato'
          : `✅ Entregue ${Math.abs(diffFim)} ${Math.abs(diffFim) === 1 ? 'dia' : 'dias'} antes do prazo`,
        classe: 'atraso-nao'
      };
    }
  } else if (dataLimiteFinal && hojeStr > dataLimiteFinal) {
    const diasVencido = calcularDiferencaDias(dataLimiteFinal, hojeStr);
    infoFim = {
      atrasado: true,
      texto: `🚨 Prazo estourado há ${diasVencido} ${diasVencido === 1 ? 'dia' : 'dias'}`,
      classe: 'atraso-sim'
    };
  }

  return {
    possuiAtraso: infoInicio.atrasado || (infoFim ? infoFim.atrasado : false),
    diasAditivo,
    dataComAditivo,
    infoInicio,
    infoFim
  };
}

// Popula dinamicamente os selects de Estado e Cidade
function atualizarOpcoesFiltrosLocalidade() {
  if (!filtroEstado || !filtroCidade) return;

  const estadoSelecionado = filtroEstado.value;
  const cidadeSelecionada = filtroCidade.value;

  const estados = [...new Set(obras.map(o => o.estado).filter(Boolean))].sort();
  filtroEstado.innerHTML = '<option value="">Todos os estados</option>' +
    estados.map(uf => `<option value="${uf}">${uf}</option>`).join('');
  filtroEstado.value = estados.includes(estadoSelecionado) ? estadoSelecionado : '';

  const obrasFiltradasPorEstado = filtroEstado.value
    ? obras.filter(o => o.estado === filtroEstado.value)
    : obras;

  const cidades = [...new Set(obrasFiltradasPorEstado.map(o => (o.cidade || '').trim()).filter(Boolean))].sort();
  filtroCidade.innerHTML = '<option value="">Todas as cidades</option>' +
    cidades.map(c => `<option value="${c}">${c}</option>`).join('');
  filtroCidade.value = cidades.includes(cidadeSelecionada) ? cidadeSelecionada : '';
}

function traducaoStatus(status) {
  const mapa = {
    planejamento: 'Em Planejamento',
    andamento: 'Em Andamento',
    pausado: 'Pausado',
    finalizado: 'Finalizado'
  };
  return mapa[status] || status;
}

function traducaoAssinaturaFiscal(valor) {
  const mapa = {
    nao_iniciado: 'Pendente',
    encaminhada_isabele: 'Encaminhada a Isabele',
    anexada_ged: 'Anexada no GED',
    ata_assinada: 'Ata assinada'
  };
  return mapa[valor] || 'Pendente';
}

function rotuloTipoAditivo(aditivo) {
  if (!aditivo || !aditivo.possui) return '';
  if (aditivo.tipo === 'prazo') return `📑 Aditivo de Prazo (+${aditivo.diasPrazo || 0}d)`;
  if (aditivo.tipo === 'valor') return `📑 Aditivo de Valor (${formatarMoeda(aditivo.valorAditivo)})`;
  return `📑 Aditivo Prazo (+${aditivo.diasPrazo || 0}d) e Valor`;
}

// Renderização principal em Card Horizontal
function renderizar() {
  const termo = (filtroBusca?.value || '').toLowerCase().trim();
  const statusF = filtroStatus?.value || '';
  const estadoF = filtroEstado?.value || '';
  const cidadeF = filtroCidade?.value || '';
  const atrasoF = filtroAtraso?.value || '';

  let totalAtrasadasGeral = 0;
  let somaValorObrasGeral = 0;

  const filtradas = obras.map((obra, index) => {
    const aditivo = obra.aditivo || { possui: false };
    const ata = obra.ata || {
      fase: 'elaborando',
      minhaAssinatura: 'nao',
      assinaturaFornecedor: 'nao',
      assinaturaFiscal: 'nao_iniciado'
    };

    const valorInicial = Number(obra.valorInicial || 0);
    const valorAditivo = (aditivo.possui && (aditivo.tipo === 'valor' || aditivo.tipo === 'ambos'))
      ? Number(aditivo.valorAditivo || 0)
      : 0;

    somaValorObrasGeral += valorInicial;

    const avaliacao = avaliarAtrasos(obra.datas || {}, aditivo);
    if (avaliacao.possuiAtraso) totalAtrasadasGeral++;

    return { obra, index, avaliacao, valorInicial, valorAditivo, aditivo, ata };
  }).filter(({ obra, avaliacao }) => {
    if (statusF && obra.status !== statusF) return false;
    if (estadoF && obra.estado !== estadoF) return false;
    if (cidadeF && (obra.cidade || '').trim().toLowerCase() !== cidadeF.toLowerCase()) return false;
    if (atrasoF === 'atrasada' && !avaliacao.possuiAtraso) return false;
    if (atrasoF === 'no_prazo' && avaliacao.possuiAtraso) return false;

    if (termo) {
      const textoBusca = [
        obra.id,
        obra.af,
        obra.cidade,
        obra.estado,
        obra.objeto,
        obra.agencia?.nome,
        obra.agencia?.gerente,
        obra.fiscal?.nome,
        obra.fiscal?.matricula,
        obra.fornecedor?.empresa,
        obra.fornecedor?.cnpj
      ].join(' ').toLowerCase();

      if (!textoBusca.includes(termo)) return false;
    }

    return true;
  });

  // Atualiza KPIs
  document.getElementById('kpiTotal').textContent = obras.length;
  document.getElementById('kpiAndamento').textContent = obras.filter(o => o.status === 'andamento').length;
  document.getElementById('kpiAtrasadas').textContent = totalAtrasadasGeral;
  document.getElementById('kpiFinalizadas').textContent = obras.filter(o => o.status === 'finalizado').length;
  document.getElementById('kpiValorTotal').textContent = formatarMoeda(somaValorObrasGeral);

  // Renderiza Cards Horizontais
  if (filtradas.length === 0) {
    obrasGrid.innerHTML = `
      <div class="empty-state">
        <h3>Nenhuma obra encontrada</h3>
        <p>Ajuste os filtros acima ou clique em <strong>+ Nova Obra</strong> para cadastrar.</p>
      </div>`;
    return;
  }

  obrasGrid.innerHTML = filtradas.map(({ obra, index, avaliacao, valorInicial, valorAditivo, aditivo, ata }) => `
    <article class="obra-card">
      <div class="card-top">
        <div class="card-ids">
          <span class="badge-id">${escapeHTML(obra.id)}</span>
          <span class="badge-af" title="Autorização de Fornecimento">AF: ${escapeHTML(obra.af)}</span>
          ${aditivo.possui ? `<span class="badge-aditivo">${rotuloTipoAditivo(aditivo)}</span>` : ''}
          <span class="card-location-inline">📍 ${escapeHTML(obra.cidade)} / ${escapeHTML(obra.estado)}</span>
          ${obra.pastaServidor
            ? `<a href="${escapeURI(obra.pastaServidor)}" target="_blank" rel="noopener noreferrer" class="link-pasta">📁 Pasta Servidor ↗</a>`
            : `<span class="sem-pasta">Sem pasta</span>`}
        </div>
        <span class="badge-status status-${obra.status}">${traducaoStatus(obra.status)}</span>
      </div>

      <div class="card-horizontal-body">
        <!-- Coluna 1: Objeto, Valor e Agência -->
        <div class="card-col">
          <div class="card-objeto">
            <strong>Objeto:</strong> ${escapeHTML(obra.objeto)}
          </div>

          <div class="finance-box">
            <div><strong>💰 Valor da Obra:</strong> ${formatarMoeda(valorInicial)}</div>
            ${valorAditivo > 0 ? `
              <div class="finance-total">📑 Aditivo de Valor: ${formatarMoeda(valorAditivo)}</div>
            ` : ''}
            ${aditivo.possui && aditivo.justificativa ? `
              <div style="font-size:0.78rem; color:#6b7280; margin-top:2px;"><em>${escapeHTML(aditivo.justificativa)}</em></div>
            ` : ''}
          </div>

          <div class="info-block no-border">
            <span class="info-block-title">🏦 Agência</span>
            <div><strong>${escapeHTML(obra.agencia?.nome)}</strong></div>
            <div>Gerente: ${escapeHTML(obra.agencia?.gerente || '—')} • ${escapeHTML(obra.agencia?.contato || '—')}</div>
          </div>
        </div>

        <!-- Coluna 2: Fiscal e Fornecedor -->
        <div class="card-col">
          <div class="info-block no-border">
            <span class="info-block-title">👷 Fiscal Responsável</span>
            <div><strong>${escapeHTML(obra.fiscal?.nome)}</strong> (Mat: ${escapeHTML(obra.fiscal?.matricula)})</div>
            <div>${escapeHTML(obra.fiscal?.email || '—')} • ${escapeHTML(obra.fiscal?.contato || '—')}</div>
          </div>

          <div class="info-block">
            <span class="info-block-title">🏢 Fornecedor</span>
            <div><strong>${escapeHTML(obra.fornecedor?.empresa)}</strong> ${obra.fornecedor?.cnpj ? `— CNPJ: ${escapeHTML(obra.fornecedor.cnpj)}` : ''}</div>
            <div>Rep.: ${escapeHTML(obra.fornecedor?.representante || '—')} • ${escapeHTML(obra.fornecedor?.contato || '—')}</div>
            ${obra.fornecedor?.email ? `<div>E-mail: ${escapeHTML(obra.fornecedor.email)}</div>` : ''}
          </div>
        </div>

        <!-- Coluna 3: Prazos, Atrasos e Status da Ata -->
        <div class="card-col">
          <div class="dates-box">
            <div class="dates-row">
              <span><strong>Prazo Contrato:</strong> ${formatarDataBR(obra.datas?.prazoInicial)} até ${formatarDataBR(obra.datas?.prazoFinal)}</span>
            </div>

            ${avaliacao.dataComAditivo ? `
              <div class="prazo-aditivado">
                ⏱️ <strong>Aditivo de Prazo (+${avaliacao.diasAditivo} dias a partir do início):</strong> ${formatarDataBR(avaliacao.dataComAditivo)}
              </div>
            ` : ''}

            <div class="dates-row">
              <span><strong>Execução Real:</strong> ${formatarDataBR(obra.datas?.realInicial)} até ${formatarDataBR(obra.datas?.realFinal)}</span>
            </div>

            <div class="alert-atraso ${avaliacao.infoInicio.classe}">
              ${avaliacao.infoInicio.texto}
            </div>

            ${avaliacao.infoFim ? `
              <div class="alert-atraso ${avaliacao.infoFim.classe}">
                ${avaliacao.infoFim.texto}
              </div>` : ''}
          </div>

          <!-- Bloco Status da Ata -->
          <div class="ata-summary-box">
            <div class="ata-summary-header">
              <span>📄 Ata de Abertura</span>
              <span class="ata-fase-pill ${ata.fase === 'elaborada' ? 'fase-elaborada' : 'fase-elaborando'}">
                ${ata.fase === 'elaborada' ? 'Elaborada' : 'Elaborando'}
              </span>
            </div>
            <div class="ata-checks">
              <span class="ata-tag">Minha Assin.: <strong>${ata.minhaAssinatura === 'sim' ? 'Sim ✅' : 'Não ⏳'}</strong></span>
              <span class="ata-tag">Fornecedor: <strong>${ata.assinaturaFornecedor === 'sim' ? 'Sim ✅' : 'Não ⏳'}</strong></span>
              <span class="ata-tag">Fiscal: <strong>${traducaoAssinaturaFiscal(ata.assinaturaFiscal)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      <div class="card-footer">
        <button class="btn btn-ata btn-sm" onclick="abrirModalAta(${index})">📄 Ata & Assinaturas</button>
        <button class="btn btn-ghost btn-sm" onclick="editarObra(${index})">✏️ Editar Obra</button>
        <button class="btn btn-danger btn-sm" onclick="excluirObra(${index})">🗑️ Excluir</button>
      </div>
    </article>
  `).join('');
}

// Sanitização básica contra XSS
function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeURI(url) {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '#';
  } catch {
    return '#';
  }
}

function fecharModal() {
  if (modalObra) modalObra.classList.remove('open');
}

function fecharModalAta() {
  if (modalAta) modalAta.classList.remove('open');
}

function configurarEventos() {
  filtroBusca?.addEventListener('input', renderizar);
  filtroStatus?.addEventListener('change', renderizar);
  filtroEstado?.addEventListener('change', () => {
    atualizarOpcoesFiltrosLocalidade();
    renderizar();
  });
  filtroCidade?.addEventListener('change', renderizar);
  filtroAtraso?.addEventListener('change', renderizar);

  document.getElementById('btnLimparFiltros')?.addEventListener('click', () => {
    filtroBusca.value = '';
    filtroStatus.value = '';
    filtroEstado.value = '';
    atualizarOpcoesFiltrosLocalidade();
    filtroCidade.value = '';
    filtroAtraso.value = '';
    renderizar();
  });

  document.getElementById('btnNovaObra')?.addEventListener('click', () => {
    formObra.reset();
    document.getElementById('obraEditIndex').value = '';
    document.getElementById('modalTitulo').textContent = 'Nova Obra';
    teveAditivoSelect.value = 'nao';
    atualizarCamposAditivoModal();
    modalObra.classList.add('open');
  });

  document.getElementById('btnFecharModal')?.addEventListener('click', fecharModal);
  document.getElementById('btnCancelarModal')?.addEventListener('click', fecharModal);

  document.getElementById('btnFecharModalAta')?.addEventListener('click', fecharModalAta);
  document.getElementById('btnCancelarModalAta')?.addEventListener('click', fecharModalAta);

  // Salvar Obra
  formObra?.addEventListener('submit', (e) => {
    e.preventDefault();

    const possuiAditivo = teveAditivoSelect.value === 'sim';
    const tipoAditivo = tipoAditivoSelect.value;
    const editIndex = document.getElementById('obraEditIndex').value;

    // Preserva os dados da Ata se já existirem
    const ataExistente = editIndex !== '' ? (obras[Number(editIndex)].ata || {}) : {};

    const novaObra = {
      id: document.getElementById('idObra').value.trim(),
      af: document.getElementById('afCodigo').value.trim(),
      status: document.getElementById('statusObra').value,
      estado: document.getElementById('estadoObra').value,
      cidade: document.getElementById('cidadeObra').value.trim(),
      valorInicial: parseMoeda(valorObraInput.value),
      pastaServidor: document.getElementById('pastaServidor').value.trim(),
      objeto: document.getElementById('objetoContrato').value.trim(),
      agencia: {
        nome: document.getElementById('agenciaNome').value.trim(),
        gerente: document.getElementById('gerenteNome').value.trim(),
        contato: document.getElementById('gerenteContato').value.trim()
      },
      fiscal: {
        nome: document.getElementById('fiscalNome').value.trim(),
        matricula: document.getElementById('fiscalMatricula').value.trim(),
        email: document.getElementById('fiscalEmail').value.trim(),
        contato: document.getElementById('fiscalContato').value.trim()
      },
      fornecedor: {
        empresa: document.getElementById('fornecedorEmpresa').value.trim(),
        cnpj: document.getElementById('fornecedorCnpj').value.trim(),
        representante: document.getElementById('representanteNome').value.trim(),
        contato: document.getElementById('representanteContato').value.trim(),
        email: document.getElementById('representanteEmail').value.trim()
      },
      datas: {
        prazoInicial: document.getElementById('prazoInicial').value,
        prazoFinal: document.getElementById('prazoFinal').value,
        realInicial: document.getElementById('realInicial').value,
        realFinal: document.getElementById('realFinal').value
      },
      aditivo: {
        possui: possuiAditivo,
        tipo: possuiAditivo ? tipoAditivo : '',
        diasPrazo: (possuiAditivo && (tipoAditivo === 'prazo' || tipoAditivo === 'ambos'))
          ? Number(document.getElementById('aditivoDias').value || 0)
          : 0,
        valorAditivo: (possuiAditivo && (tipoAditivo === 'valor' || tipoAditivo === 'ambos'))
          ? parseMoeda(aditivoValorInput.value)
          : 0,
        justificativa: possuiAditivo ? document.getElementById('aditivoJustificativa').value.trim() : ''
      },
      ata: ataExistente
    };

    if (editIndex !== '') {
      obras[Number(editIndex)] = novaObra;
    } else {
      obras.unshift(novaObra);
    }

    salvarNoStorage();
    fecharModal();
  });

  // Salvar Fases e Dados da Ata
  formAta?.addEventListener('submit', (e) => {
    e.preventDefault();
    const index = Number(document.getElementById('ataObraIndex').value);
    if (isNaN(index) || !obras[index]) return;

    obras[index].ata = capturarDadosFormularioAta();
    salvarNoStorage();
    fecharModalAta();
  });

  // Gerar e Imprimir Documento da Ata
  document.getElementById('btnGerarDocumentoAta')?.addEventListener('click', () => {
    const index = Number(document.getElementById('ataObraIndex').value);
    if (isNaN(index) || !obras[index]) return;

    // Salva automaticamente as alterações antes de gerar
    obras[index].ata = capturarDadosFormularioAta();
    salvarNoStorage();

    gerarJanelaImpressaoAta(obras[index]);
  });

  // Backup e Restauração JSON
  document.getElementById('btnExportar')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(obras, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-diario-obra-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('inputImportar')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const dadosImportados = JSON.parse(event.target.result);
        if (Array.isArray(dadosImportados)) {
          obras = dadosImportados;
          salvarNoStorage();
          alert('Backup restaurado com sucesso!');
        } else {
          alert('Arquivo JSON inválido.');
        }
      } catch {
        alert('Erro ao ler o arquivo de backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}

function capturarDadosFormularioAta() {
  return {
    fase: document.getElementById('ataFase').value,
    minhaAssinatura: document.getElementById('ataMinhaAssinatura').value,
    assinaturaFornecedor: document.getElementById('ataAssinaturaFornecedor').value,
    assinaturaFiscal: document.getElementById('ataAssinaturaFiscal').value,
    dataReuniao: document.getElementById('ataDataReuniao').value,
    horaReuniao: document.getElementById('ataHoraReuniao').value,
    emailContato: document.getElementById('ataEmailContato').value.trim(),
    auxiliarNome: document.getElementById('ataAuxiliarNome').value.trim(),
    auxiliarCargoMatricula: document.getElementById('ataAuxiliarCargoMatricula').value.trim(),
    auxiliarContato: document.getElementById('ataAuxiliarContato').value.trim(),
    fiscalCargo: document.getElementById('ataFiscalCargo').value.trim(),
    horarioExecucao: document.getElementById('ataHorarioExecucao').value.trim()
  };
}

// Abrir Modal da Ata
window.abrirModalAta = function(index) {
  const o = obras[index];
  if (!o) return;

  const ata = o.ata || {};
  const hojeStr = new Date().toISOString().split('T')[0];

  document.getElementById('ataObraIndex').value = index;
  document.getElementById('modalAtaTitulo').textContent = `📄 Ata de Abertura — ${o.id} (${o.agencia?.nome || ''})`;

  document.getElementById('ataFase').value = ata.fase || 'elaborando';
  document.getElementById('ataMinhaAssinatura').value = ata.minhaAssinatura || 'nao';
  document.getElementById('ataAssinaturaFornecedor').value = ata.assinaturaFornecedor || 'nao';
  document.getElementById('ataAssinaturaFiscal').value = ata.assinaturaFiscal || 'nao_iniciado';

  document.getElementById('ataDataReuniao').value = ata.dataReuniao || hojeStr;
  document.getElementById('ataHoraReuniao').value = ata.horaReuniao || '10:00';
  document.getElementById('ataEmailContato').value = ata.emailContato || o.fiscal?.email || '1717_cotacao@bnb.gov.br';
  document.getElementById('ataAuxiliarNome').value = ata.auxiliarNome || '';
  document.getElementById('ataAuxiliarCargoMatricula').value = ata.auxiliarCargoMatricula || '';
  document.getElementById('ataAuxiliarContato').value = ata.auxiliarContato || '';
  document.getElementById('ataFiscalCargo').value = ata.fiscalCargo || 'Engenheiro Civil';
  document.getElementById('ataHorarioExecucao').value = ata.horarioExecucao || 'na semana de 08:00hs às 18:00hs, e aos finais de semana 07:00hs às 17:00hs';

  modalAta.classList.add('open');
};

// Gera o Documento Oficial da Ata substituindo todos os campos da Obra
function gerarJanelaImpressaoAta(obra) {
  const ata = obra.ata || {};
  const empresa = escapeHTML(obra.fornecedor?.empresa || '[EMPRESA]');
  const cnpj = escapeHTML(obra.fornecedor?.cnpj || '[CNPJ]');
  const af = escapeHTML(obra.af || '[AF]');
  const objeto = escapeHTML(obra.objeto || '[OBJETO DO CONTRATO]');
  const agencia = escapeHTML(obra.agencia?.nome || '[AGÊNCIA]');
  const uf = escapeHTML(obra.estado || '[UF]');
  const agenciaComUf = `${agencia} – ${uf}`;

  const dataReuniaoBR = formatarDataBR(ata.dataReuniao);
  const horaReuniao = escapeHTML(ata.horaReuniao || '10:00');

  const fiscalNome = escapeHTML(obra.fiscal?.nome || '[FISCAL]');
  const fiscalMatricula = escapeHTML(obra.fiscal?.matricula || '');
  const fiscalCargo = escapeHTML(ata.fiscalCargo || 'Engenheiro Civil');
  const fiscalContato = escapeHTML(obra.fiscal?.contato || '');

  const auxiliarNome = escapeHTML(ata.auxiliarNome || '[AUXILIAR TÉCNICO]');
  const auxiliarCargoMat = escapeHTML(ata.auxiliarCargoMatricula || '');
  const auxiliarContato = escapeHTML(ata.auxiliarContato || '');

  const repNome = escapeHTML(obra.fornecedor?.representante || '[REPRESENTANTE]');

  const dataInicioBR = formatarDataBR(obra.datas?.prazoInicial);
  const diaSemanaInicio = obterDiaSemanaPT(obra.datas?.prazoInicial);
  const inicioTexto = obra.datas?.prazoInicial
    ? `${dataInicioBR} (${diaSemanaInicio})`
    : '[DATA DE INÍCIO]';

  const horarioExec = escapeHTML(ata.horarioExecucao || 'na semana de 08:00hs às 18:00hs, e aos finais de semana 07:00hs às 17:00hs');
  const emailExec = escapeHTML(ata.emailContato || '1717_cotacao@bnb.gov.br');

  const janela = window.open('', '_blank', 'width=900,height=800');
  janela.document.write(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>ATA DE ABERTURA DE OBRA - ${agencia} (${uf}) - ${af}</title>
      <style>
        @page { margin: 2cm; }
        body {
          font-family: Arial, Helvetica, sans-serif;
          font-size: 11pt;
          line-height: 1.45;
          color: #000;
          max-width: 800px;
          margin: 0 auto;
          padding: 20px;
        }
        .no-print {
          background: #1c1b18;
          color: #fff;
          padding: 12px 18px;
          border-radius: 8px;
          margin-bottom: 24px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .btn-print {
          background: #d97706;
          color: #fff;
          border: none;
          padding: 8px 16px;
          border-radius: 6px;
          font-weight: bold;
          cursor: pointer;
        }
        @media print {
          .no-print { display: none; }
          body { padding: 0; }
        }
        h1 {
          font-size: 12pt;
          text-align: justify;
          margin-bottom: 12px;
        }
        p {
          text-align: justify;
          margin-bottom: 10px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 14px 0;
          font-size: 10.5pt;
        }
        th, td {
          border: 1px solid #000;
          padding: 7px 10px;
          text-align: left;
        }
        th {
          background-color: #f2f2f2;
        }
        ul {
          margin: 8px 0 14px 22px;
          text-align: justify;
        }
        li {
          margin-bottom: 6px;
        }
        .assinaturas {
          margin-top: 50px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 40px 24px;
          text-align: center;
        }
        .assinatura-box {
          padding-top: 8px;
        }
        .linha-assinatura {
          border-top: 1px solid #000;
          padding-top: 5px;
          font-size: 10pt;
        }
        .assinatura-full {
          grid-column: 1 / -1;
          max-width: 360px;
          margin: 10px auto 0;
          width: 100%;
        }
      </style>
    </head>
    <body>
      <div class="no-print">
        <span>Visualização da Ata preenchida automaticamente com os dados da obra.</span>
        <button class="btn-print" onclick="window.print()">🖨️ Imprimir / Salvar PDF</button>
      </div>

      <h1>ATA DA REUNIÃO - Abertura da Contratação para os ${objeto}</h1>

      <p>
        <strong>Empresa:</strong> ${empresa}<br>
        <strong>CNPJ:</strong> ${cnpj}<br>
        <strong>AUTORIZAÇÃO DE FORNECIMENTO N° ${af}</strong>
      </p>

      <p>
        Às ${horaReuniao}h do dia ${dataReuniaoBR} foi realizada reunião de abertura para os ${objeto}, na ${agenciaComUf}, contando com as seguintes participações:
      </p>

      <table>
        <thead>
          <tr>
            <th style="width: 48%;">FUNÇÕES</th>
            <th style="width: 52%;">NOME</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Fiscal técnico(a) do contrato – ${fiscalCargo}</td>
            <td>${fiscalNome}${fiscalMatricula ? ` – ${fiscalMatricula}` : ''}</td>
          </tr>
          ${auxiliarNome && auxiliarNome !== '[AUXILIAR TÉCNICO]' ? `
          <tr>
            <td>Auxiliar da fiscalização – ${escapeHTML(auxiliarCargoMat.split('-')[0].trim())}</td>
            <td>${auxiliarNome}${auxiliarCargoMat.includes('-') ? ` – ${escapeHTML(auxiliarCargoMat.split('-')[1].trim())}` : ''}</td>
          </tr>` : ''}
          <tr>
            <td>Representante – ${empresa}</td>
            <td>${repNome}</td>
          </tr>
        </tbody>
      </table>

      <p>Na reunião foram discutidas as seguintes questões de relevância a respeito da referida obra:</p>

      <ul>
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
      </ul>

      <p>Após manifestação das partes restaram os seguintes compromissos com seus respectivos responsáveis:</p>

      <ul>
        <li>Obra prevista para iniciar dia <strong>${inicioTexto}</strong>;</li>
        <li>Execução dos serviços ${horarioExec}.</li>
      </ul>

      <p>
        <strong>Contatos para assuntos relacionados à execução:</strong><br>
        a) E-mail: ${emailExec};<br>
        b) Fiscal do Contrato: ${fiscalContato ? `${fiscalContato} – ` : ''}${fiscalNome};<br>
        ${auxiliarNome && auxiliarNome !== '[AUXILIAR TÉCNICO]' ? `c) Suporte Técnico: ${auxiliarContato ? `${auxiliarContato} – ` : ''}${auxiliarNome}.` : ''}
      </p>

      <p>
        Não tendo nada mais a registrar, a reunião foi encerrada, sendo elaborada a presente ata que segue assinada pelas partes, que leram o documento e concordaram com todos os termos.
      </p>

      <div class="assinaturas">
        <div class="assinatura-box">
          <div class="linha-assinatura">
            <strong>${fiscalNome}</strong><br>
            Fiscal do Contrato – ${fiscalCargo}
          </div>
        </div>

        ${auxiliarNome && auxiliarNome !== '[AUXILIAR TÉCNICO]' ? `
        <div class="assinatura-box">
          <div class="linha-assinatura">
            <strong>${auxiliarNome}</strong><br>
            ${escapeHTML(auxiliarCargoMat.split('-')[0].trim())}
          </div>
        </div>` : ''}

        <div class="assinatura-box assinatura-full">
          <div class="linha-assinatura">
            <strong>${empresa}</strong><br>
            ${repNome}
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
  janela.document.close();
}

// Editar Obra
window.editarObra = function(index) {
  const o = obras[index];
  if (!o) return;

  document.getElementById('obraEditIndex').value = index;
  document.getElementById('modalTitulo').textContent = `Editar Obra — ${o.id}`;

  document.getElementById('idObra').value = o.id || '';
  document.getElementById('afCodigo').value = o.af || '';
  document.getElementById('statusObra').value = o.status || 'planejamento';
  document.getElementById('estadoObra').value = o.estado || '';
  document.getElementById('cidadeObra').value = o.cidade || '';
  valorObraInput.value = o.valorInicial ? formatarMoeda(o.valorInicial) : '';
  document.getElementById('pastaServidor').value = o.pastaServidor || '';
  document.getElementById('objetoContrato').value = o.objeto || '';

  document.getElementById('agenciaNome').value = o.agencia?.nome || '';
  document.getElementById('gerenteNome').value = o.agencia?.gerente || '';
  document.getElementById('gerenteContato').value = o.agencia?.contato || '';

  document.getElementById('fiscalNome').value = o.fiscal?.nome || '';
  document.getElementById('fiscalMatricula').value = o.fiscal?.matricula || '';
  document.getElementById('fiscalEmail').value = o.fiscal?.email || '';
  document.getElementById('fiscalContato').value = o.fiscal?.contato || '';

  document.getElementById('fornecedorEmpresa').value = o.fornecedor?.empresa || '';
  document.getElementById('fornecedorCnpj').value = o.fornecedor?.cnpj || '';
  document.getElementById('representanteNome').value = o.fornecedor?.representante || '';
  document.getElementById('representanteContato').value = o.fornecedor?.contato || '';
  document.getElementById('representanteEmail').value = o.fornecedor?.email || '';

  document.getElementById('prazoInicial').value = o.datas?.prazoInicial || '';
  document.getElementById('prazoFinal').value = o.datas?.prazoFinal || '';
  document.getElementById('realInicial').value = o.datas?.realInicial || '';
  document.getElementById('realFinal').value = o.datas?.realFinal || '';

  const ad = o.aditivo || { possui: false };
  teveAditivoSelect.value = ad.possui ? 'sim' : 'nao';
  tipoAditivoSelect.value = ad.tipo || 'prazo';
  document.getElementById('aditivoDias').value = ad.diasPrazo || '';
  aditivoValorInput.value = ad.valorAditivo ? formatarMoeda(ad.valorAditivo) : '';
  document.getElementById('aditivoJustificativa').value = ad.justificativa || '';
  atualizarCamposAditivoModal();

  modalObra.classList.add('open');
};

// Excluir Obra
window.excluirObra = function(index) {
  const o = obras[index];
  if (!o) return;
  if (confirm(`Deseja realmente excluir a obra "${o.id}" (${o.agencia?.nome || ''})?`)) {
    obras.splice(index, 1);
    salvarNoStorage();
  }
};