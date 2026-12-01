/**
 * Testes Automatizados de Validação e Integridade
 * Valida gravação, leitura, filtros, formato brasileiro de moeda, edição e exclusão
 */

const assert = require('assert');
const db = require('./database');

console.log('--- INICIANDO TESTES DO CADERNO DE CAIXA ---');

try {
  // 1. Teste de parser de moeda brasileira
  console.log('[1/6] Testando conversão de valores (formato brasileiro)...');
  assert.strictEqual(db.parseNumero('50,50'), 50.5);
  assert.strictEqual(db.parseNumero('1.250,75'), 1250.75);
  assert.strictEqual(db.parseNumero('R$ 35,90'), 35.9);
  assert.strictEqual(db.parseNumero('100.25'), 100.25);
  console.log('  -> Conversão de moeda validada');

  // 2. Teste de criação simples (estilo caderno: só descrição + valor_total em formato BR + forma de pagamento)
  console.log('[2/6] Testando anotação rápida (Entrada - Pix)...');
  const entrada = db.criarTransacao({
    tipo: 'entrada',
    descricao: 'Teste: Venda balcão',
    forma_pagamento: 'Pix',
    valor_total: '131,50',
    data: '2026-10-14T00:00'
  });

  assert(entrada.id > 0, 'ID deve ser maior que 0');
  assert.strictEqual(entrada.tipo, 'entrada');
  assert.strictEqual(entrada.categoria, 'Geral');
  assert.strictEqual(entrada.forma_pagamento, 'Pix');
  assert.strictEqual(entrada.quantidade, 1);
  assert.strictEqual(entrada.valor_total, 131.5);
  assert.strictEqual(entrada.valor_unitario, 131.5);
  console.log('  -> Entrada criada com sucesso (ID:', entrada.id, ', Pix)');

  // 3. Teste de criação de Saída com detalhes (quantidade + unitário + Cartão)
  console.log('[3/6] Testando anotação detalhada (Saída - Cartão)...');
  const saida = db.criarTransacao({
    tipo: 'saida',
    descricao: 'Teste: Compra material',
    categoria: 'Fornecedor',
    forma_pagamento: 'Cartão',
    quantidade: 2,
    valor_unitario: '25,00',
    data: '2026-10-14T11:30',
    observacoes: 'Pago no cartão'
  });

  assert(saida.id > 0);
  assert.strictEqual(saida.tipo, 'saida');
  assert.strictEqual(saida.forma_pagamento, 'Cartão');
  assert.strictEqual(saida.valor_total, 50);
  console.log('  -> Saída criada com sucesso (ID:', saida.id, ', Cartão)');

  // 4. Teste de filtro de data incluindo meia-noite (00:00), busca e forma de pagamento
  console.log('[4/6] Testando filtro de data (incluindo 00:00), pagamento e busca...');
  const doDia = db.listarTransacoes({ dataInicio: '2026-10-14', dataFim: '2026-10-14' });
  assert(doDia.some((t) => t.id === entrada.id), 'Registro às 00:00 deve aparecer no filtro do dia');
  assert(doDia.some((t) => t.id === saida.id), 'Registro às 11:30 deve aparecer no filtro do dia');

  const soPix = db.listarTransacoes({ dataInicio: '2026-10-14', dataFim: '2026-10-14', formaPagamento: 'Pix' });
  assert(soPix.some((t) => t.id === entrada.id), 'Filtro Pix deve retornar a entrada');
  assert(!soPix.some((t) => t.id === saida.id), 'Filtro Pix não deve retornar a saída em Cartão');

  const busca = db.listarTransacoes({ busca: 'balcão' });
  assert(busca.some((t) => t.id === entrada.id), 'Busca deve encontrar a entrada');
  console.log('  -> Filtros e busca validados');

  // 5. Teste de cálculo de resumo e saldo
  console.log('[5/6] Testando cálculo de totais e saldo líquido...');
  const resumoDia = db.obterResumo({ dataInicio: '2026-10-14', dataFim: '2026-10-14' });
  assert.strictEqual(
    resumoDia.saldo,
    Number((resumoDia.total_entradas - resumoDia.total_saidas).toFixed(2)),
    'Saldo deve ser exatamente Entradas - Saídas'
  );
  console.log('  -> Resumo validado (Saldo do dia de teste:', resumoDia.saldo, ')');

  // 6. Teste de edição e exclusão
  console.log('[6/6] Testando edição e exclusão...');
  const atualizado = db.atualizarTransacao(entrada.id, {
    quantidade: 3,
    valor_total: '196,50',
    observacoes: 'Atualizado no teste'
  });
  assert.strictEqual(atualizado.quantidade, 3);
  assert.strictEqual(atualizado.valor_total, 196.5);
  assert.strictEqual(atualizado.valor_unitario, 65.5);

  assert(db.excluirTransacao(entrada.id), 'Entrada de teste deve ser excluída');
  assert(db.excluirTransacao(saida.id), 'Saída de teste deve ser excluída');
  console.log('  -> Edição e limpeza concluídas');

  console.log('====================================================');
  console.log('TODOS OS TESTES FORAM EXECUTADOS COM 100% DE SUCESSO!');
  console.log('====================================================');
  db.fecharBanco();
  process.exit(0);
} catch (erro) {
  console.error('[FALHA NO TESTE]:', erro);
  db.fecharBanco();
  process.exit(1);
}
