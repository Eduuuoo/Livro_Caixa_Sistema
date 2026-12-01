/**
 * CADERNO DE CAIXA - ENTRADAS E SAÍDAS
 * Interface simples, intuitiva e sincronizada em tempo real com SQLite local
 */

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

const formatadorNumero = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

const estado = {
  transacoes: [],
  resumo: {
    total_entradas: 0,
    total_saidas: 0,
    saldo: 0,
    qtd_entradas: 0,
    qtd_saidas: 0,
    total_registros: 0
  },
  filtros: {
    periodo: 'hoje', // 'hoje' | 'mes' | 'todos' | 'custom'
    dataInicio: '',
    dataFim: '',
    tipo: 'todos',
    formaPagamento: 'todos',
    busca: ''
  },
  ultimoIdDestacado: null,
  salvando: false,
  dataReferenciaHoje: ''
};

// ==================== INICIALIZAÇÃO ====================
document.addEventListener('DOMContentLoaded', () => {
  estado.dataReferenciaHoje = obterDataHoje();
  iniciarRelogio();
  definirDataAtualFormulario();
  aplicarFiltroHoje(false);
  registrarEventosFormulario();
  registrarEventosFiltros();
  registrarEventosModal();
  registrarEventosRelatorios();
  registrarEventosBackup();
  configurarAtalhosTeclado();
  verificarConexaoECarregar();
});

async function verificarConexaoECarregar() {
  const pill = document.getElementById('status-conexao');
  const pillTexto = document.getElementById('status-conexao-texto');
  const alerta = document.getElementById('alerta-conexao');
  const alertaMsg = document.getElementById('alerta-conexao-msg');

  if (window.location.protocol === 'file:') {
    pill.classList.add('status-erro');
    pillTexto.textContent = 'Sem servidor local';
    alerta.style.display = 'block';
    alertaMsg.textContent = 'Você abriu o arquivo HTML direto da pasta. Para gravar as anotações no banco de dados, dê um duplo clique em "iniciar_sistema.bat" e use o endereço http://localhost:3000.';
    return;
  }

  try {
    const resp = await fetch('/api/status', { cache: 'no-store' });
    if (!resp.ok) throw new Error('Servidor indisponível');
    pill.classList.remove('status-erro');
    pillTexto.textContent = 'Salvo no computador';
    alerta.style.display = 'none';
    await carregarDados();
  } catch (err) {
    pill.classList.add('status-erro');
    pillTexto.textContent = 'Servidor desconectado';
    alerta.style.display = 'block';
    alertaMsg.textContent = 'Não foi possível conectar ao servidor local. Verifique se a janela do "iniciar_sistema.bat" está aberta.';
  }
}

function configurarAtalhosTeclado() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      const inputDesc = document.getElementById('input-descricao');
      if (inputDesc) {
        inputDesc.focus();
        inputDesc.select();
      }
    }
    if (e.key === 'F9') {
      e.preventDefault();
      const btnImprimir = document.getElementById('btn-imprimir-relatorio');
      if (btnImprimir) btnImprimir.click();
    }
  });
}

function iniciarRelogio() {
  const el = document.getElementById('relogio-topo');
  function atualizar() {
    const agora = new Date();
    const dataTxt = agora.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const horaTxt = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    el.textContent = `${dataTxt} • ${horaTxt}`;

    // Se o dia virou enquanto a página estava aberta, atualiza o filtro "Hoje"
    const hojeAtual = obterDataHoje();
    if (hojeAtual !== estado.dataReferenciaHoje) {
      estado.dataReferenciaHoje = hojeAtual;
      if (estado.filtros.periodo === 'hoje') {
        aplicarFiltroHoje(true);
      }
    }
  }
  atualizar();
  setInterval(atualizar, 15000);
}

// ==================== CONVERSÃO SEGURA DE MOEDA E DATA ====================
function parseValorBR(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : NaN;
  if (texto === null || texto === undefined) return NaN;
  let limpo = String(texto).trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!limpo) return NaN;

  const temVirgula = limpo.includes(',');
  const temPonto = limpo.includes('.');
  if (temVirgula && temPonto) {
    if (limpo.lastIndexOf(',') > limpo.lastIndexOf('.')) {
      limpo = limpo.replace(/\./g, '').replace(',', '.');
    } else {
      limpo = limpo.replace(/,/g, '');
    }
  } else if (temVirgula) {
    limpo = limpo.replace(',', '.');
  }

  const num = Number(limpo);
  return Number.isFinite(num) ? num : NaN;
}

function formatarParaInputBR(numero) {
  const n = Number(numero);
  if (!Number.isFinite(n) || n <= 0) return '';
  return n.toFixed(2).replace('.', ',');
}

function obterDataHoraLocalISO(data = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`;
}

function obterDataHoje() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function definirDataAtualFormulario() {
  const inputData = document.getElementById('input-data');
  if (inputData) {
    inputData.value = obterDataHoraLocalISO();
  }
}

// ==================== FORMULÁRIO DE ANOTAÇÃO RÁPIDA ====================
function registrarEventosFormulario() {
  const form = document.getElementById('form-transacao');
  const btnEntrada = document.getElementById('btn-tipo-entrada');
  const btnSaida = document.getElementById('btn-tipo-saida');
  const inputTipo = document.getElementById('input-tipo');
  const btnSalvar = document.getElementById('btn-salvar-lancamento');

  const btnToggleDetalhes = document.getElementById('btn-toggle-detalhes');
  const painelDetalhes = document.getElementById('painel-detalhes-extras');

  const inputDesc = document.getElementById('input-descricao');
  const inputQtd = document.getElementById('input-quantidade');
  const inputUnit = document.getElementById('input-valor-unitario');
  const inputTotal = document.getElementById('input-valor-total');
  const inputData = document.getElementById('input-data');
  const inputCategoria = document.getElementById('input-categoria');
  const inputObs = document.getElementById('input-observacoes');

  function selecionarTipo(tipo) {
    inputTipo.value = tipo;
    if (tipo === 'entrada') {
      btnEntrada.classList.add('ativo-entrada');
      btnSaida.classList.remove('ativo-saida');
      btnSalvar.classList.add('btn-submit-entrada');
      btnSalvar.classList.remove('btn-submit-saida');
    } else {
      btnSaida.classList.add('ativo-saida');
      btnEntrada.classList.remove('ativo-entrada');
      btnSalvar.classList.add('btn-submit-saida');
      btnSalvar.classList.remove('btn-submit-entrada');
    }
    inputDesc.focus();
  }

  btnEntrada.addEventListener('click', () => selecionarTipo('entrada'));
  btnSaida.addEventListener('click', () => selecionarTipo('saida'));

  // Mostrar/ocultar detalhes opcionais
  btnToggleDetalhes.addEventListener('click', () => {
    const aberto = painelDetalhes.style.display !== 'none';
    if (aberto) {
      painelDetalhes.style.display = 'none';
      btnToggleDetalhes.textContent = '+ Mais detalhes (data, categoria, quantidade, observação)';
      btnToggleDetalhes.setAttribute('aria-expanded', 'false');
    } else {
      definirDataAtualFormulario();
      painelDetalhes.style.display = 'block';
      btnToggleDetalhes.textContent = '− Menos detalhes';
      btnToggleDetalhes.setAttribute('aria-expanded', 'true');
    }
  });

  // Cálculo automático quando o usuário usa Quantidade + Valor Unitário nos detalhes
  function recalcularTotalPorUnitario() {
    const qtd = parseValorBR(inputQtd.value);
    const unit = parseValorBR(inputUnit.value);
    if (Number.isFinite(qtd) && qtd > 0 && Number.isFinite(unit) && unit > 0) {
      inputTotal.value = formatarParaInputBR(qtd * unit);
    }
  }

  inputQtd.addEventListener('input', recalcularTotalPorUnitario);
  inputUnit.addEventListener('input', recalcularTotalPorUnitario);

  // Ao digitar diretamente no Valor Total, limpa o unitário se quantidade = 1 ou recalcula se qtd > 1
  inputTotal.addEventListener('input', () => {
    const total = parseValorBR(inputTotal.value);
    const qtd = parseValorBR(inputQtd.value) || 1;
    if (Number.isFinite(total) && total > 0 && qtd > 0 && inputUnit.value.trim() !== '') {
      inputUnit.value = formatarParaInputBR(total / qtd);
    }
  });

  // Salvar anotação
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (estado.salvando) return;

    const descricao = inputDesc.value.trim();
    const valorTotal = parseValorBR(inputTotal.value);
    const qtd = parseValorBR(inputQtd.value);
    const quantidade = Number.isFinite(qtd) && qtd > 0 ? qtd : 1;
    const unitParsed = parseValorBR(inputUnit.value);
    const valorUnitario = Number.isFinite(unitParsed) && unitParsed > 0
      ? unitParsed
      : (Number.isFinite(valorTotal) && valorTotal > 0 ? Number((valorTotal / quantidade).toFixed(2)) : 0);

    if (!descricao) {
      mostrarToast('Escreva o que entrou ou saiu.', 'erro');
      inputDesc.focus();
      return;
    }

    if (!Number.isFinite(valorTotal) || valorTotal <= 0) {
      mostrarToast('Informe um valor válido (ex: 50 ou 35,50).', 'erro');
      inputTotal.focus();
      return;
    }

    // Se o painel de detalhes estiver fechado, usa sempre a data/hora exata de agora
    const detalhesAbertos = painelDetalhes.style.display !== 'none';
    const dataEnviar = (detalhesAbertos && inputData.value)
      ? inputData.value
      : obterDataHoraLocalISO();

    const payload = {
      tipo: inputTipo.value,
      descricao,
      categoria: inputCategoria.value.trim() || 'Geral',
      forma_pagamento: document.getElementById('input-forma-pagamento').value || 'Dinheiro',
      quantidade,
      valor_unitario: valorUnitario,
      valor_total: Number(valorTotal.toFixed(2)),
      data: dataEnviar,
      observacoes: inputObs.value.trim()
    };

    estado.salvando = true;
    btnSalvar.disabled = true;
    btnSalvar.textContent = 'Salvando...';

    try {
      const resposta = await fetch('/api/transacoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.sucesso) {
        throw new Error(resultado.mensagem || 'Não foi possível salvar a anotação.');
      }

      estado.ultimoIdDestacado = resultado.transacao ? resultado.transacao.id : null;

      // Garante que o item salvo apareça na tela mesmo se o filtro atual o ocultaria
      const filtroAjustado = ajustarFiltroParaExibir(resultado.transacao);

      limparFormulario();
      await carregarDados();

      const msgExtra = filtroAjustado ? ' (filtro ajustado para exibir)' : '';
      mostrarToast(`Anotado: ${descricao}${msgExtra}`, 'sucesso');
      inputDesc.focus();
    } catch (erro) {
      console.error(erro);
      mostrarToast(erro.message || 'Erro ao gravar no banco de dados.', 'erro');
    } finally {
      estado.salvando = false;
      btnSalvar.disabled = false;
      btnSalvar.textContent = 'Anotar';
    }
  });
}

function limparFormulario() {
  document.getElementById('input-descricao').value = '';
  document.getElementById('input-valor-total').value = '';
  document.getElementById('input-quantidade').value = '1';
  document.getElementById('input-valor-unitario').value = '';
  document.getElementById('input-categoria').value = '';
  document.getElementById('input-observacoes').value = '';
  definirDataAtualFormulario();
}

/**
 * Se a transação recém-salva ficaria escondida pelo filtro ativo,
 * ajusta o filtro automaticamente para o usuário sempre ver o que acabou de gravar.
 */
function ajustarFiltroParaExibir(transacao) {
  if (!transacao) return false;
  let ajustou = false;

  // 1. Se estava filtrando por tipo oposto
  if (estado.filtros.tipo !== 'todos' && estado.filtros.tipo !== transacao.tipo) {
    estado.filtros.tipo = 'todos';
    document.getElementById('filtro-tipo').value = 'todos';
    ajustou = true;
  }

  // 1b. Se estava filtrando por outra forma de pagamento
  if (estado.filtros.formaPagamento !== 'todos' && estado.filtros.formaPagamento !== transacao.forma_pagamento) {
    estado.filtros.formaPagamento = 'todos';
    document.getElementById('filtro-pagamento').value = 'todos';
    ajustou = true;
  }

  // 2. Se havia uma busca digitada que não bate com o novo item
  if (estado.filtros.busca) {
    const termo = estado.filtros.busca.toLowerCase();
    const textoItem = `${transacao.descricao} ${transacao.categoria} ${transacao.observacoes || ''}`.toLowerCase();
    if (!textoItem.includes(termo)) {
      estado.filtros.busca = '';
      document.getElementById('filtro-busca').value = '';
      ajustou = true;
    }
  }

  // 3. Se a data da anotação cai fora do período filtrado
  const dataDia = String(transacao.data || '').slice(0, 10);
  if (dataDia) {
    const foraInicio = estado.filtros.dataInicio && dataDia < estado.filtros.dataInicio;
    const foraFim = estado.filtros.dataFim && dataDia > estado.filtros.dataFim;
    if (foraInicio || foraFim) {
      const hoje = obterDataHoje();
      if (dataDia.slice(0, 7) === hoje.slice(0, 7)) {
        aplicarFiltroMes(false);
      } else {
        aplicarFiltroTodos(false);
      }
      ajustou = true;
    }
  }

  return ajustou;
}

// ==================== FILTROS ====================
function aplicarFiltroHoje(recarregar = true) {
  const hoje = obterDataHoje();
  estado.filtros.periodo = 'hoje';
  estado.filtros.dataInicio = hoje;
  estado.filtros.dataFim = hoje;
  document.getElementById('filtro-data-inicio').value = hoje;
  document.getElementById('filtro-data-fim').value = hoje;
  document.getElementById('painel-datas-custom').style.display = 'none';
  atualizarPillsPeriodo('hoje');
  if (recarregar) carregarDados();
}

function aplicarFiltroMes(recarregar = true) {
  const agora = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const ano = agora.getFullYear();
  const mes = agora.getMonth() + 1;
  const ultimoDia = new Date(ano, mes, 0).getDate();

  const inicioMes = `${ano}-${pad(mes)}-01`;
  const fimMes = `${ano}-${pad(mes)}-${pad(ultimoDia)}`;

  estado.filtros.periodo = 'mes';
  estado.filtros.dataInicio = inicioMes;
  estado.filtros.dataFim = fimMes;
  document.getElementById('filtro-data-inicio').value = inicioMes;
  document.getElementById('filtro-data-fim').value = fimMes;
  document.getElementById('painel-datas-custom').style.display = 'none';
  atualizarPillsPeriodo('mes');
  if (recarregar) carregarDados();
}

function aplicarFiltroTodos(recarregar = true) {
  estado.filtros.periodo = 'todos';
  estado.filtros.dataInicio = '';
  estado.filtros.dataFim = '';
  document.getElementById('filtro-data-inicio').value = '';
  document.getElementById('filtro-data-fim').value = '';
  document.getElementById('painel-datas-custom').style.display = 'none';
  atualizarPillsPeriodo('todos');
  if (recarregar) carregarDados();
}

function registrarEventosFiltros() {
  const btnHoje = document.getElementById('filtro-btn-hoje');
  const btnMes = document.getElementById('filtro-btn-mes');
  const btnTodos = document.getElementById('filtro-btn-todos');
  const btnCustom = document.getElementById('filtro-btn-custom');
  const painelCustom = document.getElementById('painel-datas-custom');

  const inputDataInicio = document.getElementById('filtro-data-inicio');
  const inputDataFim = document.getElementById('filtro-data-fim');
  const selectTipo = document.getElementById('filtro-tipo');
  const selectPagamento = document.getElementById('filtro-pagamento');
  const inputBusca = document.getElementById('filtro-busca');

  btnHoje.addEventListener('click', () => aplicarFiltroHoje(true));
  btnMes.addEventListener('click', () => aplicarFiltroMes(true));
  btnTodos.addEventListener('click', () => aplicarFiltroTodos(true));

  btnCustom.addEventListener('click', () => {
    const estavaAberto = painelCustom.style.display !== 'none';
    if (!estavaAberto) {
      painelCustom.style.display = 'flex';
      estado.filtros.periodo = 'custom';
      atualizarPillsPeriodo('custom');
      inputDataInicio.focus();
    } else {
      painelCustom.style.display = 'none';
    }
  });

  function aoMudarDatas() {
    estado.filtros.periodo = 'custom';
    estado.filtros.dataInicio = inputDataInicio.value;
    estado.filtros.dataFim = inputDataFim.value;
    atualizarPillsPeriodo('custom');
    carregarDados();
  }

  inputDataInicio.addEventListener('change', aoMudarDatas);
  inputDataFim.addEventListener('change', aoMudarDatas);

  selectTipo.addEventListener('change', () => {
    estado.filtros.tipo = selectTipo.value;
    carregarDados();
  });

  selectPagamento.addEventListener('change', () => {
    estado.filtros.formaPagamento = selectPagamento.value;
    carregarDados();
  });

  let timerBusca = null;
  inputBusca.addEventListener('input', () => {
    clearTimeout(timerBusca);
    timerBusca = setTimeout(() => {
      estado.filtros.busca = inputBusca.value.trim();
      carregarDados();
    }, 150);
  });
}

function atualizarPillsPeriodo(ativo) {
  const mapa = {
    hoje: document.getElementById('filtro-btn-hoje'),
    mes: document.getElementById('filtro-btn-mes'),
    todos: document.getElementById('filtro-btn-todos'),
    custom: document.getElementById('filtro-btn-custom')
  };

  Object.keys(mapa).forEach((k) => {
    mapa[k].classList.toggle('active', k === ativo);
  });

  const badge = document.getElementById('badge-filtro-ativo');
  if (ativo === 'hoje') badge.textContent = 'Hoje';
  else if (ativo === 'mes') badge.textContent = 'Este Mês';
  else if (ativo === 'todos') badge.textContent = 'Todos';
  else {
    const ini = formatarDataSimples(estado.filtros.dataInicio);
    const fim = formatarDataSimples(estado.filtros.dataFim);
    if (ini && fim) badge.textContent = `${ini} a ${fim}`;
    else if (ini) badge.textContent = `A partir de ${ini}`;
    else if (fim) badge.textContent = `Até ${fim}`;
    else badge.textContent = 'Por Data';
  }
}

// ==================== CARREGAMENTO E RENDERIZAÇÃO ====================
async function carregarDados() {
  try {
    const params = new URLSearchParams();
    if (estado.filtros.dataInicio) params.append('dataInicio', estado.filtros.dataInicio);
    if (estado.filtros.dataFim) params.append('dataFim', estado.filtros.dataFim);
    if (estado.filtros.tipo && estado.filtros.tipo !== 'todos') params.append('tipo', estado.filtros.tipo);
    if (estado.filtros.formaPagamento && estado.filtros.formaPagamento !== 'todos') params.append('formaPagamento', estado.filtros.formaPagamento);
    if (estado.filtros.busca) params.append('busca', estado.filtros.busca);

    const resposta = await fetch(`/api/transacoes?${params.toString()}`, { cache: 'no-store' });
    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(dados.mensagem || 'Erro ao carregar anotações.');
    }

    estado.transacoes = dados.transacoes || [];
    estado.resumo = dados.resumo || {
      total_entradas: 0,
      total_saidas: 0,
      saldo: 0,
      qtd_entradas: 0,
      qtd_saidas: 0,
      total_registros: 0
    };

    renderizarDashboard();
    renderizarTabela();
  } catch (erro) {
    console.error('Erro ao carregar dados:', erro);
    mostrarToast('Falha na comunicação com o banco de dados local.', 'erro');
  }
}

function renderizarDashboard() {
  const { total_entradas, total_saidas, saldo, qtd_entradas, qtd_saidas } = estado.resumo;

  document.getElementById('card-total-entradas').textContent = formatadorMoeda.format(total_entradas);
  document.getElementById('card-qtd-entradas').textContent = qtd_entradas;

  document.getElementById('card-total-saidas').textContent = formatadorMoeda.format(total_saidas);
  document.getElementById('card-qtd-saidas').textContent = qtd_saidas;

  const elSaldo = document.getElementById('card-saldo-liquido');
  const elWrapper = document.getElementById('card-saldo-wrapper');
  const elStatus = document.getElementById('card-saldo-status-text');

  elSaldo.textContent = formatadorMoeda.format(saldo);

  if (saldo < 0) {
    elWrapper.classList.remove('saldo-positivo');
    elWrapper.classList.add('saldo-negativo');
    elSaldo.className = 'summary-value text-red';
    elStatus.textContent = 'Saldo negativo';
    elStatus.className = 'summary-sub text-red font-bold';
  } else {
    elWrapper.classList.remove('saldo-negativo');
    elWrapper.classList.add('saldo-positivo');
    elSaldo.className = 'summary-value text-blue';
    elStatus.textContent = saldo === 0 ? 'Caixa zerado' : 'Saldo positivo';
    elStatus.className = 'summary-sub';
  }
}

function renderizarTabela() {
  const tbody = document.getElementById('tabela-corpo');
  const tfoot = document.getElementById('tabela-rodape');
  const emptyState = document.getElementById('empty-state');
  const contadorInfo = document.getElementById('tabela-contador-info');
  const tfootValor = document.getElementById('tfoot-total-valor');

  tbody.innerHTML = '';
  const lista = estado.transacoes;
  const total = lista.length;

  contadorInfo.textContent = `${total} ${total === 1 ? 'anotação' : 'anotações'}`;

  if (total === 0) {
    emptyState.style.display = 'block';
    tfoot.style.display = 'none';
    return;
  }

  emptyState.style.display = 'none';
  tfoot.style.display = '';

  lista.forEach((item) => {
    const tr = document.createElement('tr');
    if (estado.ultimoIdDestacado === item.id) {
      tr.classList.add('row-highlight');
    }

    const isEntrada = item.tipo === 'entrada';
    const dataFormatada = formatarDataHoraCurta(item.data);
    const pagamento = item.forma_pagamento || 'Dinheiro';
    const classePag = pagamento === 'Pix'
      ? 'pag-pix'
      : (pagamento === 'Cartão' ? 'pag-cartao' : 'pag-dinheiro');

    // Monta detalhes sutis apenas quando existirem
    const tags = [];
    if (item.categoria && item.categoria !== 'Geral') {
      tags.push(`<span class="meta-tag">${escaparHTML(item.categoria)}</span>`);
    }
    if (Number(item.quantidade) && Number(item.quantidade) !== 1) {
      tags.push(`<span class="meta-tag">${formatadorNumero.format(item.quantidade)}x ${formatadorMoeda.format(item.valor_unitario)}</span>`);
    }
    if (item.observacoes) {
      tags.push(`<span>${escaparHTML(item.observacoes)}</span>`);
    }

    tr.innerHTML = `
      <td class="cell-date">${dataFormatada}</td>
      <td>
        <div class="note-main-line">
          <span class="badge-tipo ${isEntrada ? 'badge-entrada' : 'badge-saida'}">
            ${isEntrada ? 'Entrada' : 'Saída'}
          </span>
          <span class="note-desc">${escaparHTML(item.descricao)}</span>
          <span class="badge-pagamento ${classePag}">${escaparHTML(pagamento)}</span>
        </div>
        ${tags.length > 0 ? `<div class="note-meta-line">${tags.join('')}</div>` : ''}
      </td>
      <td class="cell-valor ${isEntrada ? 'text-green' : 'text-red'}">
        ${isEntrada ? '+' : '-'} ${formatadorMoeda.format(item.valor_total)}
      </td>
      <td class="no-print" style="text-align: center;">
        <div class="action-buttons">
          <button type="button" class="btn-icon btn-edit" title="Editar" onclick="abrirModalEdicao(${item.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
          </button>
          <button type="button" class="btn-icon btn-delete" title="Excluir" onclick="confirmarExclusao(${item.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  estado.ultimoIdDestacado = null;

  tfootValor.textContent = formatadorMoeda.format(estado.resumo.saldo);
  tfootValor.className = `text-right font-bold ${estado.resumo.saldo < 0 ? 'text-red' : 'text-blue'}`;
}

// ==================== EXCLUSÃO ====================
async function confirmarExclusao(id) {
  const item = estado.transacoes.find((t) => t.id === id);
  const nome = item ? item.descricao : `#${id}`;
  if (!window.confirm(`Deseja excluir a anotação "${nome}"?`)) return;

  try {
    const resposta = await fetch(`/api/transacoes/${id}`, { method: 'DELETE' });
    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(dados.mensagem || 'Erro ao excluir.');
    }

    mostrarToast('Anotação excluída.', 'sucesso');
    await carregarDados();
  } catch (erro) {
    console.error(erro);
    mostrarToast(erro.message, 'erro');
  }
}

// ==================== MODAL DE EDIÇÃO ====================
function registrarEventosModal() {
  const modal = document.getElementById('modal-edicao');
  const btnFechar = document.getElementById('modal-btn-fechar');
  const btnCancelar = document.getElementById('modal-btn-cancelar');
  const formEdicao = document.getElementById('form-edicao');
  const btnSalvarEdicao = document.getElementById('btn-salvar-edicao');

  const btnEntrada = document.getElementById('edit-btn-tipo-entrada');
  const btnSaida = document.getElementById('edit-btn-tipo-saida');
  const inputTipo = document.getElementById('edit-tipo');

  const editQtd = document.getElementById('edit-quantidade');
  const editUnit = document.getElementById('edit-valor-unitario');
  const editTotal = document.getElementById('edit-valor-total');

  function fecharModal() {
    modal.style.display = 'none';
  }

  btnFechar.addEventListener('click', fecharModal);
  btnCancelar.addEventListener('click', fecharModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) fecharModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.style.display === 'flex') {
      fecharModal();
    }
  });

  btnEntrada.addEventListener('click', () => {
    inputTipo.value = 'entrada';
    btnEntrada.classList.add('ativo-entrada');
    btnSaida.classList.remove('ativo-saida');
  });

  btnSaida.addEventListener('click', () => {
    inputTipo.value = 'saida';
    btnSaida.classList.add('ativo-saida');
    btnEntrada.classList.remove('ativo-entrada');
  });

  function recalcularModalPorUnitario() {
    const qtd = parseValorBR(editQtd.value);
    const unit = parseValorBR(editUnit.value);
    if (Number.isFinite(qtd) && qtd > 0 && Number.isFinite(unit) && unit > 0) {
      editTotal.value = formatarParaInputBR(qtd * unit);
    }
  }

  editQtd.addEventListener('input', recalcularModalPorUnitario);
  editUnit.addEventListener('input', recalcularModalPorUnitario);

  editTotal.addEventListener('input', () => {
    const total = parseValorBR(editTotal.value);
    const qtd = parseValorBR(editQtd.value) || 1;
    if (Number.isFinite(total) && total > 0 && qtd > 0) {
      editUnit.value = formatarParaInputBR(total / qtd);
    }
  });

  formEdicao.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-id').value;
    const descricao = document.getElementById('edit-descricao').value.trim();
    const valorTotal = parseValorBR(editTotal.value);
    const qtdParsed = parseValorBR(editQtd.value);
    const quantidade = Number.isFinite(qtdParsed) && qtdParsed > 0 ? qtdParsed : 1;
    const unitParsed = parseValorBR(editUnit.value);
    const valorUnitario = Number.isFinite(unitParsed) && unitParsed > 0
      ? unitParsed
      : Number((valorTotal / quantidade).toFixed(2));

    if (!descricao) {
      mostrarToast('A descrição é obrigatória.', 'erro');
      return;
    }

    if (!Number.isFinite(valorTotal) || valorTotal <= 0) {
      mostrarToast('Informe um valor válido maior que zero.', 'erro');
      editTotal.focus();
      return;
    }

    const payload = {
      tipo: inputTipo.value,
      descricao,
      categoria: document.getElementById('edit-categoria').value.trim() || 'Geral',
      forma_pagamento: document.getElementById('edit-forma-pagamento').value || 'Dinheiro',
      quantidade,
      valor_unitario: valorUnitario,
      valor_total: Number(valorTotal.toFixed(2)),
      data: document.getElementById('edit-data').value,
      observacoes: document.getElementById('edit-observacoes').value.trim()
    };

    btnSalvarEdicao.disabled = true;
    btnSalvarEdicao.textContent = 'Salvando...';

    try {
      const resposta = await fetch(`/api/transacoes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const resultado = await resposta.json();
      if (!resposta.ok || !resultado.sucesso) {
        throw new Error(resultado.mensagem || 'Erro ao atualizar anotação.');
      }

      estado.ultimoIdDestacado = Number(id);
      ajustarFiltroParaExibir(resultado.transacao);
      fecharModal();
      mostrarToast('Anotação atualizada!', 'sucesso');
      await carregarDados();
    } catch (erro) {
      console.error(erro);
      mostrarToast(erro.message, 'erro');
    } finally {
      btnSalvarEdicao.disabled = false;
      btnSalvarEdicao.textContent = 'Salvar Alterações';
    }
  });
}

function abrirModalEdicao(id) {
  const item = estado.transacoes.find((t) => t.id === id);
  if (!item) return;

  const modal = document.getElementById('modal-edicao');
  document.getElementById('edit-id').value = item.id;
  document.getElementById('edit-tipo').value = item.tipo;

  const btnEntrada = document.getElementById('edit-btn-tipo-entrada');
  const btnSaida = document.getElementById('edit-btn-tipo-saida');
  if (item.tipo === 'entrada') {
    btnEntrada.classList.add('ativo-entrada');
    btnSaida.classList.remove('ativo-saida');
  } else {
    btnSaida.classList.add('ativo-saida');
    btnEntrada.classList.remove('ativo-entrada');
  }

  document.getElementById('edit-descricao').value = item.descricao;
  document.getElementById('edit-forma-pagamento').value = item.forma_pagamento || 'Dinheiro';
  document.getElementById('edit-categoria').value = item.categoria || 'Geral';
  document.getElementById('edit-quantidade').value = formatadorNumero.format(item.quantidade || 1);
  document.getElementById('edit-valor-unitario').value = formatarParaInputBR(item.valor_unitario);
  document.getElementById('edit-valor-total').value = formatarParaInputBR(item.valor_total);
  document.getElementById('edit-data').value = String(item.data || '').slice(0, 16);
  document.getElementById('edit-observacoes').value = item.observacoes || '';

  modal.style.display = 'flex';
  document.getElementById('edit-descricao').focus();
}

// ==================== IMPRESSÃO E EXCEL (CSV) ====================
function registrarEventosRelatorios() {
  document.getElementById('btn-imprimir-relatorio').addEventListener('click', () => {
    const agora = new Date();
    document.getElementById('print-data-emissao').textContent = agora.toLocaleString('pt-BR');

    let periodoDesc = 'Todos os registros';
    if (estado.filtros.periodo === 'hoje') {
      periodoDesc = `Hoje (${agora.toLocaleDateString('pt-BR')})`;
    } else if (estado.filtros.periodo === 'mes') {
      const mesNome = agora.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
      periodoDesc = `Mês atual (${mesNome})`;
    } else if (estado.filtros.dataInicio || estado.filtros.dataFim) {
      periodoDesc = `${formatarDataSimples(estado.filtros.dataInicio) || 'Início'} até ${formatarDataSimples(estado.filtros.dataFim) || 'Hoje'}`;
    }

    if (estado.filtros.tipo !== 'todos') {
      periodoDesc += ` • ${estado.filtros.tipo === 'entrada' ? 'Só Entradas' : 'Só Saídas'}`;
    }
    if (estado.filtros.formaPagamento !== 'todos') {
      periodoDesc += ` • ${estado.filtros.formaPagamento}`;
    }

    document.getElementById('print-periodo-texto').textContent = periodoDesc;
    window.print();
  });

  document.getElementById('btn-exportar-csv').addEventListener('click', exportarParaCSV);
}

function exportarParaCSV() {
  const lista = estado.transacoes;
  if (!lista || lista.length === 0) {
    mostrarToast('Não há anotações neste período para exportar.', 'erro');
    return;
  }

  const cabecalhos = ['Data/Hora', 'Tipo', 'Descrição', 'Transferência', 'Categoria', 'Quantidade', 'Valor Unitário (R$)', 'Valor Total (R$)', 'Observações'];

  const linhas = lista.map((item) => {
    const tipoTexto = item.tipo === 'entrada' ? 'Entrada' : 'Saída';
    const unitario = Number(item.valor_unitario).toFixed(2).replace('.', ',');
    const total = Number(item.valor_total).toFixed(2).replace('.', ',');
    const dataFormatada = formatarDataHoraCurta(item.data, true);

    return [
      `"${dataFormatada}"`,
      `"${tipoTexto}"`,
      `"${escaparCSV(item.descricao)}"`,
      `"${escaparCSV(item.forma_pagamento || 'Dinheiro')}"`,
      `"${escaparCSV(item.categoria || 'Geral')}"`,
      String(item.quantidade).replace('.', ','),
      `"${unitario}"`,
      `"${total}"`,
      `"${escaparCSV(item.observacoes || '')}"`
    ].join(';');
  });

  linhas.push('');
  linhas.push(`"";"";"TOTAL ENTRADAS";"";"";"";"";"${Number(estado.resumo.total_entradas).toFixed(2).replace('.', ',')}";""`);
  linhas.push(`"";"";"TOTAL SAÍDAS";"";"";"";"";"${Number(estado.resumo.total_saidas).toFixed(2).replace('.', ',')}";""`);
  linhas.push(`"";"";"SALDO EM CAIXA";"";"";"";"";"${Number(estado.resumo.saldo).toFixed(2).replace('.', ',')}";""`);

  const conteudoCSV = '\uFEFF' + [cabecalhos.join(';'), ...linhas].join('\r\n');
  baixarArquivo(conteudoCSV, `caderno_caixa_${obterDataHoje()}.csv`, 'text/csv;charset=utf-8;');
  mostrarToast('Planilha Excel (CSV) baixada!', 'sucesso');
}

// ==================== BACKUP E RESTAURAÇÃO ====================
function registrarEventosBackup() {
  const btnBackup = document.getElementById('btn-fazer-backup');
  const btnRestaurar = document.getElementById('btn-restaurar-backup');
  const inputArquivo = document.getElementById('input-arquivo-backup');

  btnBackup.addEventListener('click', async () => {
    try {
      const resp = await fetch('/api/backup', { cache: 'no-store' });
      const dados = await resp.json();
      if (!resp.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Erro ao gerar backup');

      const json = JSON.stringify(dados, null, 2);
      baixarArquivo(json, `backup_caderno_caixa_${obterDataHoje()}.json`, 'application/json');
      mostrarToast(`Backup salvo (${dados.total} anotações).`, 'sucesso');
    } catch (erro) {
      mostrarToast(erro.message, 'erro');
    }
  });

  btnRestaurar.addEventListener('click', () => {
    inputArquivo.value = '';
    inputArquivo.click();
  });

  inputArquivo.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        const lista = Array.isArray(parsed) ? parsed : parsed.transacoes;
        if (!Array.isArray(lista)) {
          throw new Error('Arquivo de backup inválido.');
        }

        const confirmou = window.confirm(
          `Deseja restaurar ${lista.length} anotações do backup?\n\nIsso substituirá os registros atuais do banco.`
        );
        if (!confirmou) return;

        const resp = await fetch('/api/restaurar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transacoes: lista })
        });
        const resultado = await resp.json();
        if (!resp.ok || !resultado.sucesso) {
          throw new Error(resultado.mensagem || 'Erro ao restaurar backup.');
        }

        aplicarFiltroTodos(true);
        mostrarToast(resultado.mensagem, 'sucesso');
      } catch (erro) {
        mostrarToast(erro.message || 'Arquivo inválido.', 'erro');
      }
    };
    reader.readAsText(file);
  });
}

// ==================== AUXILIARES ====================
function baixarArquivo(conteudo, nomeArquivo, mimeType) {
  const blob = new Blob([conteudo], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function mostrarToast(mensagem, tipo = 'sucesso') {
  const container = document.getElementById('toast-notificacao');
  const box = document.getElementById('toast-conteudo');
  const msg = document.getElementById('toast-mensagem');

  msg.textContent = mensagem;
  box.style.borderLeftColor = tipo === 'erro' ? '#dc2626' : '#059669';
  container.style.display = 'block';

  clearTimeout(container._timer);
  container._timer = setTimeout(() => {
    container.style.display = 'none';
  }, 3500);
}

function formatarDataSimples(dataStr) {
  if (!dataStr) return '';
  const partes = dataStr.split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : dataStr;
}

function formatarDataHoraCurta(dataIso, comAno = false) {
  if (!dataIso) return '-';
  const match = String(dataIso).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return dataIso;
  const [, ano, mes, dia, hora, min] = match;
  const dataParte = comAno ? `${dia}/${mes}/${ano}` : `${dia}/${mes}/${ano.slice(2)}`;
  return hora && min ? `${dataParte} ${hora}:${min}` : dataParte;
}

function escaparHTML(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function escaparCSV(str) {
  return String(str || '').replace(/"/g, '""');
}
