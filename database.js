const Database = require('better-sqlite3');
const path = require('path');

// Caminho absoluto para o banco SQLite na raiz do projeto
const DB_PATH = path.join(__dirname, 'caixa_loja.db');
const db = new Database(DB_PATH, { timeout: 5000 });

// Configuração de máxima confiabilidade local:
// Tenta gravar direto em caixa_loja.db (DELETE); se houver outra conexão aberta, mantém WAL com checkpoint seguro
try {
  db.pragma('journal_mode = DELETE');
} catch (_) {
  // Se outro processo já estiver com o banco aberto, aguarda/mantém o modo atual sem falhar
}
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');

// Criação da tabela principal caso não exista
db.exec(`
  CREATE TABLE IF NOT EXISTS transacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL CHECK(tipo IN ('entrada', 'saida')),
    descricao TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'Geral',
    forma_pagamento TEXT NOT NULL DEFAULT 'Dinheiro',
    quantidade REAL NOT NULL DEFAULT 1,
    valor_unitario REAL NOT NULL,
    valor_total REAL NOT NULL,
    data TEXT NOT NULL,
    observacoes TEXT,
    criado_em TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_transacoes_data ON transacoes(data);
  CREATE INDEX IF NOT EXISTS idx_transacoes_tipo ON transacoes(tipo);
  CREATE INDEX IF NOT EXISTS idx_transacoes_categoria ON transacoes(categoria);
`);

// Migração segura para bancos já existentes sem a coluna forma_pagamento
const colunasExistentes = db.prepare('PRAGMA table_info(transacoes)').all().map((c) => c.name);
if (!colunasExistentes.includes('forma_pagamento')) {
  db.exec("ALTER TABLE transacoes ADD COLUMN forma_pagamento TEXT NOT NULL DEFAULT 'Dinheiro'");
}
db.exec('CREATE INDEX IF NOT EXISTS idx_transacoes_pagamento ON transacoes(forma_pagamento)');

/**
 * Normaliza a forma de pagamento (Pix, Dinheiro ou Cartão)
 */
function normalizarFormaPagamento(valor) {
  const texto = String(valor || '').trim().toLowerCase();
  if (texto === 'pix') return 'Pix';
  if (texto === 'cartao' || texto === 'cartão') return 'Cartão';
  if (texto === 'dinheiro') return 'Dinheiro';
  return 'Dinheiro';
}

/**
 * Converte números enviados em formato brasileiro (ex: "1.250,50", "R$ 35,90", "50,5")
 * ou formato padrão (ex: "1250.50", 50) para Number seguro.
 */
function parseNumero(valor) {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : NaN;
  }
  if (valor === null || valor === undefined) return NaN;

  let texto = String(valor).trim();
  if (!texto) return NaN;

  // Remove símbolo de moeda e espaços
  texto = texto.replace(/R\$/gi, '').replace(/\s+/g, '');

  const temVirgula = texto.includes(',');
  const temPonto = texto.includes('.');

  if (temVirgula && temPonto) {
    // Ex: 1.250,50 -> vírgula é decimal se vier depois do último ponto
    if (texto.lastIndexOf(',') > texto.lastIndexOf('.')) {
      texto = texto.replace(/\./g, '').replace(',', '.');
    } else {
      texto = texto.replace(/,/g, '');
    }
  } else if (temVirgula) {
    texto = texto.replace(',', '.');
  }

  const num = Number(texto);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Obtém data/hora local atual no formato YYYY-MM-DDTHH:MM
 */
function obterDataHoraLocalAtual() {
  const agora = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}T${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
}

/**
 * Normaliza data para formato ISO local YYYY-MM-DDTHH:MM
 */
function normalizarData(valorData) {
  if (!valorData) return obterDataHoraLocalAtual();
  const texto = String(valorData).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return `${texto}T00:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(texto)) {
    return texto.slice(0, 16);
  }
  return obterDataHoraLocalAtual();
}

/**
 * Constrói filtros de busca dinâmicos em SQL
 */
function construirClausulaWhere(filtros = {}) {
  const condicoes = [];
  const parametros = [];

  if (filtros.dataInicio) {
    // Usa T00:00 (16 chars) para garantir que registros salvos exatamente às 00:00 sejam incluídos
    const inicio = filtros.dataInicio.includes('T')
      ? filtros.dataInicio.slice(0, 16)
      : `${filtros.dataInicio}T00:00`;
    condicoes.push('data >= ?');
    parametros.push(inicio);
  }

  if (filtros.dataFim) {
    const fim = filtros.dataFim.includes('T')
      ? filtros.dataFim.slice(0, 16)
      : `${filtros.dataFim}T23:59:59`;
    condicoes.push('data <= ?');
    parametros.push(fim);
  }

  if (filtros.tipo && (filtros.tipo === 'entrada' || filtros.tipo === 'saida')) {
    condicoes.push('tipo = ?');
    parametros.push(filtros.tipo);
  }

  if (filtros.formaPagamento && filtros.formaPagamento !== 'todos') {
    condicoes.push('forma_pagamento = ?');
    parametros.push(normalizarFormaPagamento(filtros.formaPagamento));
  }

  if (filtros.busca && filtros.busca.trim() !== '') {
    const termo = `%${filtros.busca.trim()}%`;
    condicoes.push('(descricao LIKE ? OR categoria LIKE ? OR forma_pagamento LIKE ? OR observacoes LIKE ?)');
    parametros.push(termo, termo, termo, termo);
  }

  const whereSql = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : '';
  return { whereSql, parametros };
}

/**
 * Lista as transações com suporte a filtros e ordenação
 */
function listarTransacoes(filtros = {}) {
  const { whereSql, parametros } = construirClausulaWhere(filtros);
  const sql = `
    SELECT id, tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes, criado_em
    FROM transacoes
    ${whereSql}
    ORDER BY data DESC, id DESC
  `;
  return db.prepare(sql).all(...parametros);
}

/**
 * Retorna os totais consolidados para o Dashboard em tempo real
 */
function obterResumo(filtros = {}) {
  const { whereSql, parametros } = construirClausulaWhere(filtros);
  const sql = `
    SELECT
      COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor_total ELSE 0 END), 0) AS total_entradas,
      COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor_total ELSE 0 END), 0) AS total_saidas,
      COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN 1 ELSE 0 END), 0) AS qtd_entradas,
      COALESCE(SUM(CASE WHEN tipo = 'saida' THEN 1 ELSE 0 END), 0) AS qtd_saidas,
      COUNT(*) AS total_registros
    FROM transacoes
    ${whereSql}
  `;

  const resumo = db.prepare(sql).get(...parametros);
  const totalEntradas = Number(resumo.total_entradas.toFixed(2));
  const totalSaidas = Number(resumo.total_saidas.toFixed(2));
  const saldo = Number((totalEntradas - totalSaidas).toFixed(2));

  return {
    total_entradas: totalEntradas,
    total_saidas: totalSaidas,
    saldo,
    qtd_entradas: resumo.qtd_entradas,
    qtd_saidas: resumo.qtd_saidas,
    total_registros: resumo.total_registros
  };
}

/**
 * Busca uma transação específica por ID
 */
function obterPorId(id) {
  return db.prepare('SELECT * FROM transacoes WHERE id = ?').get(id);
}

/**
 * Resolve quantidade, valor_unitario e valor_total de forma consistente
 */
function resolverValores(dados, fallback = null) {
  const qtdParsed = dados.quantidade !== undefined ? parseNumero(dados.quantidade) : (fallback ? fallback.quantidade : 1);
  const quantidade = Number.isFinite(qtdParsed) && qtdParsed > 0 ? Number(qtdParsed.toFixed(4)) : 1;

  const totalInformado = dados.valor_total !== undefined && dados.valor_total !== '' && dados.valor_total !== null
    ? parseNumero(dados.valor_total)
    : NaN;
  const unitInformado = dados.valor_unitario !== undefined && dados.valor_unitario !== '' && dados.valor_unitario !== null
    ? parseNumero(dados.valor_unitario)
    : NaN;

  let valor_total;
  let valor_unitario;

  if (Number.isFinite(totalInformado) && totalInformado > 0) {
    valor_total = Number(totalInformado.toFixed(2));
    if (Number.isFinite(unitInformado) && unitInformado > 0 && Math.abs(unitInformado * quantidade - valor_total) < 0.02) {
      valor_unitario = Number(unitInformado.toFixed(2));
    } else {
      valor_unitario = Number((valor_total / quantidade).toFixed(2));
    }
  } else if (Number.isFinite(unitInformado) && unitInformado > 0) {
    valor_unitario = Number(unitInformado.toFixed(2));
    valor_total = Number((quantidade * valor_unitario).toFixed(2));
  } else if (fallback) {
    valor_unitario = fallback.valor_unitario;
    valor_total = fallback.valor_total;
  } else {
    throw new Error('Informe um valor válido maior que zero.');
  }

  if (!Number.isFinite(valor_total) || valor_total <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }

  return { quantidade, valor_unitario, valor_total };
}

/**
 * Insere uma nova movimentação no caixa
 */
function criarTransacao(dados) {
  const tipo = dados.tipo === 'saida' ? 'saida' : 'entrada';
  const descricao = String(dados.descricao || '').trim();
  const categoria = String(dados.categoria || '').trim() || 'Geral';
  const forma_pagamento = normalizarFormaPagamento(dados.forma_pagamento);

  if (!descricao) {
    throw new Error('Escreva uma descrição para a anotação.');
  }

  const { quantidade, valor_unitario, valor_total } = resolverValores(dados);
  const data = normalizarData(dados.data);
  const observacoes = dados.observacoes ? String(dados.observacoes).trim() : null;

  const stmt = db.prepare(`
    INSERT INTO transacoes (tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes);
  return obterPorId(info.lastInsertRowid);
}

/**
 * Atualiza um lançamento existente
 */
function atualizarTransacao(id, dados) {
  const transacaoAtual = obterPorId(id);
  if (!transacaoAtual) {
    throw new Error(`Anotação #${id} não encontrada.`);
  }

  const tipo = dados.tipo === 'saida' ? 'saida' : (dados.tipo === 'entrada' ? 'entrada' : transacaoAtual.tipo);
  const descricao = dados.descricao !== undefined ? String(dados.descricao).trim() : transacaoAtual.descricao;
  if (!descricao) {
    throw new Error('Escreva uma descrição para a anotação.');
  }

  const categoria = dados.categoria !== undefined
    ? (String(dados.categoria).trim() || 'Geral')
    : transacaoAtual.categoria;

  const forma_pagamento = dados.forma_pagamento !== undefined
    ? normalizarFormaPagamento(dados.forma_pagamento)
    : (transacaoAtual.forma_pagamento || 'Dinheiro');

  const { quantidade, valor_unitario, valor_total } = resolverValores(dados, transacaoAtual);
  const data = dados.data ? normalizarData(dados.data) : transacaoAtual.data;
  const observacoes = dados.observacoes !== undefined
    ? (String(dados.observacoes).trim() || null)
    : transacaoAtual.observacoes;

  const stmt = db.prepare(`
    UPDATE transacoes
    SET tipo = ?, descricao = ?, categoria = ?, forma_pagamento = ?, quantidade = ?, valor_unitario = ?, valor_total = ?, data = ?, observacoes = ?
    WHERE id = ?
  `);

  stmt.run(tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes, id);
  return obterPorId(id);
}

/**
 * Remove um lançamento do caixa
 */
function excluirTransacao(id) {
  const stmt = db.prepare('DELETE FROM transacoes WHERE id = ?');
  const info = stmt.run(id);
  return info.changes > 0;
}

/**
 * Exporta todas as transações para backup JSON
 */
function exportarBackup() {
  return db.prepare(`
    SELECT tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes, criado_em
    FROM transacoes
    ORDER BY data ASC, id ASC
  `).all();
}

/**
 * Restaura um backup JSON substituindo as anotações de forma atômica
 */
function importarBackup(lista) {
  if (!Array.isArray(lista)) {
    throw new Error('Formato de backup inválido.');
  }

  const restaurar = db.transaction((registros) => {
    db.prepare('DELETE FROM transacoes').run();

    const insert = db.prepare(`
      INSERT INTO transacoes (tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let totalInseridos = 0;
    for (const item of registros) {
      if (!item || typeof item !== 'object') continue;
      const descricao = String(item.descricao || '').trim();
      if (!descricao) continue;

      const tipo = item.tipo === 'saida' ? 'saida' : 'entrada';
      const categoria = String(item.categoria || '').trim() || 'Geral';
      const forma_pagamento = normalizarFormaPagamento(item.forma_pagamento);
      const { quantidade, valor_unitario, valor_total } = resolverValores({
        quantidade: item.quantidade ?? 1,
        valor_unitario: item.valor_unitario,
        valor_total: item.valor_total ?? item.valor
      });
      const data = normalizarData(item.data);
      const observacoes = item.observacoes ? String(item.observacoes).trim() : null;

      insert.run(tipo, descricao, categoria, forma_pagamento, quantidade, valor_unitario, valor_total, data, observacoes);
      totalInseridos++;
    }
    return totalInseridos;
  });

  return restaurar(lista);
}

function fecharBanco() {
  if (db.open) {
    db.close();
  }
}

module.exports = {
  db,
  DB_PATH,
  parseNumero,
  listarTransacoes,
  obterResumo,
  obterPorId,
  criarTransacao,
  atualizarTransacao,
  excluirTransacao,
  exportarBackup,
  importarBackup,
  fecharBanco
};
