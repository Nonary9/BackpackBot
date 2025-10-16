import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import fs from "fs";

// Configurar dotenv
dotenv.config();

// Configurar paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backbotDir = join(__dirname, "backbot");

// Importar módulos do backbot
const Logger = (
  await import(`file://${join(backbotDir, "src/Utils/Logger.js")}`)
).default;
const Markets = (
  await import(`file://${join(backbotDir, "src/Backpack/Public/Markets.js")}`)
).default;
const Account = (
  await import(
    `file://${join(backbotDir, "src/Backpack/Authenticated/Account.js")}`
  )
).default;
const ConfigManagerSQLite = (
  await import(
    `file://${join(backbotDir, "src/Config/ConfigManagerSQLite.js")}`
  )
).default;
const DatabaseService = (
  await import(`file://${join(backbotDir, "src/Services/DatabaseService.js")}`)
).default;

// =====================================================
// SISTEMA DE EXECUÇÃO DE BOTS
// =====================================================

class BotRunner {
  constructor(botConfig, markets) {
    this.botId = botConfig.id;
    this.config = botConfig;
    this.markets = markets;
    this.isRunning = false;
    this.intervals = new Map(); // Map<symbol, timeoutId>
  }

  async start() {
    if (this.isRunning) {
      Logger.warn(`⚠️ [BOT-${this.botId}] Bot já está rodando`);
      return;
    }

    this.isRunning = true;
    Logger.info(
      `🚀 [BOT-${this.botId}] Iniciando bot "${this.config.botName}" - Timeframe: ${this.config.timeframe}`
    );
    Logger.info(
      `🪙 [BOT-${this.botId}] Tokens: ${this.config.authorizedTokens.join(
        ", "
      )}`
    );

    // Para cada token autorizado, inicia monitoramento
    for (const symbol of this.config.authorizedTokens) {
      await this.startTokenMonitoring(symbol);
    }
  }

  async startTokenMonitoring(symbol) {
    Logger.info(
      `👀 [BOT-${this.botId}] Monitorando ${symbol} (${this.config.timeframe})`
    );

    // Processar imediatamente o primeiro candle
    await this.checkAndProcessCandle(symbol);

    // Depois agenda os próximos
    this.scheduleNextCandle(symbol);
  }

  async scheduleNextCandle(symbol) {
    if (!this.isRunning) return;

    try {
      // Calcula quando o próximo candle vai fechar
      const timeToNextCandle = this.getTimeToNextCandle(this.config.timeframe);

      Logger.info(
        `⏰ [BOT-${this.botId}] ${symbol}: Próximo candle em ${Math.round(
          timeToNextCandle / 1000
        )}s`
      );

      // Agenda verificação para quando o candle fechar
      const timeoutId = setTimeout(async () => {
        await this.checkAndProcessCandle(symbol);
        // Agenda o próximo recursivamente
        this.scheduleNextCandle(symbol);
      }, timeToNextCandle);

      this.intervals.set(symbol, timeoutId);
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] Erro ao agendar candle ${symbol}:`,
        error.message
      );
    }
  }

  async checkAndProcessCandle(symbol) {
    try {
      Logger.info(`🔍 [BOT-${this.botId}] ${symbol}: Processando candle...`);

      // Busca candles da Backpack
      const klines = await this.markets.getKLines(
        symbol,
        this.config.timeframe,
        250 // Pega 250 para calcular EMA 200
      );

      if (!klines || klines.length < 200) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Histórico insuficiente (${
            klines?.length || 0
          }/200)`
        );
        return;
      }

      // Calcula indicadores
      const indicators = this.calculateIndicators(klines);

      // Detecta sinais
      const signal = this.detectSignal(symbol, indicators, klines);

      if (signal) {
        Logger.info(
          `🎯 [BOT-${this.botId}] ${symbol}: ${signal.type} - ${signal.reason}`
        );
        // TODO: Aqui futuramente vai abrir a ordem
      } else {
        Logger.info(
          `⏸️ [BOT-${this.botId}] ${symbol}: Sem sinais (aguardando...)`
        );
      }
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] Erro ao processar ${symbol}:`,
        error.message
      );
    }
  }

  getTimeToNextCandle(timeframe) {
    const now = Date.now();
    const intervals = {
      "1m": 60 * 1000,
      "5m": 5 * 60 * 1000,
      "15m": 15 * 60 * 1000,
      "30m": 30 * 60 * 1000,
      "1h": 60 * 60 * 1000,
      "4h": 4 * 60 * 60 * 1000,
      "1d": 24 * 60 * 60 * 1000,
    };

    const intervalMs = intervals[timeframe] || 60 * 1000;

    // Calcula quando o próximo candle fecha
    const nextCandleTime = Math.ceil(now / intervalMs) * intervalMs;
    const timeToNext = nextCandleTime - now;

    // Adiciona buffer de 2 segundos para garantir que o candle já fechou
    return timeToNext + 2000;
  }

  calculateIndicators(klines) {
    // Extrai closes dos candles
    const closes = klines.map((k) => parseFloat(k.close));

    // Calcula EMAs
    const ema9 = this.calculateEMA(closes, 9);
    const ema21 = this.calculateEMA(closes, 21);
    const ema200 = this.calculateEMA(closes, 200);

    const lastPrice = closes[closes.length - 1];

    return {
      ema9: ema9[ema9.length - 1],
      ema21: ema21[ema21.length - 1],
      ema200: ema200[ema200.length - 1],
      lastPrice,
      prevEma9: ema9[ema9.length - 2],
      prevEma21: ema21[ema21.length - 2],
    };
  }

  calculateEMA(data, period) {
    const k = 2 / (period + 1);
    const emaData = [data[0]]; // Primeiro valor = primeira close

    for (let i = 1; i < data.length; i++) {
      const ema = data[i] * k + emaData[i - 1] * (1 - k);
      emaData.push(ema);
    }

    return emaData;
  }

  detectSignal(symbol, indicators, klines) {
    const { ema9, ema21, ema200, lastPrice, prevEma9, prevEma21 } = indicators;

    // Verifica configurações de sinais habilitados
    const hasEma9_21Enabled = this.config.enableEma9_21Signals;
    const hasEma200Enabled = this.config.enableEma200TrendSignals;

    // Log detalhado dos indicadores
    Logger.info(
      `📈 [BOT-${this.botId}] ${symbol}: Price=$${lastPrice.toFixed(
        2
      )} | EMA9=$${ema9.toFixed(2)} | EMA21=$${ema21.toFixed(
        2
      )} | EMA200=$${ema200.toFixed(2)}`
    );

    // Log das configurações ativas
    Logger.info(
      `⚙️ [BOT-${this.botId}] ${symbol}: EMA9/21: ${
        hasEma9_21Enabled ? "✅" : "❌"
      } | EMA200 Filter: ${hasEma200Enabled ? "✅" : "❌"}`
    );

    // Verifica relação com EMA 200
    const priceAboveEma200 = lastPrice > ema200;
    Logger.info(
      `🎯 [BOT-${this.botId}] ${symbol}: Preço vs EMA200 → ${
        priceAboveEma200 ? "🟢 ACIMA (bias LONG)" : "🔴 ABAIXO (bias SHORT)"
      } (${(((lastPrice - ema200) / ema200) * 100).toFixed(2)}%)`
    );

    // SINAL DE COMPRA: EMA 9/21
    if (hasEma9_21Enabled && prevEma9 <= prevEma21 && ema9 > ema21) {
      Logger.info(
        `🔔 [BOT-${this.botId}] ${symbol}: ⚡ CRUZAMENTO! EMA9 cruzou EMA21 para CIMA`
      );

      if (hasEma200Enabled) {
        if (lastPrice > ema200) {
          Logger.info(
            `✅ [BOT-${this.botId}] ${symbol}: EMA200 ✅ APROVADA! Preço ACIMA → LONG LIBERADO`
          );
          return {
            type: "🟢 LONG",
            reason: "EMA9×EMA21 ↑ + Preço > EMA200 (tendência alta)",
          };
        } else {
          Logger.warn(
            `❌ [BOT-${
              this.botId
            }] ${symbol}: EMA200 ❌ BLOQUEOU! Preço ABAIXO ($${lastPrice.toFixed(
              2
            )} < $${ema200.toFixed(2)}) → LONG REJEITADO`
          );
          return null;
        }
      } else {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: EMA200 desabilitada → LONG LIBERADO (sem filtro)`
        );
        return {
          type: "🟢 LONG",
          reason: "EMA9×EMA21 ↑ (sem EMA200)",
        };
      }
    }

    // SINAL DE VENDA: EMA 9/21
    if (hasEma9_21Enabled && prevEma9 >= prevEma21 && ema9 < ema21) {
      Logger.info(
        `🔔 [BOT-${this.botId}] ${symbol}: ⚡ CRUZAMENTO! EMA9 cruzou EMA21 para BAIXO`
      );

      if (hasEma200Enabled) {
        if (lastPrice < ema200) {
          Logger.info(
            `✅ [BOT-${this.botId}] ${symbol}: EMA200 ✅ APROVADA! Preço ABAIXO → SHORT LIBERADO`
          );
          return {
            type: "🔴 SHORT",
            reason: "EMA9×EMA21 ↓ + Preço < EMA200 (tendência baixa)",
          };
        } else {
          Logger.warn(
            `❌ [BOT-${
              this.botId
            }] ${symbol}: EMA200 ❌ BLOQUEOU! Preço ACIMA ($${lastPrice.toFixed(
              2
            )} > $${ema200.toFixed(2)}) → SHORT REJEITADO`
          );
          return null;
        }
      } else {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: EMA200 desabilitada → SHORT LIBERADO (sem filtro)`
        );
        return {
          type: "🔴 SHORT",
          reason: "EMA9×EMA21 ↓ (sem EMA200)",
        };
      }
    }

    Logger.debug(`⏸️ [BOT-${this.botId}] ${symbol}: Aguardando cruzamento...`);
    return null;
  }

  async stop() {
    if (!this.isRunning) {
      Logger.warn(`⚠️ [BOT-${this.botId}] Bot já está parado`);
      return;
    }

    Logger.info(`🛑 [BOT-${this.botId}] Parando bot "${this.config.botName}"`);

    // Para todos os timeouts
    for (const [symbol, timeoutId] of this.intervals.entries()) {
      clearTimeout(timeoutId);
      Logger.debug(`⏸️ [BOT-${this.botId}] Monitoramento de ${symbol} parado`);
    }

    this.intervals.clear();
    this.isRunning = false;

    Logger.info(`✅ [BOT-${this.botId}] Bot parado com sucesso`);
  }
}

// Gerenciador global de bots ativos
class BotManager {
  constructor() {
    this.activeBots = new Map(); // Map<botId, BotRunner>
  }

  async startBot(botConfig, markets) {
    const botId = botConfig.id;

    if (this.activeBots.has(botId)) {
      Logger.warn(`⚠️ [BOT_MANAGER] Bot ${botId} já está rodando`);
      return;
    }

    const runner = new BotRunner(botConfig, markets);
    await runner.start();
    this.activeBots.set(botId, runner);

    Logger.info(`✅ [BOT_MANAGER] Bot ${botId} adicionado aos bots ativos`);
  }

  async stopBot(botId) {
    const runner = this.activeBots.get(botId);

    if (!runner) {
      Logger.warn(`⚠️ [BOT_MANAGER] Bot ${botId} não está rodando`);
      return;
    }

    await runner.stop();
    this.activeBots.delete(botId);

    Logger.info(`✅ [BOT_MANAGER] Bot ${botId} removido dos bots ativos`);
  }

  isRunning(botId) {
    return this.activeBots.has(botId);
  }

  getActiveBotsCount() {
    return this.activeBots.size;
  }
}

// Instância global do BotManager
const botManager = new BotManager();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Log de inicialização
Logger.info(`🚀 [API] Iniciando servidor API na porta ${PORT}`);
Logger.info(`📁 [API] Diretório backbot: ${backbotDir}`);

// Inicializar banco de dados (igual ao backbot original)
Logger.info(`🔧 [API] Inicializando banco de dados...`);
const dbService = new DatabaseService();
await dbService.init();
ConfigManagerSQLite.initialize(dbService);
Logger.info(`✅ [API] Banco de dados inicializado com sucesso`);

// =====================================================
// ROTAS
// =====================================================

// GET /api/test - Rota de teste
app.get("/api/test", (req, res) => {
  res.json({
    success: true,
    message: "API funcionando!",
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
        error: "API Key e API Secret são obrigatórios",
      });
    }

    // Validação básica de formato
    if (typeof apiKey !== "string" || typeof apiSecret !== "string") {
      return res.status(400).json({
        success: false,
        error: "API Key e API Secret devem ser strings válidas",
      });
    }

    // Validar formato base64
    const validateKeyFormat = (apiKey, apiSecret) => {
      const issues = [];

      try {
        const secretDecoded = atob(apiSecret);
        if (secretDecoded.length !== 32) {
          issues.push(
            `API Secret deve ter 32 bytes quando decodificado. Atual: ${secretDecoded.length} bytes`
          );
        }
      } catch (error) {
        issues.push("API Secret não é um base64 válido");
      }

      try {
        atob(apiKey);
      } catch (error) {
        issues.push("API Key não é um base64 válido");
      }

      return issues;
    };

    const formatIssues = validateKeyFormat(apiKey, apiSecret);
    if (formatIssues.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Formato inválido: ${formatIssues.join(", ")}`,
      });
    }

    // Testar conectividade com a API da Backpack (igual ao backbot original)
    try {
      Logger.info(`🔑 [VALIDATE] Testando credenciais...`);

      // Importar Capital também
      const Capital = (
        await import(
          `file://${join(backbotDir, "src/Backpack/Authenticated/Capital.js")}`
        )
      ).default;

      // Buscar Account e Collateral em paralelo (como no backbot original)
      const [accountData, collateralData] = await Promise.all([
        Account.getAccount(null, apiKey, apiSecret),
        Capital.getCollateral(null, apiKey, apiSecret),
      ]);

      // Validar usando leverageLimit (como no backbot original)
      if (accountData && accountData.leverageLimit && collateralData) {
        Logger.info(
          `✅ [VALIDATE] Credenciais válidas! Leverage: ${accountData.leverageLimit}, Equity: ${collateralData.netEquityAvailable}`
        );

        res.json({
          success: true,
          message: "Credenciais válidas!",
          account: {
            exchangeName: "Backpack Account",
            leverageLimit: accountData.leverageLimit,
            futuresMakerFee: accountData.futuresMakerFee,
            futuresTakerFee: accountData.futuresTakerFee,
            netEquityAvailable: collateralData.netEquityAvailable,
            totalEquity: collateralData.totalEquity,
          },
          timestamp: new Date().toISOString(),
        });
      } else {
        Logger.warn(`❌ [VALIDATE] Resposta inválida da API`);
        res.status(401).json({
          success: false,
          error: "Credenciais inválidas",
        });
      }
    } catch (apiError) {
      Logger.error(`❌ [VALIDATE] Erro na API da Backpack:`, apiError.message);
      Logger.error(`❌ [VALIDATE] Detalhes do erro:`, apiError);

      // Verificar o tipo de erro específico
      const errorResponse = apiError.response?.data;
      let errorMessage = "Erro ao validar credenciais";

      if (apiError.message?.includes("Invalid API key")) {
        errorMessage = "API Key inválida";
      } else if (apiError.message?.includes("Invalid signature")) {
        errorMessage = "API Secret inválida ou assinatura incorreta";
      } else if (errorResponse?.code === "RESOURCE_NOT_FOUND") {
        errorMessage =
          "Conta não encontrada. Verifique se suas API Keys são de PRODUÇÃO (não testnet) e se a conta está ativa.";
      } else if (errorResponse?.message) {
        errorMessage = `Erro da Backpack: ${errorResponse.message}`;
      } else if (apiError.message) {
        errorMessage = `Erro na API: ${apiError.message}`;
      }

      res.status(400).json({
        success: false,
        error: errorMessage,
      });
    }
  } catch (error) {
    Logger.error(`❌ [VALIDATE] Erro interno:`, error.message);
    res.status(500).json({
      success: false,
      error: "Erro interno do servidor",
    });
  }
});

// GET /api/tokens/available - Retorna tokens/markets disponíveis com dados de volume e change 24h
app.get("/api/tokens/available", async (req, res) => {
  try {
    Logger.info("🔍 [API] Buscando tokens disponíveis com dados de volume...");

    // Criar instância de Markets
    const marketsInstance = new Markets();
    Logger.debug("✅ [API] Instância Markets criada");

    // Buscar dados de mercados e tickers em paralelo
    const [markets, tickers] = await Promise.all([
      marketsInstance.getMarkets(),
      marketsInstance.getTickers("1d"),
    ]);

    Logger.debug(
      `📊 [API] Dados recebidos - Markets: ${
        markets ? markets.length : 0
      }, Tickers: ${tickers ? tickers.length : 0}`
    );

    if (!markets || !Array.isArray(markets)) {
      Logger.error("❌ [API] Dados inválidos recebidos da API:", markets);
      return res.status(500).json({
        success: false,
        error: "Erro ao obter dados de mercado da API",
      });
    }

    // Criar map dos tickers para busca rápida por symbol
    const tickersMap = new Map();
    if (tickers && Array.isArray(tickers)) {
      tickers.forEach((ticker) => {
        if (ticker.symbol) {
          tickersMap.set(ticker.symbol, ticker);
        }
      });
    }

    // Filtrar apenas mercados PERP ativos e enriquecer com dados de ticker
    Logger.debug(`🔍 [API] Filtrando ${markets.length} mercados...`);

    const availableTokens = markets
      .filter(
        (market) =>
          market.marketType === "PERP" && market.orderBookState === "Open"
      )
      .map((market) => {
        const ticker = tickersMap.get(market.symbol) || {};

        return {
          symbol: market.symbol,
          baseSymbol: market.baseSymbol,
          quoteSymbol: market.quoteSymbol,
          marketType: market.marketType,
          orderBookState: market.orderBookState,
          status: market.status || "Unknown",
          // Dados de volume e change das últimas 24h
          volume24h: ticker.volume || "0",
          quoteVolume24h: ticker.quoteVolume || "0",
          priceChange24h: ticker.priceChange || "0",
          priceChangePercent24h: ticker.priceChangePercent || "0",
          high24h: ticker.high || "0",
          low24h: ticker.low || "0",
          lastPrice: ticker.lastPrice || "0",
          trades24h: ticker.trades || "0",
        };
      })
      // Ordenar por volume (maior para menor)
      .sort((a, b) => {
        const volumeA = parseFloat(a.quoteVolume24h) || 0;
        const volumeB = parseFloat(b.quoteVolume24h) || 0;
        return volumeB - volumeA;
      });

    Logger.info(
      `✅ [API] ${availableTokens.length} tokens PERP ativos encontrados`
    );

    res.json({
      success: true,
      tokens: availableTokens,
      total: availableTokens.length,
    });
  } catch (error) {
    Logger.error("❌ [API] Erro ao buscar tokens disponíveis:", error);
    res.status(500).json({
      success: false,
      error: error.message,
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
    Logger.debug(`🔍 [DEBUG] Config recebida:`, config);

    // Criar configuração padrão primeiro e depois mesclar com os dados do usuário
    const defaultConfig = await ConfigManagerSQLite.createDefaultConfig(
      strategyName || "DEFAULT"
    );

    const mergedConfig = {
      ...defaultConfig,
      ...config,
      strategyName: strategyName || "DEFAULT",
      // Garantir que o enabled seja false por padrão
      enabled: config.enabled !== undefined ? config.enabled : false,
      status: "stopped", // Status inicial
    };

    Logger.debug(`🔍 [DEBUG] Config mesclada:`, mergedConfig);

    const botId = await ConfigManagerSQLite.addBotConfig(mergedConfig);

    // Verificar o que foi salvo no banco
    const savedConfig = await ConfigManagerSQLite.getBotConfigById(botId);
    Logger.info(
      `✅ [API] Bot ${config.botName} criado com ID ${botId}, status: ${savedConfig?.enabled}`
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

    // Verifica se o bot existe antes de tentar remover
    const existingBot = await ConfigManagerSQLite.getBotConfigById(botIdNum);
    if (!existingBot) {
      return res.status(404).json({
        success: false,
        error: `Bot ${botIdNum} não encontrado`,
      });
    }

    // Remove apenas o bot (sem ordens/posições por enquanto - simplificado)
    const result = await dbService.run(
      "DELETE FROM bot_configs WHERE botId = ?",
      [botIdNum]
    );

    if (result.changes > 0) {
      Logger.info(`✅ [API] Bot ${botIdNum} removido com sucesso`);
      ConfigManagerSQLite.invalidateCache();

      res.json({
        success: true,
        message: `Bot ${botIdNum} removido com sucesso`,
        timestamp: new Date().toISOString(),
      });
    } else {
      Logger.warn(`⚠️ [API] Bot ${botIdNum} não foi removido`);
      res.status(404).json({
        success: false,
        error: `Bot ${botIdNum} não pôde ser removido`,
      });
    }
  } catch (error) {
    Logger.error(`❌ [API] Erro ao remover bot:`, error.message);
    Logger.error(error.stack);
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

    // Atualiza o status do bot no banco
    await ConfigManagerSQLite.updateBotConfigById(botId, {
      ...botConfig,
      status: "running",
      enabled: true,
    });

    // Inicia o bot no BotManager
    const marketsInstance = new Markets();
    await botManager.startBot(botConfig, marketsInstance);

    res.json({
      success: true,
      message: `Bot ${botId} iniciado com sucesso`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error(`❌ [API] Erro ao iniciar bot:`, error.message);
    Logger.error(error.stack);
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

    // Para o bot no BotManager
    await botManager.stopBot(botId);

    // Atualiza o status do bot no banco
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
    Logger.error(error.stack);
    res.json({
      success: false,
      error: error.message,
    });
  }
});

// =====================================================
// INICIALIZAÇÃO
// =====================================================

app.listen(PORT, () => {
  Logger.info(`✅ [API] Servidor rodando na porta ${PORT}`);
  Logger.info(`🌐 [API] API disponível em http://localhost:${PORT}`);
  Logger.info(`🔗 [API] Endpoints:`);
  Logger.info(`   - GET    /api/test`);
  Logger.info(`   - POST   /api/validate-credentials`);
  Logger.info(`   - GET    /api/tokens/available`);
  Logger.info(`   - GET    /api/configs`);
  Logger.info(`   - POST   /api/configs`);
  Logger.info(`   - PUT    /api/configs/:botId`);
  Logger.info(`   - DELETE /api/configs/:botId`);
  Logger.info(`   - POST   /api/bot/start`);
  Logger.info(`   - POST   /api/bot/stop`);
});
