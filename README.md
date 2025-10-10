# 🤖 Trading Bot Dashboard - Backpack Exchange

Dashboard moderno e completo para gerenciar bots de trading automatizado na Backpack Exchange. Interface desenvolvida com React, TypeScript e Tailwind CSS.

## ✨ Funcionalidades

### 🎨 Interface

- ✅ Design moderno e responsivo
- ✅ Tema claro/escuro com toggle
- ✅ Componentes UI reutilizáveis baseados em Radix UI
- ✅ Animações e transições suaves
- ✅ Layout adaptativo para diferentes tamanhos de tela

### 🤖 Gerenciamento de Bots

- ✅ Criar novos bots com configurações personalizadas
- ✅ Editar bots existentes
- ✅ Excluir bots
- ✅ Ativar/desativar bots
- ✅ Visualização em cards com informações resumidas

### 🔑 Validação de Credenciais

- ✅ Teste de API Keys da Backpack Exchange
- ✅ Validação de formato base64
- ✅ Feedback visual instantâneo
- ✅ Link direto para configurações da Backpack

### 🪙 Seleção de Tokens

- ✅ Lista completa de tokens disponíveis
- ✅ Busca em tempo real
- ✅ Visualização de variação de preço 24h
- ✅ Seleção múltipla com visualização de tags
- ✅ Validação de mínimo de tokens

### 📊 Configurações de Trading

- ✅ Capital por trade (1-100%)
- ✅ Timeframe configurável (1m até 1d)
- ✅ Stop Loss e Take Profit personalizáveis
- ✅ Limite de ordens ativas simultâneas
- ✅ Seleção de tokens autorizados

### 🎯 Estratégias de Entrada

- ✅ **EMA 9/21**: Cruzamento de médias móveis exponenciais
- ✅ **EMA 200**: Confirmação de tendência de longo prazo
- ✅ **Modo Confluência**: Combina múltiplos indicadores
- ✅ Configuração de mínimo de confluências (2-5)

### 🔄 Integração Backend (Preparado)

- ✅ Estrutura pronta para integração com API
- ✅ Gerenciamento de estado com React Hooks
- ✅ Tratamento de erros e loading states
- ✅ Axios configurado para requisições HTTP

## 🚀 Tecnologias Utilizadas

- **React 19** - Framework JavaScript
- **TypeScript** - Tipagem estática
- **Vite** - Build tool ultrarrápida
- **Tailwind CSS** - Framework CSS utilitário
- **Radix UI** - Componentes acessíveis e não estilizados
- **Lucide React** - Ícones modernos
- **Axios** - Cliente HTTP
- **React Router DOM** - Roteamento

## 📦 Instalação

### 1. Clone o repositório ou navegue até a pasta

```bash
cd trading-bot-frontend
```

### 2. Instale as dependências

```bash
npm install
```

### 3. Configure as variáveis de ambiente (opcional)

Crie um arquivo `.env` na raiz do projeto:

```env
VITE_API_BASE_URL=http://localhost:3001
```

### 4. Execute o projeto em modo de desenvolvimento

```bash
npm run dev
```

O projeto será aberto automaticamente em `http://localhost:5173`

## 📝 Scripts Disponíveis

```bash
npm run dev      # Inicia servidor de desenvolvimento
npm run build    # Cria build de produção
npm run preview  # Preview da build de produção
npm run lint     # Executa o linter
```

## 🏗️ Estrutura do Projeto

```
trading-bot-frontend/
├── src/
│   ├── components/
│   │   ├── ui/                    # Componentes UI base
│   │   │   ├── button.tsx
│   │   │   ├── card.tsx
│   │   │   ├── input.tsx
│   │   │   ├── label.tsx
│   │   │   └── password-input.tsx
│   │   ├── ConfigModal.tsx        # Modal de configuração de bot
│   │   └── ThemeToggle.tsx        # Toggle de tema
│   ├── contexts/
│   │   └── ThemeContext.tsx       # Context para gerenciar tema
│   ├── pages/
│   │   └── DashboardPage.tsx      # Página principal do dashboard
│   ├── config/
│   │   └── api.ts                 # Configuração da API
│   ├── lib/
│   │   └── utils.ts               # Funções utilitárias
│   ├── App.tsx                    # Componente principal
│   ├── main.tsx                   # Entry point
│   ├── index.css                  # Estilos globais
│   └── vite-env.d.ts             # Definições TypeScript
├── public/                        # Arquivos estáticos
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

## 🎨 Componentes Principais

### ConfigModal

Modal completo para criar e editar bots com:

- Validação de formulário em tempo real
- Teste de API Keys
- Seleção de tokens com busca
- Configurações de trading
- Configurações de estratégias
- Sistema de confluência de sinais

### DashboardPage

Página principal que gerencia:

- Listagem de bots em grid responsivo
- Loading states
- Mensagens de erro
- CRUD completo de bots
- Toggle de ativação de bots

### ThemeToggle

Componente simples para alternar entre tema claro e escuro.

## 🔧 Configuração de Bot

### Informações Básicas

- **Nome do Bot**: Identificação do bot
- **API Key**: Chave da API da Backpack
- **API Secret**: Senha da API da Backpack

### Tokens Autorizados

- Busca e seleção de tokens
- Mínimo de 1 token obrigatório
- Visualização de variação 24h

### Estratégias de Entrada

1. **EMA 9/21**: Cruzamento de médias móveis
2. **EMA 200**: Confirmação de tendência

### Modo Confluência

- **Desativado**: Usa prioridade de indicadores
- **Ativado**: Exige concordância entre indicadores
  - 2 indicadores: Balanceado
  - 3 indicadores: Conservador
  - 4 indicadores: Muito Seguro
  - 5 indicadores: Ultra Seguro

### Configurações de Trading

- **Capital por Trade**: 1-100%
- **Timeframe**: 1m, 5m, 15m, 30m, 1h, 4h, 1d
- **Stop Loss**: Percentual de perda máxima
- **Take Profit**: Percentual de lucro mínimo
- **Max Ordens**: 1-50 ordens simultâneas

## 🔐 Validação de API Keys

O sistema valida:

1. ✅ Formato base64 válido
2. ✅ API Secret com 32 bytes decodificado
3. ✅ Conexão com a Backpack Exchange
4. ✅ Permissões adequadas

## 🎯 Próximos Passos

### Backend (A Implementar)

- [ ] API para gerenciar bots
- [ ] Integração com Backpack Exchange
- [ ] Sistema de execução de ordens
- [ ] Monitoramento em tempo real
- [ ] Histórico de operações
- [ ] Análise de performance
- [ ] Logs e debugging

### Frontend (Melhorias Futuras)

- [ ] Dashboard de estatísticas
- [ ] Gráficos de performance
- [ ] Notificações em tempo real
- [ ] Histórico de trades
- [ ] Análise de lucros/perdas
- [ ] Sistema de alertas
- [ ] Múltiplos perfis de usuário

## 🐛 Troubleshooting

### Erro de conexão com backend

```
Erro: Backend não está rodando
```

**Solução**: O backend ainda não foi implementado. Este é apenas o frontend.

### Dependências não instaladas

```bash
npm install
```

### Porta em uso

Se a porta 5173 estiver em uso, o Vite automaticamente usará a próxima porta disponível.

## 📄 Licença

Este projeto está em desenvolvimento para uso pessoal.

## 🤝 Contribuindo

Este é um projeto em desenvolvimento. Sugestões e melhorias são bem-vindas!

## 📧 Contato

Para dúvidas ou sugestões sobre o projeto, abra uma issue no repositório.

---

**Nota**: Este é apenas o frontend do projeto. O backend será implementado nas próximas etapas para fornecer funcionalidades completas de trading automatizado.

## 🔒 Aviso Legal

**IMPORTANTE**: Este software é fornecido para fins educacionais e de desenvolvimento. Trading automatizado envolve riscos financeiros significativos. Use por sua conta e risco. Sempre teste em modo paper trading antes de usar com dinheiro real.

- ⚠️ Nunca compartilhe suas API Keys
- ⚠️ Comece com valores pequenos
- ⚠️ Monitore constantemente seus bots
- ⚠️ Entenda os riscos do trading automatizado
- ⚠️ Não invista mais do que pode perder
