# Custom Trading Bot Dashboard

Este é um dashboard personalizado para bots de trading, desenvolvido com React, TypeScript e Tailwind CSS.

## 🚀 Funcionalidades Atuais

- ✅ Interface moderna e responsiva
- ✅ Tema claro/escuro
- ✅ Modal para criar novos bots
- ✅ Validação de formulários
- ✅ **Validação de API Keys da Backpack** (nova!)
- ✅ **Seleção de Tokens Autorizados** (nova!)
- ✅ Listagem de bots criados

## 🔧 Tecnologias Utilizadas

- **React 19** - Framework principal
- **TypeScript** - Tipagem estática
- **Tailwind CSS** - Estilização
- **Vite** - Build tool
- **Lucide React** - Ícones
- **Radix UI** - Componentes acessíveis

## 📦 Instalação

1. Instale as dependências:
```bash
npm install
```

2. Execute o projeto em modo de desenvolvimento:
```bash
npm run dev
```

3. Acesse `http://localhost:5173` no seu navegador

## 🏗️ Estrutura do Projeto

```
src/
├── components/
│   ├── ui/           # Componentes base (Button, Card, Input, etc.)
│   ├── ConfigModal.tsx
│   └── ThemeToggle.tsx
├── contexts/
│   └── ThemeContext.tsx
├── pages/
│   └── DashboardPage.tsx
├── lib/
│   └── utils.ts
├── App.tsx
├── main.tsx
└── index.css
```

## 🔑 Validação de API Keys

O dashboard agora inclui validação de credenciais da Backpack Exchange:

1. **Preencha** suas API Key e Secret Key
2. **Clique** em "🔑 Testar API Keys"
3. **Receba** feedback instantâneo sobre a validade das credenciais

## 🪙 Seleção de Tokens Autorizados

Nova funcionalidade para selecionar quais tokens o bot pode operar:

1. **Busque** tokens por nome (ex: BTC, ETH, SOL)
2. **Selecione** os tokens desejados clicando neles
3. **Visualize** tokens selecionados com opção de remover
4. **Validação** obrigatória: pelo menos 1 token deve ser selecionado

### ⚙️ Configuração Necessária

Para a validação funcionar, você precisa ter o backend do projeto original rodando:

```bash
# No diretório do projeto original
npm start
```

Consulte `API_SETUP.md` para instruções detalhadas.

## ⚙️ Configurações de Trading

Seção com configurações essenciais para o funcionamento do bot:

### 💰 Configurações Financeiras
- **Capital por Trade (%)**: Com botões +/- e slider interativo
- **Stop Loss (%)**: Percentual máximo de perda por operação
- **Take Profit (%)**: Percentual mínimo de lucro por operação
- **Máxima de Ordens Ativas**: Limite de ordens simultâneas (1-50)

## ⚙️ Configuração de Validação

Nova seção para configurar indicadores técnicos e sistema de confluência:

### 📊 Sinais de Entrada
- **📈 EMA 9/21**: Cruzamento de médias móveis exponenciais para detectar mudanças de tendência de curto prazo
- **🏔️ Tendência EMA 200**: Confirmação de tendência de longo prazo baseada na posição do preço em relação à EMA 200
- **⚠️ Validação**: Pelo menos 1 sinal deve estar selecionado para criar o bot

### ⚡ Confluência de Sinais
- **Toggle principal**: Habilita/desabilita modo confluência
- **Slider de configuração**: Mínimo de 2-5 indicadores concordando
- **Níveis de segurança**:
  - 2: Balanceado
  - 3: Conservador
  - 4: Muito Seguro
  - 5: Ultra Seguro

## ✅ Validações do Formulário

O botão "Criar Bot" só fica habilitado quando todos os campos obrigatórios estão preenchidos corretamente:

### 📋 Campos Obrigatórios
- **Nome do Bot**: Não pode estar vazio
- **API Key**: Formato válido e testado
- **API Secret**: Formato válido (32 bytes em base64)
- **Capital por Trade**: Entre 1% e 100%
- **Stop Loss**: Maior que 0%
- **Take Profit**: Maior que 0%
- **Máxima de Ordens**: Entre 1 e 50
- **Tokens Autorizados**: Pelo menos 1 token selecionado
- **Sinais de Entrada**: Pelo menos 1 sinal selecionado (EMA 9/21 ou EMA 200)

### 🎯 Validação em Tempo Real
- Erros são exibidos instantaneamente
- Mensagens específicas para cada tipo de erro
- Botão desabilitado até todos os campos estarem válidos

## 🎯 Próximos Passos

- [x] Validação de API Keys (implementado!)
- [x] Seleção de Tokens Autorizados (implementado!)
- [x] Configuração de Validação (implementado!)
- [x] Validações do Formulário (implementado!)
- [ ] Criação de bots no backend
- [ ] Listagem de bots do backend
- [ ] Controle de bots (iniciar/parar)
- [ ] Sistema de autenticação
- [ ] Gráficos e análises
- [ ] Configurações avançadas de bots

## 📝 Nota

Esta é uma versão inicial do dashboard. As funcionalidades de trading serão implementadas gradualmente conforme o desenvolvimento do backend.
