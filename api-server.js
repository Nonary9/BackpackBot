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

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Log de inicialização
Logger.info(`🚀 [API] Iniciando servidor API na porta ${PORT}`);
Logger.info(`📁 [API] Diretório backbot: ${backbotDir}`);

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

// =====================================================
// INICIALIZAÇÃO
// =====================================================

app.listen(PORT, () => {
  Logger.info(`✅ [API] Servidor rodando na porta ${PORT}`);
  Logger.info(`🌐 [API] API disponível em http://localhost:${PORT}`);
  Logger.info(`🔗 [API] Endpoints:`);
  Logger.info(`   - GET  /api/test`);
  Logger.info(`   - POST /api/validate-credentials`);
  Logger.info(`   - GET  /api/tokens/available`);
});
