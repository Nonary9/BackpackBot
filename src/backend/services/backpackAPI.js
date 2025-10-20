import axios from "axios";
import nacl from "tweetnacl";
import Logger from "../utils/logger.js";

class BackpackAPI {
  constructor() {
    this.baseURL = process.env.API_URL || "https://api.backpack.exchange";
  }

  // ==========================================
  // AUTENTICAÇÃO
  // ==========================================

  /**
   * Gera headers de autenticação para requisições
   * Usa Ed25519 (TweetNaCl) como a Backpack requer
   */
  generateAuthHeaders(instruction, timestamp, params = {}, apiKey, apiSecret) {
    try {
      const window = 30000;

      // Decodifica o secret (seed de 32 bytes)
      const privateKeySeed = Buffer.from(apiSecret, "base64");

      if (privateKeySeed.length !== 32) {
        throw new Error(
          `API_SECRET deve ter 32 bytes. Tamanho atual: ${privateKeySeed.length}`
        );
      }

      // Gera o par de chaves Ed25519
      const keyPair = nacl.sign.keyPair.fromSeed(privateKeySeed);

      // Ordena os parâmetros alfabeticamente
      const sortedParams = Object.keys(params)
        .sort()
        .map((key) => `${key}=${params[key]}`)
        .join("&");

      const baseString = sortedParams ? `${sortedParams}&` : "";
      const payload = `instruction=${instruction}&${baseString}timestamp=${timestamp}&window=${window}`;

      // Gera a assinatura Ed25519
      const signature = nacl.sign.detached(
        Buffer.from(payload),
        keyPair.secretKey
      );

      // A API Key deve ser a chave pública em base64
      const publicKeyBase64 = Buffer.from(keyPair.publicKey).toString("base64");

      return {
        "X-API-Key": publicKeyBase64,
        "X-Signature": Buffer.from(signature).toString("base64"),
        "X-Timestamp": timestamp.toString(),
        "X-Window": window.toString(),
        "Content-Type": "application/json; charset=utf-8",
      };
    } catch (error) {
      Logger.error(
        "❌ [API] Erro ao gerar headers de autenticação:",
        error.message
      );
      throw error;
    }
  }

  // ==========================================
  // ENDPOINTS PÚBLICOS
  // ==========================================

  /**
   * Buscar mercados disponíveis
   */
  async getMarkets() {
    try {
      const response = await axios.get(`${this.baseURL}/api/v1/markets`);
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao buscar markets:", error.message);
      throw error;
    }
  }

  /**
   * Buscar tickers (preços 24h)
   */
  async getTickers() {
    try {
      const response = await axios.get(`${this.baseURL}/api/v1/tickers`);
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao buscar tickers:", error.message);
      throw error;
    }
  }

  /**
   * Buscar klines (candlesticks)
   */
  async getKlines(symbol, interval, limit = 250) {
    try {
      // Calcular timestamps em SEGUNDOS (não milissegundos!)
      const intervalSeconds = this.getIntervalInSeconds(interval);
      const duration = intervalSeconds * limit;
      const now = Math.floor(Date.now() / 1000);
      const startTime = now - duration;

      // Construir URL manualmente como o backbot faz
      const url = `${this.baseURL}/api/v1/klines?symbol=${symbol}&interval=${interval}&startTime=${startTime}&endTime=${now}`;

      Logger.debug(
        `[KLINES] ${symbol}: Requested ${limit} candles, time range: ${startTime} to ${now}`
      );

      const response = await axios.get(url);

      Logger.debug(
        `[KLINES] ${symbol}: Requested ${limit} candles, received ${
          response.data?.length || 0
        } candles`
      );

      return response.data;
    } catch (error) {
      Logger.error(
        `❌ [API] Erro ao buscar klines de ${symbol}:`,
        error.message
      );
      throw error;
    }
  }

  /**
   * Converte intervalo para segundos (usado pela API Backpack)
   */
  getIntervalInSeconds(interval) {
    if (typeof interval !== "string") return 300; // default 5m

    const match = interval.match(/^(\d+)([smhd])$/i);
    if (!match) return 300; // default 5m

    const value = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();

    const multipliers = {
      s: 1,
      m: 60,
      h: 60 * 60,
      d: 24 * 60 * 60,
    };

    return value * (multipliers[unit] || 60);
  }

  getIntervalMs(interval) {
    const intervals = {
      "1m": 60 * 1000,
      "3m": 3 * 60 * 1000,
      "5m": 5 * 60 * 1000,
      "15m": 15 * 60 * 1000,
      "30m": 30 * 60 * 1000,
      "1h": 60 * 60 * 1000,
      "2h": 2 * 60 * 60 * 1000,
      "4h": 4 * 60 * 60 * 1000,
      "6h": 6 * 60 * 60 * 1000,
      "8h": 8 * 60 * 60 * 1000,
      "12h": 12 * 60 * 60 * 1000,
      "1d": 24 * 60 * 60 * 1000,
      "3d": 3 * 24 * 60 * 60 * 1000,
      "1w": 7 * 24 * 60 * 60 * 1000,
    };
    return intervals[interval] || 60 * 1000; // Default: 1m
  }

  // ==========================================
  // ENDPOINTS AUTENTICADOS
  // ==========================================

  /**
   * Buscar informações da conta
   */
  async getAccount(apiKey, apiSecret) {
    try {
      const timestamp = Date.now();
      const headers = this.generateAuthHeaders(
        "accountQuery",
        timestamp,
        {},
        apiKey,
        apiSecret
      );

      const response = await axios.get(`${this.baseURL}/api/v1/account`, {
        headers,
      });
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao buscar account:", error.message);
      throw error;
    }
  }

  /**
   * Buscar collateral (saldo)
   */
  async getCollateral(apiKey, apiSecret) {
    try {
      const timestamp = Date.now();
      const headers = this.generateAuthHeaders(
        "collateralQuery",
        timestamp,
        {},
        apiKey,
        apiSecret
      );

      const response = await axios.get(
        `${this.baseURL}/api/v1/capital/collateral`,
        { headers }
      );
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao buscar collateral:", error.message);
      throw error;
    }
  }

  /**
   * Buscar posições abertas
   */
  async getOpenPositions(apiKey, apiSecret) {
    try {
      const timestamp = Date.now();
      const headers = this.generateAuthHeaders(
        "positionQuery",
        timestamp,
        {},
        apiKey,
        apiSecret
      );

      const response = await axios.get(`${this.baseURL}/api/v1/position`, {
        headers,
      });
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao buscar positions:", error.message);
      throw error;
    }
  }

  /**
   * Executar ordem
   */
  async executeOrder(orderBody, apiKey, apiSecret) {
    try {
      const timestamp = Date.now();
      const headers = this.generateAuthHeaders(
        "orderExecute",
        timestamp,
        orderBody,
        apiKey,
        apiSecret
      );

      const response = await axios.post(
        `${this.baseURL}/api/v1/order`,
        orderBody,
        { headers }
      );
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao executar ordem:", {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message,
      });

      // Retornar objeto com erro para tratamento
      return {
        error:
          error.response?.data?.message ||
          error.response?.data ||
          error.message,
      };
    }
  }

  /**
   * Cancelar ordem
   */
  async cancelOrder(symbol, orderId, apiKey, apiSecret) {
    try {
      const timestamp = Date.now();
      const params = { symbol, orderId };
      const headers = this.generateAuthHeaders(
        "orderCancel",
        timestamp,
        params,
        apiKey,
        apiSecret
      );

      const response = await axios.delete(`${this.baseURL}/api/v1/order`, {
        headers,
        params,
      });
      return response.data;
    } catch (error) {
      Logger.error("❌ [API] Erro ao cancelar ordem:", error.message);
      throw error;
    }
  }
}

export default new BackpackAPI();
