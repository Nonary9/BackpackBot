import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Importar o backend original
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backendDir = join(__dirname, "..", "backbot");

// Importar módulos do backend original
const Logger = (
  await import("file://" + join(backendDir, "src/Utils/Logger.js"))
).default;
const ConfigManagerSQLite = (
  await import(
    "file://" + join(backendDir, "src/Config/ConfigManagerSQLite.js")
  )
).default;
const Account = (
  await import(
    "file://" + join(backendDir, "src/Backpack/Authenticated/Account.js")
  )
).default;
const Capital = (
  await import(
    "file://" + join(backendDir, "src/Backpack/Authenticated/Capital.js")
  )
).default;
const Markets = (
  await import("file://" + join(backendDir, "src/Backpack/Public/Markets.js"))
).default;

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Log de inicialização
Logger.info(
  `🚀 [NEW-FRONTEND] Iniciando servidor API híbrido na porta ${PORT}`
);

// Inicializar o banco de dados
Logger.info(`🔧 [NEW-FRONTEND] Inicializando banco de dados...`);
await ConfigManagerSQLite.initialize();
Logger.info(`✅ [NEW-FRONTEND] Banco de dados inicializado com sucesso`);

// Rota de teste
app.get("/api/test", (req, res) => {
  res.json({
    success: true,
    message: "API do novo frontend funcionando!",
    timestamp: new Date().toISOString(),
  });
});

// POST /api/validate-credentials - Valida credenciais da Backpack
app.post("/api/validate-credentials", async (req, res) => {
  try {
    const { apiKey, apiSecret } = req.body;

    if (!apiKey || !apiSecret) {
      return res.status(400).json({
        success: false,
        error: "API Key e Secret Key são obrigatórios",
      });
    }

    // Validação básica de formato
    if (typeof apiKey !== "string" || typeof apiSecret !== "string") {
      return res.status(400).json({
        success: false,
        error: "API Key e Secret Key devem ser strings válidas",
      });
    }

    // Teste de conectividade com a API da Backpack
    try {
      Logger.info(`🔑 [VALIDATE] Testando credenciais...`);

      const accountData = await Account.getAccount(null, apiKey, apiSecret);

      if (accountData && accountData.account) {
        Logger.info(
          `✅ [VALIDATE] Credenciais válidas para conta: ${accountData.account}`
        );

        res.json({
          success: true,
          message: "Credenciais válidas!",
          account: accountData.account,
          timestamp: new Date().toISOString(),
        });
      } else {
        Logger.warn(`❌ [VALIDATE] Resposta inválida da API`);
        res.status(400).json({
          success: false,
          error: "Resposta inválida da API da Backpack",
        });
      }
    } catch (apiError) {
      Logger.error(`❌ [VALIDATE] Erro na API da Backpack:`, apiError.message);

      if (apiError.message.includes("Invalid API key")) {
        res.status(400).json({
          success: false,
          error: "API Key inválida",
        });
      } else if (apiError.message.includes("Invalid signature")) {
        res.status(400).json({
          success: false,
          error: "Secret Key inválida",
        });
      } else {
        res.status(400).json({
          success: false,
          error: `Erro na API: ${apiError.message}`,
        });
      }
    }
  } catch (error) {
    Logger.error(`❌ [VALIDATE] Erro interno:`, error.message);
    res.status(500).json({
      success: false,
      error: "Erro interno do servidor",
    });
  }
});

// GET /api/tokens/available - Retorna tokens disponíveis
app.get("/api/tokens/available", async (req, res) => {
  try {
    Logger.info(`🔍 [API] Buscando tokens disponíveis...`);

    const markets = await Markets.getMarkets();

    if (!markets || !Array.isArray(markets)) {
      return res.status(500).json({
        success: false,
        error: "Erro ao buscar mercados",
      });
    }

    // Filtrar apenas mercados PERP com USDC
    const perpMarkets = markets.filter(
      (market) =>
        market.symbol &&
        market.symbol.includes("_USDC_PERP") &&
        market.baseAsset &&
        market.quoteAsset === "USDC"
    );

    // Converter para formato esperado pelo frontend
    const tokens = perpMarkets.map((market) => ({
      symbol: market.symbol,
      name: market.baseAsset,
      displayName: `${market.baseAsset} (${market.symbol})`,
    }));

    Logger.info(`✅ [API] ${tokens.length} tokens encontrados`);

    res.json({
      success: true,
      data: tokens,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao buscar tokens:`, error.message);
    res.status(500).json({
      success: false,
      error: "Erro ao buscar tokens disponíveis",
    });
  }
});

// GET /api/configs - Lista configurações de bots
app.get("/api/configs", async (req, res) => {
  try {
    Logger.info(`📋 [API] Listando configurações de bots...`);

    const configs = await ConfigManagerSQLite.loadConfigs();

    res.json({
      success: true,
      data: configs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao listar configs:`, error.message);
    res.status(500).json({
      success: false,
      error: "Erro ao carregar configurações",
    });
  }
});

// POST /api/configs - Cria nova configuração
app.post("/api/configs", async (req, res) => {
  try {
    const { strategyName, config } = req.body;

    if (!config || !config.botName) {
      return res.status(400).json({
        success: false,
        error: "Nome do bot é obrigatório",
      });
    }

    Logger.info(`➕ [API] Criando novo bot: ${config.botName}`);
    Logger.info(`🔍 [DEBUG] Config recebida: enabled=${config.enabled}`);

    // Criar configuração padrão primeiro e depois mesclar com os dados do usuário
    const defaultConfig = await ConfigManagerSQLite.createDefaultConfig(
      strategyName || "DEFAULT"
    );
    const mergedConfig = {
      ...defaultConfig,
      ...config,
      // Garantir que o enabled seja false por padrão
      enabled: config.enabled !== undefined ? config.enabled : false,
    };

    Logger.info(`🔍 [DEBUG] Config mesclada: enabled=${mergedConfig.enabled}`);

    const botId = await ConfigManagerSQLite.addBotConfig(mergedConfig);

    // Verificar o que foi salvo no banco
    const savedConfig = await ConfigManagerSQLite.getBotConfigById(botId);
    Logger.info(
      `🔍 [DEBUG] Config salva no banco: enabled=${savedConfig?.enabled}`
    );

    res.json({
      success: true,
      message: `Bot ${config.botName} criado com sucesso`,
      botId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao criar bot:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// PUT /api/configs/:botId - Atualiza configuração
app.put("/api/configs/:botId", async (req, res) => {
  try {
    const { botId } = req.params;
    const { strategyName, config } = req.body;
    const botIdNum = parseInt(botId);

    if (isNaN(botIdNum)) {
      return res.status(400).json({
        success: false,
        error: "ID do bot deve ser um número válido",
      });
    }

    Logger.info(`✏️ [API] Atualizando bot ${botIdNum}...`);

    // Verifica se o bot existe
    const existingConfig = await ConfigManagerSQLite.getBotConfigById(botIdNum);
    if (!existingConfig) {
      return res.status(404).json({
        success: false,
        error: `Bot com ID ${botIdNum} não encontrado`,
      });
    }

    // Prepara os dados para atualização
    const updatedConfig = {
      ...existingConfig,
      ...config,
      id: botIdNum,
      strategyName: strategyName || existingConfig.strategyName,
    };

    // Atualiza a configuração
    await ConfigManagerSQLite.updateBotConfigById(botIdNum, updatedConfig);

    res.json({
      success: true,
      message: `Bot ${botIdNum} atualizado com sucesso`,
      botId: botIdNum,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao atualizar bot:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// DELETE /api/configs/:botId - Remove configuração
app.delete("/api/configs/:botId", async (req, res) => {
  try {
    const { botId } = req.params;
    const botIdNum = parseInt(botId);

    if (isNaN(botIdNum)) {
      return res.status(400).json({
        success: false,
        error: "ID do bot deve ser um número válido",
      });
    }

    Logger.info(`🗑️ [API] Removendo bot ${botIdNum}...`);

    // Remove a configuração
    await ConfigManagerSQLite.removeBotConfigById(botIdNum);

    res.json({
      success: true,
      message: `Bot ${botIdNum} removido com sucesso`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao remover bot:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// POST /api/bot/start - Inicia um bot
app.post("/api/bot/start", async (req, res) => {
  try {
    const { botId } = req.body;

    if (!botId) {
      return res.status(400).json({
        success: false,
        error: "ID do bot é obrigatório",
      });
    }

    Logger.info(`🚀 [API] Iniciando bot ${botId}...`);

    // Busca a configuração do bot
    const botConfig = await ConfigManagerSQLite.getBotConfigById(botId);

    if (!botConfig) {
      return res.status(404).json({
        success: false,
        error: `Bot ${botId} não encontrado`,
      });
    }

    // Busca e exibe o balance da conta
    Logger.info(
      `🔍 [DEBUG] Iniciando verificação de balance para bot ${botId}...`
    );
    try {
      if (botConfig.apiKey && botConfig.apiSecret) {
        Logger.info(
          `💰 [BALANCE] Buscando balance da conta para bot ${botId}...`
        );

        // Busca dados da conta
        const [account, collateral] = await Promise.all([
          Account.getAccount(null, botConfig.apiKey, botConfig.apiSecret),
          Capital.getCollateral(null, botConfig.apiKey, botConfig.apiSecret),
        ]);

        if (account && collateral) {
          const totalBalance = parseFloat(collateral.netEquityAvailable || 0);
          const availableBalance = parseFloat(collateral.availableBalance || 0);
          const usedBalance = parseFloat(collateral.usedBalance || 0);

          Logger.info(
            `💰 [BALANCE] Bot ${botId} (${botConfig.botName}) - Balance da Conta:`
          );
          Logger.info(`   💵 Balance Total: $${totalBalance.toFixed(2)}`);
          Logger.info(
            `   ✅ Balance Disponível: $${availableBalance.toFixed(2)}`
          );
          Logger.info(`   🔒 Balance em Uso: $${usedBalance.toFixed(2)}`);
        } else {
          Logger.warn(
            `⚠️ [BALANCE] Bot ${botId}: Não foi possível obter dados do balance`
          );
        }
      } else {
        Logger.warn(
          `⚠️ [BALANCE] Bot ${botId}: Credenciais não configuradas, pulando verificação de balance`
        );
      }
    } catch (balanceError) {
      Logger.error(
        `❌ [BALANCE] Erro ao buscar balance do bot ${botId}:`,
        balanceError.message
      );
    }

    // Atualiza o status do bot
    await ConfigManagerSQLite.updateBotConfigById(botId, {
      ...botConfig,
      status: "running",
      enabled: true,
    });

    res.json({
      success: true,
      message: `Bot ${botId} iniciado com sucesso`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao iniciar bot:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// POST /api/bot/stop - Para um bot
app.post("/api/bot/stop", async (req, res) => {
  try {
    const { botId } = req.body;

    if (!botId) {
      return res.status(400).json({
        success: false,
        error: "ID do bot é obrigatório",
      });
    }

    Logger.info(`🛑 [API] Parando bot ${botId}...`);

    // Busca a configuração do bot
    const botConfig = await ConfigManagerSQLite.getBotConfigById(botId);

    if (!botConfig) {
      return res.status(404).json({
        success: false,
        error: `Bot ${botId} não encontrado`,
      });
    }

    // Atualiza o status do bot
    await ConfigManagerSQLite.updateBotConfigById(botId, {
      ...botConfig,
      status: "stopped",
      enabled: false,
    });

    res.json({
      success: true,
      message: `Bot ${botId} parado com sucesso`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao parar bot:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Inicializar o servidor
app.listen(PORT, () => {
  Logger.info(
    `✅ [NEW-FRONTEND] Servidor API híbrido rodando na porta ${PORT}`
  );
  Logger.info(`🌐 [NEW-FRONTEND] API disponível em http://localhost:${PORT}`);
  Logger.info(`🔗 [NEW-FRONTEND] Frontend conectado ao banco real`);
});
