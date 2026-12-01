# Sistema de Controle de Caixa e Fluxo Financeiro Local

Sistema de alta performance para controle de caixa e fluxo financeiro diário e mensal de lojas físicas e balcões comerciais. Desenvolvido para operação **100% offline**, com armazenamento em **SQLite** local e interface reativa moderna.

---

## 🚀 Como Executar com 1 Clique

### No Windows:
Basta dar um duplo clique no arquivo:
```cmd
iniciar_sistema.bat
```
*(O script verifica as dependências, inicia o servidor e abre automaticamente o navegador em `http://localhost:3000`)*.

### No Linux ou macOS:
Abra o terminal no diretório do projeto e execute:
```bash
chmod +x iniciar_sistema.sh
./iniciar_sistema.sh
```

---

## 🛠️ Stack Tecnológica
- **Backend:** Node.js + Express.
- **Banco de Dados:** SQLite nativo via `better-sqlite3` com WAL mode (arquivo `caixa_loja.db` na raiz).
- **Frontend:** Single-Page Application (SPA) em Vanilla JavaScript ES6+, HTML5 semântico e CSS moderno estilo Tailwind (100% embutido, sem dependência de internet ou CDNs externos).
- **Relatórios:** Mecanismo de impressão formatada em A4 (`@media print`) e exportação para Excel/CSV formatado no padrão brasileiro (delimitador `;` e UTF-8 BOM).

---

## 📋 Funcionalidades Implementadas

### A. Dashboard em Tempo Real (Reativo)
- **Total de Entradas (Verde):** Soma dinâmica de todas as vendas e receitas do período filtrado.
- **Total de Saídas (Vermelho):** Soma dinâmica de todas as despesas e saídas do período filtrado.
- **Saldo Líquido / Caixa Atual:** `Entradas - Saídas` calculado instantaneamente, com indicação visual de caixa positivo (azul) ou atenção/negativo (vermelho).

### B. Formulário Rápido de Lançamento (Caixa de Balcão)
- **Seletor de Tipo:** Botões grandes para alternar entre `+ Entrada (Venda)` e `- Saída (Despesa)`.
- **Campos:** Descrição, Categoria, Quantidade, Valor Unitário, Valor Total e Observações.
- **Cálculo Dinâmico:** Enquanto a quantidade ou o valor unitário são digitados, o valor total é calculado em tempo real na tela antes de salvar. Também é possível digitar o valor total diretamente (com recálculo automático do valor unitário).
- **Data/Hora:** Preenchida automaticamente com a data e horário atuais, permitindo edição para lançamentos retroativos.
- **Atalhos e Foco:** Tecla `Enter` envia o formulário e retorna o foco imediatamente para a descrição para permitir lançamentos rápidos e consecutivos no balcão.

### C. Filtros e Relatórios Financeiros
- **Hoje (Diário):** Mostra apenas os lançamentos e o saldo do dia atual.
- **Este Mês (Mensal):** Mostra o consolidado do mês vigente.
- **Personalizado:** Permite escolher data inicial e final livremente.
- **Filtro de Tipo:** Todos, Apenas Entradas ou Apenas Saídas.
- **Busca em Tempo Real:** Campo de busca reativo por descrição ou categoria.
- **Imprimir / Salvar Relatório PDF:** Gera folha de fechamento de caixa limpa em A4 com cabeçalho da loja, período, totais e linhas de assinatura do operador e gerente.
- **Exportar CSV/Excel:** Baixa planilha no padrão brasileiro (`.csv` com separador `;`), compatível com o Microsoft Excel.

### D. Gerenciamento e Exclusão
- Tabela com formatação de valores no padrão brasileiro (`R$ 1.234,56`).
- Botão de **Edição** (com modal de ajuste rápido).
- Botão de **Exclusão** com recálculo instantâneo de todo o caixa e dashboard.

---

## 📁 Estrutura de Pastas
```text
/controle-caixa-loja
 ├── package.json          # Dependências e scripts do Node.js
 ├── server.js             # Servidor Express com API REST e fallback SPA
 ├── database.js           # Conexão better-sqlite3 e consultas SQL
 ├── caixa_loja.db         # Banco de dados local SQLite (criado automaticamente)
 ├── iniciar_sistema.bat   # Inicializador automático para Windows
 ├── iniciar_sistema.sh    # Inicializador automático para Linux/macOS
 ├── README.md             # Documentação completa
 └── public/
      ├── index.html       # Interface visual do sistema
      ├── style.css        # Estilos modernos + regras para impressão A4
      └── app.js           # Lógica reativa, cálculos e integrações da API
```

