# 🚀 Instruções para Executar o Projeto

## 📋 Pré-requisitos
- Node.js (versão 16 ou superior)
- npm ou yarn

## 🏃‍♂️ Como Executar

### Opção 1: Usando o script automatizado (Windows)
```bash
# No diretório new-bot-frontend
start-dev.bat
```

### Opção 2: Comandos manuais
```bash
# 1. Navegue para o diretório do projeto
cd new-bot-frontend

# 2. Instale as dependências
npm install

# 3. Execute o projeto
npm run dev
```

## 🌐 Acesso
Após executar os comandos, o projeto estará disponível em:
- **URL Local**: http://localhost:5173
- O navegador deve abrir automaticamente

## ✅ Funcionalidades Implementadas

### 🎨 Interface
- ✅ Design moderno e responsivo
- ✅ Tema claro/escuro (toggle no canto superior direito)
- ✅ Layout adaptável para diferentes tamanhos de tela

### 🤖 Gestão de Bots
- ✅ Botão "Criar Bot" na página principal
- ✅ Modal de configuração com validação
- ✅ Listagem dos bots criados
- ✅ Campos de configuração básicos:
  - Nome do bot
  - API Key e Secret (Backpack)
  - Capital por trade (%)
  - Timeframe
  - Stop Loss (%)
  - Take Profit (%)

### 🔧 Validações
- ✅ Validação de campos obrigatórios
- ✅ Validação de valores numéricos
- ✅ Mensagens de erro claras

## 🎯 O que Funciona Atualmente
1. **Criação de Bots**: Você pode criar bots e ver suas configurações
2. **Interface Responsiva**: Funciona em desktop, tablet e mobile
3. **Tema**: Alternância entre modo claro e escuro
4. **Validação**: Formulários com validação completa

## 🚧 Próximas Implementações
- [ ] Comunicação com backend
- [ ] Funcionalidades de trading reais
- [ ] Status dos bots em tempo real
- [ ] Gráficos e análises
- [ ] Configurações avançadas

## 🐛 Solução de Problemas

### Erro de dependências
```bash
# Limpe o cache e reinstale
rm -rf node_modules package-lock.json
npm install
```

### Porta já em uso
```bash
# O Vite tentará automaticamente a próxima porta disponível
# Ou você pode especificar uma porta:
npm run dev -- --port 3000
```

## 📱 Teste em Dispositivos Móveis
Para testar em dispositivos móveis na mesma rede:
1. Execute o projeto
2. Acesse o IP da sua máquina na porta 5173
3. Exemplo: http://192.168.1.100:5173

## 🎉 Pronto!
Seu dashboard personalizado está funcionando! Você pode começar a criar bots e testar a interface.
