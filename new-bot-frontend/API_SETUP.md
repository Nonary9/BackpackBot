# 🔧 Configuração da API

## 📋 Pré-requisitos

Para que a validação de API Keys funcione, você precisa ter o backend do projeto original rodando.

## 🚀 Como Configurar

### 1. Iniciar o Backend Original

```bash
# No diretório do projeto original (backbot)
npm start
# ou
node app.js
```

O backend deve estar rodando na porta **3001** por padrão.

### 2. Configurar URL da API (Opcional)

Se o backend estiver rodando em uma porta diferente, você pode criar um arquivo `.env.local` na raiz do projeto:

```bash
# .env.local
VITE_API_BASE_URL=http://localhost:SUA_PORTA
```

### 3. Testar a Validação

1. Abra o dashboard: http://localhost:5173
2. Clique em "Criar Bot"
3. Preencha API Key e Secret Key da Backpack
4. Clique em "🔑 Testar API Keys"

## 🔍 Como Funciona

### Validação de Credenciais

O botão "Testar API Keys" faz uma requisição para:
```
POST http://localhost:3001/api/validate-credentials
```

Com os dados:
```json
{
  "apiKey": "sua_api_key",
  "apiSecret": "seu_api_secret"
}
```

### Respostas Possíveis

#### ✅ Sucesso
```json
{
  "success": true,
  "message": "Credenciais válidas",
  "apiKeyStatus": "válida",
  "account": {
    "exchangeName": "Backpack Account",
    "leverageLimit": 10,
    "futuresMakerFee": 0.0002,
    "futuresTakerFee": 0.0004,
    "netEquityAvailable": 1000.50,
    "totalEquity": 1200.75
  }
}
```

#### ❌ Erro
```json
{
  "success": false,
  "error": "Credenciais inválidas",
  "apiKeyStatus": "inválida"
}
```

## 🐛 Solução de Problemas

### Backend não está rodando
- **Erro**: `❌ Erro ao testar API Keys: Network Error`
- **Solução**: Certifique-se de que o backend está rodando na porta 3001

### Credenciais inválidas
- **Erro**: `❌ API Keys inválidas: Credenciais inválidas`
- **Solução**: Verifique se as API Keys estão corretas na Backpack Exchange

### CORS Error
- **Erro**: `CORS policy` ou `Access-Control-Allow-Origin`
- **Solução**: O backend deve permitir requisições do frontend

## 📝 Próximos Passos

Após a validação funcionar, podemos implementar:

1. ✅ Validação de API Keys (implementado)
2. 🔄 Criação de bots no backend
3. 🔄 Listagem de bots
4. 🔄 Controle de bots (iniciar/parar)
5. 🔄 Monitoramento em tempo real

## 🔗 Links Úteis

- [Backpack Exchange - API Keys](https://backpack.exchange/portfolio/settings/api-keys)
- [Documentação da API da Backpack](https://docs.backpack.exchange/)
