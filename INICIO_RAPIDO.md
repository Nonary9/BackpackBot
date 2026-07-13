# 🚀 Início Rápido - Trading Bot Dashboard

## Instalação em 3 Passos

### 1️⃣ Instalar Dependências

```bash
cd trading-bot-frontend
npm install
```

### 2️⃣ Executar o Projeto

```bash
npm run dev
```

### 3️⃣ Acessar o Dashboard

Abra seu navegador em: **http://localhost:5173**

---

## 🎯 Primeiro Uso

### Criar Seu Primeiro Bot

1. **Clique em "Criar Bot"** no canto superior direito

2. **Preencha as Informações Básicas**

   - Nome do bot (ex: "Bot BTC")
   - API Key da Backpack Exchange
   - API Secret da Backpack Exchange

3. **Teste suas API Keys**

   - Clique em "🔑 Testar API Keys"
   - Aguarde a validação

4. **Selecione os Tokens**

   - Use a busca para encontrar tokens (ex: BTC, ETH)
   - Clique nos tokens desejados para selecioná-los
   - Mínimo: 1 token

5. **Configure as Estratégias**

   - Marque "EMA 9/21" para sinais de curto prazo
   - Marque "EMA 200" para confirmação de tendência
   - (Opcional) Ative o modo confluência para sinais mais seguros

6. **Ajuste as Configurações de Trading**

   - Capital por trade: 20% (recomendado para iniciar)
   - Timeframe: 30m (recomendado)
   - Stop Loss: 10%
   - Take Profit: 15%
   - Max Ordens: 5

7. **Clique em "Criar Bot"**

---

## 🔑 Como Obter API Keys da Backpack

1. Acesse: https://backpack.exchange/portfolio/settings/api-keys
2. Clique em "Create New API Key"
3. Configure as permissões:
   - ✅ Read
   - ✅ Trade
4. Copie a API Key e o Secret
5. **IMPORTANTE**: Guarde o Secret em local seguro (ele só aparece uma vez!)

---

## ⚙️ Configurações Recomendadas para Iniciantes

### Conservador (Baixo Risco)

- Capital: 10-15%
- Stop Loss: 5%
- Take Profit: 8%
- Timeframe: 1h ou 4h
- Confluência: Ativada (3 indicadores)

### Balanceado (Risco Médio)

- Capital: 20-25%
- Stop Loss: 8-10%
- Take Profit: 12-15%
- Timeframe: 30m ou 1h
- Confluência: Ativada (2 indicadores)

### Agressivo (Alto Risco)

- Capital: 30-40%
- Stop Loss: 12-15%
- Take Profit: 20-25%
- Timeframe: 15m ou 30m
- Confluência: Desativada

---

## 🎨 Atalhos de Teclado

- **Tema**: Clique no ícone de sol/lua no canto superior direito
- **Criar Bot**: Botão "Criar Bot"
- **Editar Bot**: Clique em "Editar" no card do bot
- **Excluir Bot**: Clique em "Excluir" no card do bot

---

## 🐛 Problemas Comuns

### ❌ "Erro ao conectar com o servidor"

**Causa**: Backend não está rodando  
**Solução**: Normal! O backend será implementado em breve. Por enquanto, você pode criar e visualizar bots localmente.

### ❌ "API Keys inválidas"

**Causas**:

- API Key ou Secret incorretos
- Falta de permissões na Backpack
- API Keys revogadas

**Solução**:

- Verifique se copiou corretamente
- Confirme as permissões na Backpack
- Gere novas API Keys se necessário

### ❌ Dependências não instaladas

```bash
npm install
```

---

## 📱 Compatibilidade

- ✅ Chrome (recomendado)
- ✅ Firefox
- ✅ Safari
- ✅ Edge
- ✅ Mobile (responsivo)

---

## 🆘 Precisa de Ajuda?

1. Consulte o README.md completo
2. Verifique a documentação da Backpack Exchange
3. Revise os logs do console do navegador (F12)

---

## 🎯 Próximos Passos

Após criar seu primeiro bot:

1. ✅ Configure diferentes timeframes
2. ✅ Teste diferentes percentuais de capital
3. ✅ Experimente o modo confluência
4. ✅ Monitore o desempenho (quando o backend estiver pronto)

---

**⚠️ AVISO IMPORTANTE**

Este é apenas o FRONTEND do projeto. O backend que executa as ordens ainda será implementado.

Por enquanto, você pode:

- ✅ Criar configurações de bots
- ✅ Testar validação de API Keys
- ✅ Explorar a interface
- ❌ Executar ordens reais (backend necessário)

---

**Bom trading! 🚀📈**
