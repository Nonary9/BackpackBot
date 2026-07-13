# 📁 Estrutura do Projeto - Trading Bot Frontend

## Visão Geral

```
trading-bot-frontend/
├── 📂 public/                    # Arquivos estáticos
│   └── bot-icon.svg             # Ícone do bot
│
├── 📂 src/                       # Código fonte
│   ├── 📂 components/           # Componentes React
│   │   ├── 📂 ui/              # Componentes UI base
│   │   │   ├── button.tsx      # Botão customizável
│   │   │   ├── card.tsx        # Cards e containers
│   │   │   ├── input.tsx       # Input de texto
│   │   │   ├── label.tsx       # Labels de formulário
│   │   │   └── password-input.tsx # Input de senha com toggle
│   │   │
│   │   ├── ConfigModal.tsx     # Modal de configuração (970 linhas)
│   │   └── ThemeToggle.tsx     # Toggle de tema claro/escuro
│   │
│   ├── 📂 contexts/             # React Contexts
│   │   └── ThemeContext.tsx    # Gerenciamento de tema global
│   │
│   ├── 📂 pages/                # Páginas da aplicação
│   │   └── DashboardPage.tsx   # Página principal (517 linhas)
│   │
│   ├── 📂 config/               # Configurações
│   │   └── api.ts              # Config da API e endpoints
│   │
│   ├── 📂 lib/                  # Utilitários
│   │   └── utils.ts            # Funções helper (cn, etc)
│   │
│   ├── App.tsx                  # Componente raiz
│   ├── main.tsx                 # Entry point
│   ├── index.css                # Estilos globais + Tailwind
│   └── vite-env.d.ts           # TypeScript definitions
│
├── 📄 package.json              # Dependências e scripts
├── 📄 tsconfig.json             # Config TypeScript (raiz)
├── 📄 tsconfig.app.json         # Config TypeScript (app)
├── 📄 tsconfig.node.json        # Config TypeScript (node)
├── 📄 vite.config.ts            # Config Vite
├── 📄 tailwind.config.js        # Config Tailwind CSS
├── 📄 postcss.config.js         # Config PostCSS
├── 📄 eslint.config.js          # Config ESLint
├── 📄 index.html                # HTML principal
├── 📄 .gitignore                # Arquivos ignorados pelo Git
│
├── 📖 README.md                 # Documentação completa
├── 📖 INICIO_RAPIDO.md          # Guia de início rápido
├── 📖 ESTRUTURA.md              # Este arquivo
└── 🚀 start.bat                 # Script de inicialização (Windows)
```

## 🎨 Componentes Detalhados

### 📁 src/components/ui/

#### button.tsx

- Componente de botão baseado em Radix UI
- Variantes: default, destructive, outline, secondary, ghost, link
- Tamanhos: sm, default, lg, icon
- Suporta `asChild` para composição

#### card.tsx

- Exporta: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter
- Usado para containers e cards de bots

#### input.tsx

- Input de texto base
- Estilização consistente com design system

#### label.tsx

- Label baseado em Radix UI
- Acessibilidade integrada

#### password-input.tsx

- Input de senha com toggle de visibilidade
- Ícones Eye/EyeOff do Lucide React

### 📁 src/components/

#### ConfigModal.tsx (970 linhas)

**Seções principais:**

1. **Informações Básicas** (linhas 378-472)

   - Nome do bot
   - API Key com validação
   - API Secret com validação
   - Botão de teste de API Keys

2. **Tokens Autorizados** (linhas 474-623)

   - Busca de tokens
   - Lista com variação 24h
   - Seleção múltipla
   - Tags de tokens selecionados

3. **Configurações de Validação** (linhas 625-801)

   - Sinais EMA 9/21
   - Sinais EMA 200
   - Modo confluência com slider

4. **Configurações de Trading** (linhas 803-949)

   - Capital por trade (slider + input)
   - Timeframe (select)
   - Stop Loss (%)
   - Take Profit (%)
   - Max ordens ativas

5. **Botões de Ação** (linhas 951-966)
   - Cancelar
   - Criar/Salvar

#### ThemeToggle.tsx

- Toggle entre tema claro e escuro
- Ícones Sun/Moon
- Props customizáveis (size, variant, className)

### 📁 src/pages/

#### DashboardPage.tsx (517 linhas)

**Funcionalidades:**

1. **Header** (linhas 240-250)

   - Título e descrição
   - Toggle de tema

2. **Mensagens de Status** (linhas 252-306)

   - Erros
   - Avisos informativos

3. **Botão Criar Bot** (linhas 308-319)

4. **Lista de Bots** (linhas 321-505)

   - Loading state
   - Empty state
   - Grid responsivo de cards
   - Informações do bot
   - Tokens ativos
   - Botões de ação (Editar/Excluir)

5. **Modal de Configuração** (linhas 507-513)

### 📁 src/contexts/

#### ThemeContext.tsx

- Gerencia tema global (light/dark/system)
- Persiste no localStorage
- Provider e hook customizado

### 📁 src/config/

#### api.ts

**Exports:**

- `API_CONFIG`: Configuração de URLs e endpoints
- `apiRequest`: Função helper para requisições

**Endpoints:**

- `/api/validate-credentials`: Validar API Keys
- `/api/tokens/available`: Listar tokens

## 🎨 Estilos

### index.css

**Estrutura:**

1. **Tailwind Directives** (linhas 1-3)

   ```css
   @tailwind base;
   @tailwind components;
   @tailwind utilities;
   ```

2. **Slider Styles** (linhas 5-67)

   - `.slider-thumb`: Slider de confluência (amarelo)
   - `.capital-slider`: Slider de capital (azul)
   - Estilos para webkit e moz

3. **Theme Variables** (linhas 69-114)
   - Root (light theme)
   - Dark theme
   - Cores CSS customizadas

## 🔧 Configurações

### package.json

**Scripts:**

- `dev`: Desenvolvimento (Vite)
- `build`: Build de produção
- `preview`: Preview da build
- `lint`: Verificação de código

**Dependências principais:**

- React 19
- TypeScript 5.8
- Vite 4.5
- Tailwind CSS 3.4
- Axios 1.11
- Radix UI components

### tsconfig.json

- Configuração modular
- Referências para app.json e node.json

### vite.config.ts

- Plugin React
- Alias `@` para `./src`

### tailwind.config.js

- Dark mode: class
- Theme extensions
- Custom colors
- Animations

## 📊 Estatísticas

### Tamanho dos Arquivos

- **ConfigModal.tsx**: 970 linhas (maior arquivo)
- **DashboardPage.tsx**: 517 linhas
- **Total estimado**: ~2000+ linhas de código

### Componentes

- **UI Base**: 5 componentes
- **Features**: 2 componentes principais
- **Pages**: 1 página
- **Contexts**: 1 context

### TypeScript

- **100%** tipado
- Interfaces bem definidas
- Props types para todos componentes

## 🚀 Fluxo de Dados

```
User Action
    ↓
DashboardPage (State Management)
    ↓
ConfigModal (Form & Validation)
    ↓
API Config (Axios)
    ↓
Backend (A implementar)
```

## 🎯 Pontos de Entrada

1. **main.tsx** → Renderiza App
2. **App.tsx** → Router + ThemeProvider
3. **DashboardPage.tsx** → Página principal
4. **ConfigModal.tsx** → Criação/edição de bots

## 🔐 Validações

### Formulário (ConfigModal)

- Nome do bot: obrigatório
- API Key: obrigatória + base64
- API Secret: obrigatório + base64 + 32 bytes
- Capital: 1-100%
- Stop Loss: > 0%
- Take Profit: > 0%
- Max Ordens: 1-50
- Tokens: mínimo 1
- Sinais: mínimo 1 selecionado

## 📱 Responsividade

### Breakpoints

- `sm`: 640px
- `md`: 768px
- `lg`: 1024px
- `xl`: 1280px
- `2xl`: 1400px

### Grid de Bots

- Mobile: 1 coluna
- SM: 2 colunas
- LG: 3 colunas
- XL: 4 colunas
- 2XL: 5 colunas

## 🎨 Design System

### Cores

- **Primary**: Azul (#3B82F6)
- **Secondary**: Cinza
- **Destructive**: Vermelho
- **Success**: Verde
- **Warning**: Amarelo

### Typography

- Font: System fonts
- Scales: text-sm, text-base, text-lg, text-xl, etc.

### Spacing

- Padding: 8px, 12px, 16px, etc.
- Gap: 4px, 8px, 16px, etc.

## 🔄 Estados da Aplicação

### Global

- Theme (light/dark)

### DashboardPage

- bots: BotConfig[]
- loading: boolean
- error: string | null
- creating: boolean
- loadingBots: Record<string, boolean>
- editingBot: BotConfig | null

### ConfigModal

- config: BotConfig
- errors: Record<string, string>
- testingApiKeys: boolean
- apiKeysTestResult: object | null
- availableTokens: Token[]
- loadingTokens: boolean
- tokenSearchTerm: string

## 🎯 Performance

### Otimizações

- ✅ Code splitting por rota
- ✅ Lazy loading de componentes
- ✅ Memoização onde necessário
- ✅ Debounce em buscas (implícito no onChange)

### Build

- Vite para builds ultrarrápidas
- Tree shaking automático
- Minificação de CSS e JS

---

**📝 Nota**: Esta estrutura foi projetada para ser escalável e manutenível, seguindo as melhores práticas de React e TypeScript.
