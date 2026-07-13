# 🚀 Instruções de Inicialização - Trading Bot

## 📋 Pré-requisitos

- Node.js instalado (versão 18 ou superior)
- npm ou yarn
- Credenciais da API da Backpack Exchange

## ⚙️ Configuração Inicial

### 1. Instalar Dependências

```bash
npm install
```

### 2. Configurar Variáveis de Ambiente

Crie um arquivo `.env` na raiz do projeto baseado no `.env.example`:

```bash
# Windows
copy .env.example .env

# Linux/Mac
cp .env.example .env
```

Conteúdo do `.env`:

```
# Configuração da API da Backpack
API_URL=https://api.backpack.exchange
PORT=3001

# Nível de log (DEBUG, INFO, WARN, ERROR)
LOG_LEVEL=INFO
LOG_TYPE=info
```

## 🏃 Como Executar

### Opção 1: Iniciar Tudo de Uma Vez (Recomendado)

```bash
npm start
```

Este comando inicia:

- ✅ Backend API (porta 3001)
- ✅ Frontend React (porta 5173)

### Opção 2: Iniciar Separadamente

**Terminal 1 - Backend:**

```bash
npm run api
```

**Terminal 2 - Frontend:**

```bash
npm run dev
```

### Opção 3: Windows - Script Batch

Execute o arquivo `start.bat` clicando duas vezes nele.

## 🌐 Acessar a Aplicação

Após iniciar, acesse:

- **Frontend**: http://localhost:5173
- **API**: http://localhost:3001

## 🔧 Endpoints da API

- `GET /api/test` - Teste de conectividade
- `POST /api/validate-credentials` - Valida credenciais da Backpack
- `GET /api/tokens/available` - Lista tokens disponíveis para trading

## 🎯 Primeiro Uso

1. Abra o frontend em http://localhost:5173
2. Clique em **"Criar Novo Bot"**
3. Preencha as credenciais da API da Backpack
4. Clique em **"Testar API Keys"** para validar
5. Na seção **"Tokens Autorizados"**, os tokens serão carregados automaticamente da Backpack
6. Selecione os tokens que deseja operar
7. Configure os parâmetros de trading
8. Clique em **"Criar Bot"**

## 🔑 Como Obter API Keys da Backpack

1. Acesse https://backpack.exchange/portfolio/settings/api-keys
2. Crie uma nova API Key
3. **Importante**: Habilite as permissões necessárias:
   - ✅ Read (leitura)
   - ✅ Trade (negociação)
4. Copie a API Key e o Secret Key
5. Cole no formulário do bot

## 📝 Observações

- O backend usa os módulos do projeto `backbot` como referência
- Certifique-se de que a pasta `backbot` está no mesmo diretório
- Os tokens são buscados em tempo real da API da Backpack
- Apenas tokens PERP (perpétuos) com order book aberto são exibidos

## 🐛 Troubleshooting

### Backend não inicia

- Verifique se a porta 3001 está livre
- Confirme que o arquivo `.env` existe
- Verifique se a pasta `backbot` está presente

### Tokens não carregam

- Verifique a conexão com a internet
- Confirme que a API da Backpack está acessível
- Veja os logs no console do backend

### API Keys inválidas

- Confirme que as keys foram copiadas corretamente (sem espaços)
- Verifique se as keys são base64 válidos
- Confirme que as permissões estão habilitadas na Backpack

## 📚 Estrutura do Projeto

```
trading-bot-frontend/
├── api-server.js          # Backend API
├── src/                   # Frontend React
│   ├── components/        # Componentes React
│   │   ├── ConfigModal.tsx    # Modal de configuração do bot
│   │   └── ...
│   ├── pages/             # Páginas
│   └── config/            # Configurações
├── backbot/               # Projeto de referência
├── .env                   # Variáveis de ambiente (criar)
├── .env.example           # Exemplo de variáveis
└── package.json           # Dependências e scripts
```

## 🆘 Suporte

Se tiver problemas, verifique:

1. Logs do backend no terminal
2. Console do navegador (F12)
3. Arquivo `.env` configurado corretamente
4. Dependências instaladas (`npm install`)

