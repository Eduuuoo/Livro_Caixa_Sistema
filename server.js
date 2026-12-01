const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Evita qualquer cache nas rotas da API para garantir leitura sempre atualizada
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Servir frontend estático da pasta public
app.use(express.static(path.join(__dirname, 'public')));

// ==================== ROTAS DA API REST ====================

/**
 * GET /api/transacoes
 * Lista transações e o resumo financeiro atualizado com base nos filtros
 */
app.get('/api/transacoes', (req, res) => {
  try {
    const filtros = {
      dataInicio: req.query.dataInicio || null,
      dataFim: req.query.dataFim || null,
      tipo: req.query.tipo || null,
      formaPagamento: req.query.formaPagamento || null,
      busca: req.query.busca || null
    };

    const transacoes = db.listarTransacoes(filtros);
    const resumo = db.obterResumo(filtros);

    res.json({
      sucesso: true,
      resumo,
      transacoes
    });
  } catch (erro) {
    console.error('Erro ao listar transações:', erro);
    res.status(500).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * GET /api/resumo
 * Retorna os totais consolidados para os cards de dashboard
 */
app.get('/api/resumo', (req, res) => {
  try {
    const filtros = {
      dataInicio: req.query.dataInicio || null,
      dataFim: req.query.dataFim || null,
      tipo: req.query.tipo || null,
      formaPagamento: req.query.formaPagamento || null,
      busca: req.query.busca || null
    };

    const resumo = db.obterResumo(filtros);
    res.json({ sucesso: true, resumo });
  } catch (erro) {
    console.error('Erro ao obter resumo:', erro);
    res.status(500).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * POST /api/transacoes
 * Cria um novo lançamento de Entrada ou Saída
 */
app.post('/api/transacoes', (req, res) => {
  try {
    const novaTransacao = db.criarTransacao(req.body);
    const resumoGeral = db.obterResumo({});

    res.status(201).json({
      sucesso: true,
      mensagem: 'Anotação salva com sucesso!',
      transacao: novaTransacao,
      resumoAtualizado: resumoGeral
    });
  } catch (erro) {
    console.error('Erro ao criar transação:', erro);
    res.status(400).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * PUT /api/transacoes/:id
 * Atualiza um lançamento existente
 */
app.put('/api/transacoes/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
    }

    const transacaoAtualizada = db.atualizarTransacao(id, req.body);
    const resumoGeral = db.obterResumo({});

    res.json({
      sucesso: true,
      mensagem: 'Anotação atualizada com sucesso!',
      transacao: transacaoAtualizada,
      resumoAtualizado: resumoGeral
    });
  } catch (erro) {
    console.error(`Erro ao atualizar transação #${req.params.id}:`, erro);
    res.status(400).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * DELETE /api/transacoes/:id
 * Remove um lançamento e recalcula imediatamente
 */
app.delete('/api/transacoes/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
    }

    const excluido = db.excluirTransacao(id);
    if (!excluido) {
      return res.status(404).json({ sucesso: false, mensagem: 'Anotação não encontrada.' });
    }

    const resumoGeral = db.obterResumo({});

    res.json({
      sucesso: true,
      mensagem: 'Anotação excluída com sucesso!',
      idExcluido: id,
      resumoAtualizado: resumoGeral
    });
  } catch (erro) {
    console.error(`Erro ao excluir transação #${req.params.id}:`, erro);
    res.status(500).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * GET /api/backup
 * Exporta todas as anotações em JSON para cópia de segurança
 */
app.get('/api/backup', (req, res) => {
  try {
    const transacoes = db.exportarBackup();
    res.json({
      sucesso: true,
      versao: 1,
      exportadoEm: new Date().toISOString(),
      total: transacoes.length,
      transacoes
    });
  } catch (erro) {
    console.error('Erro ao gerar backup:', erro);
    res.status(500).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * POST /api/restaurar
 * Restaura um arquivo de backup JSON no banco local
 */
app.post('/api/restaurar', (req, res) => {
  try {
    const lista = Array.isArray(req.body) ? req.body : req.body.transacoes;
    if (!Array.isArray(lista)) {
      return res.status(400).json({ sucesso: false, mensagem: 'Arquivo de backup inválido.' });
    }

    const totalRestaurado = db.importarBackup(lista);
    res.json({
      sucesso: true,
      mensagem: `Backup restaurado com ${totalRestaurado} anotações.`,
      totalRestaurado
    });
  } catch (erro) {
    console.error('Erro ao restaurar backup:', erro);
    res.status(400).json({ sucesso: false, mensagem: erro.message });
  }
});

/**
 * GET /api/status
 * Rota para verificar saúde do servidor offline
 */
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    banco: 'caixa_loja.db',
    dataHoraServidor: new Date().toISOString()
  });
});

// Fallback SPA: Qualquer rota não reconhecida abre o index.html
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Inicialização do servidor
const server = app.listen(PORT, () => {
  console.log('================================================================');
  console.log('  CADERNO DE CAIXA - CONTROLE DE ENTRADAS E SAIDAS');
  console.log(`  Acesse no navegador: http://localhost:${PORT}`);
  console.log(`  Banco de Dados SQLite: caixa_loja.db`);
  console.log('  Modo Offline Operacional (100% Local)');
  console.log('================================================================');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('----------------------------------------------------------------');
    console.log(`  O sistema ja esta aberto em http://localhost:${PORT}`);
    console.log('  Voce pode usar a aba do navegador que ja foi aberta.');
    console.log('----------------------------------------------------------------');
    process.exit(0);
  }
  console.error('Erro no servidor:', err);
  process.exit(1);
});

// Encerramento limpo do banco de dados
function encerrar() {
  db.fecharBanco();
  server.close(() => process.exit(0));
}

process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
