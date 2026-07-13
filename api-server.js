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

// ✅ Importar NOSSOS módulos independentes
import Logger from "./src/backend/utils/logger.js";
import BackpackAPI from "./src/backend/services/backpackAPI.js";
import DatabaseService from "./src/backend/services/database.js";
import ConfigManagerSQLite from "./src/backend/config/configManager.js";
import OrdersService from "./src/backend/services/orders.js";

// =====================================================
// SISTEMA DE EXECUÇÃO DE BOTS
// =====================================================

class BotRunner {
  constructor(botConfig, marketsData, ordersService) {
    this.botId = botConfig.id;
    this.config = botConfig;
    this.marketsData = marketsData; // Array de dados dos mercados (para buscar decimais)
    this.ordersService = ordersService;
    this.isRunning = false;
    this.intervals = new Map(); // Map<symbol, timeoutId>
    this.trailingStopState = new Map(); // Map<symbol, { entryPrice, maxProfit, isActive, currentStopOrderId }>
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
      const klines = await BackpackAPI.getKlines(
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

      // NOVO: Verifica cruzamento oposto ANTES de aplicar filtros EMA200
      await this.checkOppositeCrossover(symbol, indicators);

      // Detecta sinais
      const signal = this.detectSignal(symbol, indicators, klines);

      if (signal) {
        Logger.info(
          `🎯 [BOT-${this.botId}] ${symbol}: ${signal.type} - ${signal.reason}`
        );
        // Executa a ordem
        await this.executeOrder(signal, symbol, indicators.lastPrice);
      } else {
        Logger.debug(
          `⏸️ [BOT-${this.botId}] ${symbol}: Sem sinais (aguardando...)`
        );
      }

      // Processar Trailing Stop (se habilitado e houver posição aberta)
      if (this.config.enableTrailingStop) {
        await this.processTrailingStop(symbol, indicators.lastPrice);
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

  async executeOrder(signal, symbol, currentPrice) {
    try {
      Logger.info(
        `💰 [BOT-${this.botId}] ${symbol}: Iniciando execução de ordem ${signal.type}...`
      );

      // 1. Verificar e fechar posição oposta (se existir)
      await this.checkAndCloseOppositePosition(signal, symbol);

      // 2. Validar se pode abrir ordem
      const canOpen = await this.validateCanOpenOrder(symbol);
      if (!canOpen) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Ordem bloqueada por validação`
        );
        return;
      }

      // 2. Buscar balance e alavancagem da conta
      const [collateral, account] = await Promise.all([
        BackpackAPI.getCollateral(this.config.apiKey, this.config.apiSecret),
        BackpackAPI.getAccount(this.config.apiKey, this.config.apiSecret),
      ]);

      if (!collateral || !collateral.netEquityAvailable) {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Não foi possível obter balance da conta`
        );
        Logger.error(`Collateral recebido:`, collateral);
        return;
      }

      if (!account || !account.leverageLimit) {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Não foi possível obter alavancagem da conta`
        );
        return;
      }

      const totalBalance = parseFloat(collateral.netEquityAvailable);
      const leverage = parseFloat(account.leverageLimit);

      Logger.info(
        `💵 [BOT-${
          this.botId
        }] ${symbol}: Balance Total: $${totalBalance.toFixed(
          2
        )} | Alavancagem: ${leverage}x`
      );

      // 3. Verificar se há margin suficiente (mais rigoroso)
      const requiredMargin =
        (totalBalance * this.config.capitalPercentage) / 100;
      const availableMargin = totalBalance * 0.8; // Usar apenas 80% do balance total para segurança

      if (requiredMargin > availableMargin) {
        Logger.warn(
          `⚠️ [BOT-${
            this.botId
          }] ${symbol}: Margin insuficiente! Necessário: $${requiredMargin.toFixed(
            2
          )} | Disponível: $${availableMargin.toFixed(2)}`
        );
        return;
      }

      // 4. Verificar alavancagem específica do ativo
      const assetLeverage = await this.getAssetLeverage(symbol);
      const effectiveLeverage = Math.min(leverage, assetLeverage);

      if (effectiveLeverage < leverage) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Alavancagem limitada! Conta: ${leverage}x | Ativo: ${assetLeverage}x | Usando: ${effectiveLeverage}x`
        );
      }

      // 5. Calcular tamanho da posição (com alavancagem efetiva)
      // Usar o balance base para cálculo correto da % configurada
      const positionSize = this.calculatePositionSize(
        totalBalance, // Balance total (inclui posições abertas)
        currentPrice,
        symbol,
        effectiveLeverage // Usar alavancagem efetiva do ativo
      );

      if (!positionSize || positionSize <= 0) {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Tamanho de posição inválido`
        );
        return;
      }

      Logger.info(
        `📊 [BOT-${
          this.botId
        }] ${symbol}: Tamanho da posição: ${positionSize} (~$${(
          positionSize * currentPrice
        ).toFixed(2)})`
      );

      // 4. Determinar lado da ordem (Buy/Sell)
      const side = signal.type.includes("LONG") ? "Bid" : "Ask";

      Logger.info(
        `📤 [BOT-${this.botId}] ${symbol}: Enviando ordem ${side} MARKET para Backpack...`
      );

      // 5. Formatar quantidade com decimais corretos
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);
      const quantityDecimals = marketInfo?.filters?.quantity?.stepSize
        ? this.getDecimalPlaces(marketInfo.filters.quantity.stepSize)
        : 4; // Padrão: 4 casas decimais

      const formattedQuantity = parseFloat(
        positionSize.toFixed(quantityDecimals)
      );

      Logger.debug(
        `🔍 [BOT-${this.botId}] ${symbol}: Quantidade formatada: ${formattedQuantity} (${quantityDecimals} decimais)`
      );

      // 6. Enviar ordem para Backpack
      // Gerar clientId válido (0 a 4294967295) - usando módulo de 1 milhão para evitar colisões
      const clientId = Math.floor(Date.now() / 1000) % 1000000;

      const orderBody = {
        orderType: "Market",
        side: side,
        symbol: symbol,
        quantity: formattedQuantity.toString(),
        timeInForce: "IOC", // Immediate or Cancel
        selfTradePrevention: "RejectTaker",
        clientId: clientId,
      };

      const orderResult = await BackpackAPI.executeOrder(
        orderBody,
        this.config.apiKey,
        this.config.apiSecret
      );

      if (!orderResult || orderResult.error || !orderResult.id) {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Falha ao enviar ordem para Backpack`
        );
        if (orderResult?.error) {
          Logger.error(`❌ Erro da API: ${orderResult.error}`);
        }
        Logger.debug(`OrderBody enviado:`, orderBody);
        Logger.debug(`OrderResult recebido:`, orderResult);
        return;
      }

      Logger.info(
        `✅ [BOT-${this.botId}] ${symbol}: Ordem enviada! ID: ${orderResult.id}`
      );

      // 6. Calcular Stop Loss e Take Profit
      const stopLossPrice =
        side === "Bid"
          ? currentPrice * (1 - this.config.stopLossPercentage / 100)
          : currentPrice * (1 + this.config.stopLossPercentage / 100);

      const takeProfitPrice =
        side === "Bid"
          ? currentPrice * (1 + this.config.takeProfitPercentage / 100)
          : currentPrice * (1 - this.config.takeProfitPercentage / 100);

      Logger.info(
        `🎯 [BOT-${this.botId}] ${symbol}: Stop Loss: $${stopLossPrice.toFixed(
          2
        )} (${
          this.config.stopLossPercentage
        }%) | Take Profit: $${takeProfitPrice.toFixed(2)} (${
          this.config.takeProfitPercentage
        }%)`
      );

      // 7. Salvar ordem no banco de dados
      await OrdersService.addOrder({
        botId: this.botId,
        symbol: symbol,
        side: side === "Bid" ? "Buy" : "Sell",
        quantity: positionSize,
        price: currentPrice,
        externalOrderId: orderResult.id,
        status: "filled",
        orderType: "Market",
        stopLoss: stopLossPrice,
        takeProfit: takeProfitPrice,
        marginType: "cross",
      });

      Logger.info(
        `💾 [BOT-${this.botId}] ${symbol}: Ordem salva no banco de dados`
      );
      Logger.info(
        `🎉 [BOT-${this.botId}] ${symbol}: ORDEM EXECUTADA COM SUCESSO! ${side} ${positionSize} @ $${currentPrice}`
      );

      // 8. Criar ordens de Take Profit e Stop Loss na exchange
      await this.createTakeProfitAndStopLoss(
        symbol,
        side,
        positionSize,
        currentPrice,
        takeProfitPrice,
        stopLossPrice
      );
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao executar ordem:`,
        error.message
      );
      Logger.error(error.stack);
    }
  }

  async createTakeProfitAndStopLoss(
    symbol,
    entrySide,
    quantity,
    entryPrice,
    takeProfitPrice,
    stopLossPrice
  ) {
    try {
      Logger.info(
        `🎯 [BOT-${this.botId}] ${symbol}: Criando Take Profit e Stop Loss...`
      );

      // Lado oposto para fechar a posição
      // Se entrou com Bid (compra), fecha com Ask (venda)
      // Se entrou com Ask (venda), fecha com Bid (compra)
      const exitSide = entrySide === "Bid" ? "Ask" : "Bid";

      // Buscar informações do mercado para formatar preços e quantidades
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);
      const priceDecimals = marketInfo?.filters?.price?.tickSize
        ? this.getDecimalPlaces(marketInfo.filters.price.tickSize)
        : 2;
      const quantityDecimals = marketInfo?.filters?.quantity?.stepSize
        ? this.getDecimalPlaces(marketInfo.filters.quantity.stepSize)
        : 4;

      const formattedTpPrice = parseFloat(
        takeProfitPrice.toFixed(priceDecimals)
      );
      const formattedSlPrice = parseFloat(stopLossPrice.toFixed(priceDecimals));
      const formattedQuantity = parseFloat(quantity.toFixed(quantityDecimals));

      Logger.debug(
        `🔍 [BOT-${this.botId}] ${symbol}: Preço: ${priceDecimals} decimais | Qtd: ${quantityDecimals} decimais`
      );

      // 1. Criar Take Profit - Ordem LIMIT simples
      const tpClientId = Math.floor(Date.now() / 1000) % 1000000;
      const tpOrderBody = {
        symbol: symbol,
        side: exitSide,
        orderType: "Limit",
        quantity: formattedQuantity.toString(),
        price: formattedTpPrice.toString(),
        timeInForce: "GTC",
        postOnly: false,
        reduceOnly: true,
        selfTradePrevention: "RejectTaker",
        clientId: tpClientId,
      };

      Logger.info(
        `📤 [BOT-${this.botId}] ${symbol}: Criando Take Profit LIMIT ${exitSide} @ $${formattedTpPrice}...`
      );
      Logger.debug(`📋 [TP] Body:`, tpOrderBody);

      const tpResult = await BackpackAPI.executeOrder(
        tpOrderBody,
        this.config.apiKey,
        this.config.apiSecret
      );

      if (tpResult && !tpResult.error && tpResult.id) {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: Take Profit criado! ID: ${tpResult.id}`
        );

        // Salvar TP no banco
        await OrdersService.addOrder({
          botId: this.botId,
          symbol: symbol,
          side: exitSide === "Bid" ? "Buy" : "Sell",
          quantity: formattedQuantity,
          price: formattedTpPrice,
          externalOrderId: tpResult.id,
          status: "pending",
          orderType: "TakeProfit",
          marginType: "cross",
        });
      } else {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Falha ao criar Take Profit`
        );
        Logger.error(`Erro:`, tpResult?.error || tpResult);
        Logger.debug(`Body enviado:`, tpOrderBody);
      }

      // Aguardar 500ms entre as ordens
      await new Promise((resolve) => setTimeout(resolve, 500));

      // 2. Criar Stop Loss - Ordem STOP MARKET simples
      const slClientId = Math.floor(Date.now() / 1000) % 1000000;
      const slOrderBody = {
        symbol: symbol,
        side: exitSide,
        orderType: "Market",
        quantity: formattedQuantity.toString(),
        triggerPrice: formattedSlPrice.toString(),
        triggerQuantity: formattedQuantity.toString(), // Requerido pela API
        timeInForce: "IOC",
        reduceOnly: true,
        selfTradePrevention: "RejectTaker",
        clientId: slClientId,
      };

      Logger.info(
        `📤 [BOT-${this.botId}] ${symbol}: Criando Stop Loss MARKET ${exitSide} @ trigger $${formattedSlPrice}...`
      );
      Logger.debug(`📋 [SL] Body:`, slOrderBody);

      const slResult = await BackpackAPI.executeOrder(
        slOrderBody,
        this.config.apiKey,
        this.config.apiSecret
      );

      if (slResult && !slResult.error && slResult.id) {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: Stop Loss criado! ID: ${slResult.id}`
        );

        // Salvar SL no banco
        await OrdersService.addOrder({
          botId: this.botId,
          symbol: symbol,
          side: exitSide === "Bid" ? "Buy" : "Sell",
          quantity: formattedQuantity,
          price: formattedSlPrice,
          externalOrderId: slResult.id,
          status: "pending",
          orderType: "StopLoss",
          marginType: "cross",
        });
      } else {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Falha ao criar Stop Loss`
        );
        Logger.error(`Erro:`, slResult?.error || slResult);
        Logger.debug(`Body enviado:`, slOrderBody);
      }

      Logger.info(
        `🎯 [BOT-${this.botId}] ${symbol}: Sistema TP/SL configurado! TP: $${formattedTpPrice} | SL: $${formattedSlPrice}`
      );
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao criar TP/SL:`,
        error.message
      );
      Logger.error(error.stack);
    }
  }

  async checkOppositeCrossover(symbol, indicators) {
    try {
      const { ema9, ema21, prevEma9, prevEma21 } = indicators;

      // Detecta cruzamentos (independente de filtros)
      const crossoverUp = prevEma9 <= prevEma21 && ema9 > ema21; // EMA9 cruzou EMA21 para CIMA
      const crossoverDown = prevEma9 >= prevEma21 && ema9 < ema21; // EMA9 cruzou EMA21 para BAIXO

      if (!crossoverUp && !crossoverDown) {
        // Sem cruzamento, não faz nada
        return false;
      }

      // Buscar posições abertas
      const positions = await BackpackAPI.getOpenPositions(
        this.config.apiKey,
        this.config.apiSecret
      );

      if (!positions || !Array.isArray(positions)) {
        return false;
      }

      // Verificar se existe posição nesse símbolo
      const position = positions.find(
        (pos) =>
          pos.symbol === symbol && Math.abs(Number(pos.netQuantity || 0)) > 0
      );

      if (!position) {
        return false; // Sem posição aberta
      }

      const quantity = Number(position.netQuantity);
      const positionSide = quantity > 0 ? "LONG" : "SHORT";
      const crossoverSide = crossoverUp ? "LONG" : "SHORT";

      Logger.info(
        `📊 [BOT-${
          this.botId
        }] ${symbol}: Cruzamento ${crossoverSide} detectado | Posição atual: ${positionSide} (${Math.abs(
          quantity
        )})`
      );

      // Se a posição é na mesma direção do cruzamento, não fecha
      if (positionSide === crossoverSide) {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: Posição ${positionSide} alinhada com cruzamento ${crossoverSide} - NÃO FECHA`
        );
        return false;
      }

      // Posição oposta detectada - precisa fechar!
      Logger.info(
        `🔄 [BOT-${
          this.botId
        }] ${symbol}: ⚡ CRUZAMENTO OPOSTO! Fechando ${positionSide} (${Math.abs(
          quantity
        )}) porque EMA9 cruzou para ${crossoverSide}`
      );

      // 1. Cancelar ordens TP/SL abertas
      await this.cancelPendingOrders(symbol);

      // 2. Fechar a posição com ordem Market
      await this.closePosition(symbol, Math.abs(quantity), positionSide);

      Logger.info(
        `✅ [BOT-${this.botId}] ${symbol}: Posição ${positionSide} fechada por cruzamento oposto!`
      );
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao verificar cruzamento oposto:`,
        error.message
      );
    }
  }

  async checkAndCloseOppositePosition(signal, symbol) {
    try {
      Logger.info(
        `🔍 [BOT-${this.botId}] ${symbol}: Verificando posição oposta para fechar... Sinal: ${signal.type}`
      );

      // Buscar posições abertas
      const positions = await BackpackAPI.getOpenPositions(
        this.config.apiKey,
        this.config.apiSecret
      );

      if (!positions || !Array.isArray(positions)) {
        Logger.debug(
          `⚠️ [BOT-${this.botId}] ${symbol}: Não foi possível buscar posições`
        );
        return;
      }

      // Verificar se existe posição nesse símbolo
      const position = positions.find(
        (pos) =>
          pos.symbol === symbol && Math.abs(Number(pos.netQuantity || 0)) > 0
      );

      if (!position) {
        Logger.debug(
          `✅ [BOT-${this.botId}] ${symbol}: Nenhuma posição aberta para fechar`
        );
        return;
      }

      const quantity = Number(position.netQuantity);
      const positionSide = quantity > 0 ? "LONG" : "SHORT";
      const signalSide = signal.type.includes("LONG") ? "LONG" : "SHORT";

      Logger.info(
        `📊 [BOT-${
          this.botId
        }] ${symbol}: Posição atual: ${positionSide} (${Math.abs(
          quantity
        )}) | Sinal novo: ${signalSide}`
      );

      // Se a posição é na mesma direção do sinal, não fecha
      if (positionSide === signalSide) {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: Posição ${positionSide} alinhada com sinal ${signalSide} - NÃO FECHA`
        );
        return;
      }

      // Posição oposta detectada - precisa fechar!
      Logger.info(
        `🔄 [BOT-${
          this.botId
        }] ${symbol}: CRUZAMENTO OPOSTO! Fechando ${positionSide} (${Math.abs(
          quantity
        )}) para abrir ${signalSide}`
      );

      // 1. Cancelar ordens TP/SL abertas para evitar fechamentos parciais
      await this.cancelPendingOrders(symbol);

      // 2. Fechar a posição com ordem Market
      await this.closePosition(symbol, Math.abs(quantity), positionSide);

      Logger.info(
        `✅ [BOT-${this.botId}] ${symbol}: Posição ${positionSide} fechada! Pronto para abrir ${signalSide}`
      );
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao verificar/fechar posição oposta:`,
        error.message
      );
    }
  }

  async cancelPendingOrders(symbol) {
    try {
      Logger.info(
        `🗑️ [BOT-${this.botId}] ${symbol}: Cancelando ordens TP/SL pendentes...`
      );

      // Buscar ordens abertas do bot no banco
      const orders = await OrdersService.getOrdersByBotId(this.botId);
      const pendingOrders = orders.filter(
        (order) =>
          order.symbol === symbol &&
          order.status === "pending" &&
          (order.orderType === "TakeProfit" || order.orderType === "StopLoss")
      );

      if (pendingOrders.length === 0) {
        Logger.debug(
          `✅ [BOT-${this.botId}] ${symbol}: Nenhuma ordem pendente para cancelar`
        );
        return;
      }

      // Cancelar cada ordem na exchange
      for (const order of pendingOrders) {
        try {
          await BackpackAPI.cancelOrder(
            symbol,
            order.externalOrderId,
            this.config.apiKey,
            this.config.apiSecret
          );

          // Atualizar status no banco
          await OrdersService.updateOrderStatus(
            order.externalOrderId,
            "cancelled",
            "Cancelled due to opposite crossover"
          );

          Logger.info(
            `✅ [BOT-${this.botId}] ${symbol}: Ordem ${order.orderType} cancelada: ${order.externalOrderId}`
          );
        } catch (error) {
          Logger.warn(
            `⚠️ [BOT-${this.botId}] ${symbol}: Erro ao cancelar ordem ${order.externalOrderId}:`,
            error.message
          );
        }
      }
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao cancelar ordens:`,
        error.message
      );
    }
  }

  async closePosition(symbol, quantity, positionSide) {
    try {
      // Determinar lado da ordem para fechar (oposto da posição)
      const closeSide = positionSide === "LONG" ? "Ask" : "Bid";

      Logger.info(
        `📤 [BOT-${this.botId}] ${symbol}: Enviando ordem ${closeSide} MARKET para fechar ${positionSide}...`
      );

      // Buscar decimais corretos
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);
      const quantityDecimals = marketInfo?.filters?.quantity?.stepSize
        ? this.getDecimalPlaces(marketInfo.filters.quantity.stepSize)
        : 4;

      const formattedQuantity = parseFloat(quantity.toFixed(quantityDecimals));

      const clientId = Math.floor(Date.now() / 1000) % 1000000;

      const orderBody = {
        orderType: "Market",
        side: closeSide,
        symbol: symbol,
        quantity: formattedQuantity.toString(),
        timeInForce: "IOC",
        reduceOnly: true, // Importante: só reduzir posição
        selfTradePrevention: "RejectTaker",
        clientId: clientId,
      };

      const result = await BackpackAPI.executeOrder(
        orderBody,
        this.config.apiKey,
        this.config.apiSecret
      );

      if (result && !result.error && result.id) {
        Logger.info(
          `✅ [BOT-${this.botId}] ${symbol}: Posição ${positionSide} fechada! Order ID: ${result.id}`
        );

        // Salvar no banco como ordem de fechamento
        await OrdersService.addOrder({
          botId: this.botId,
          symbol: symbol,
          side: closeSide === "Bid" ? "Buy" : "Sell",
          quantity: formattedQuantity,
          price: 0, // Market order - preço será determinado pela exchange
          externalOrderId: result.id,
          status: "filled",
          orderType: "Close",
          marginType: "cross",
          closeReason: "Opposite crossover signal",
        });
      } else {
        Logger.error(
          `❌ [BOT-${this.botId}] ${symbol}: Falha ao fechar posição ${positionSide}`
        );
        Logger.error(`Erro:`, result?.error || result);
      }
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao fechar posição:`,
        error.message
      );
    }
  }

  async processTrailingStop(symbol, currentPrice) {
    try {
      // 1. Buscar posição aberta nesse símbolo
      const positions = await BackpackAPI.getOpenPositions(
        this.config.apiKey,
        this.config.apiSecret
      );

      if (!positions || !Array.isArray(positions)) {
        return;
      }

      const position = positions.find(
        (pos) =>
          pos.symbol === symbol && Math.abs(Number(pos.netQuantity || 0)) > 0
      );

      if (!position) {
        // Se não há posição, limpar estado do trailing
        if (this.trailingStopState.has(symbol)) {
          Logger.debug(
            `🧹 [TRAILING] ${symbol}: Posição fechada, limpando estado do trailing`
          );
          this.trailingStopState.delete(symbol);
        }
        return;
      }

      const quantity = Number(position.netQuantity);
      const positionSide = quantity > 0 ? "LONG" : "SHORT";
      const entryPrice = Number(position.averageEntryPrice);

      // 2. Calcular lucro atual (%)
      let profitPercent;
      if (positionSide === "LONG") {
        profitPercent = ((currentPrice - entryPrice) / entryPrice) * 100;
      } else {
        profitPercent = ((entryPrice - currentPrice) / entryPrice) * 100;
      }

      // 3. Verificar estado do trailing
      let trailingState = this.trailingStopState.get(symbol);

      if (!trailingState) {
        // Inicializar estado
        trailingState = {
          entryPrice: entryPrice,
          maxProfit: profitPercent,
          isActive: false,
          currentStopOrderId: null,
          positionSide: positionSide,
        };
        this.trailingStopState.set(symbol, trailingState);
      }

      // 4. Verificar se deve ATIVAR o trailing
      const activationPercent =
        this.config.trailingStopActivationPercent || 0.5;
      const callbackPercent = this.config.trailingStopCallbackPercent || 0.3;

      if (!trailingState.isActive && profitPercent >= activationPercent) {
        Logger.info(
          `🎯 [TRAILING] ${symbol}: ATIVADO! Lucro: +${profitPercent.toFixed(
            2
          )}% >= ${activationPercent}%`
        );
        trailingState.isActive = true;
        trailingState.maxProfit = profitPercent;

        // Cancelar Stop Loss fixo e criar trailing
        await this.activateTrailingStop(
          symbol,
          entryPrice,
          currentPrice,
          positionSide,
          Math.abs(quantity)
        );
        return;
      }

      // 5. Se trailing está ATIVO, monitorar
      if (trailingState.isActive) {
        // Atualizar máximo lucro
        if (profitPercent > trailingState.maxProfit) {
          Logger.info(
            `📈 [TRAILING] ${symbol}: NOVO PICO! ${trailingState.maxProfit.toFixed(
              2
            )}% → ${profitPercent.toFixed(2)}%`
          );
          trailingState.maxProfit = profitPercent;

          // Atualizar Stop Loss trailing
          await this.updateTrailingStop(
            symbol,
            entryPrice,
            currentPrice,
            positionSide,
            Math.abs(quantity)
          );
        }

        // Verificar se retrocedeu além do callback
        const retracement = trailingState.maxProfit - profitPercent;
        if (retracement >= callbackPercent) {
          Logger.info(
            `🚨 [TRAILING] ${symbol}: CALLBACK ATINGIDO! Retrocedeu ${retracement.toFixed(
              2
            )}% (limite: ${callbackPercent}%)`
          );
          Logger.info(
            `📉 [TRAILING] ${symbol}: Fechando posição ${positionSide} (Pico: +${trailingState.maxProfit.toFixed(
              2
            )}% | Atual: +${profitPercent.toFixed(2)}%)`
          );

          // Fechar posição
          await this.closePosition(symbol, Math.abs(quantity), positionSide);
          this.trailingStopState.delete(symbol);
        } else {
          Logger.debug(
            `✅ [TRAILING] ${symbol}: OK - Lucro: +${profitPercent.toFixed(
              2
            )}% | Pico: +${trailingState.maxProfit.toFixed(
              2
            )}% | Retração: ${retracement.toFixed(2)}%/${callbackPercent}%`
          );
        }
      }
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] Erro ao processar trailing stop ${symbol}:`,
        error.message
      );
    }
  }

  async activateTrailingStop(
    symbol,
    entryPrice,
    currentPrice,
    positionSide,
    quantity
  ) {
    try {
      Logger.info(
        `🔄 [TRAILING] ${symbol}: Cancelando SL fixo e ativando trailing...`
      );

      // 1. Cancelar Stop Loss fixo
      await this.cancelPendingOrders(symbol);

      // 2. Calcular novo Stop Loss trailing
      const callbackPercent = this.config.trailingStopCallbackPercent || 0.3;
      let newStopPrice;

      if (positionSide === "LONG") {
        newStopPrice = currentPrice * (1 - callbackPercent / 100);
      } else {
        newStopPrice = currentPrice * (1 + callbackPercent / 100);
      }

      // 3. Criar novo Stop Loss trailing
      const stopOrderId = await this.createTrailingStopOrder(
        symbol,
        newStopPrice,
        positionSide,
        quantity
      );

      // 4. Atualizar estado
      const state = this.trailingStopState.get(symbol);
      if (state) {
        state.currentStopOrderId = stopOrderId;
      }

      Logger.info(
        `✅ [TRAILING] ${symbol}: SL trailing criado @ $${newStopPrice.toFixed(
          2
        )}`
      );
    } catch (error) {
      Logger.error(
        `❌ [TRAILING] ${symbol}: Erro ao ativar trailing:`,
        error.message
      );
    }
  }

  async updateTrailingStop(
    symbol,
    entryPrice,
    currentPrice,
    positionSide,
    quantity
  ) {
    try {
      const state = this.trailingStopState.get(symbol);
      if (!state) return;

      // 1. Cancelar Stop Loss antigo
      if (state.currentStopOrderId) {
        try {
          await BackpackAPI.cancelOrder(
            symbol,
            state.currentStopOrderId,
            this.config.apiKey,
            this.config.apiSecret
          );
          Logger.debug(
            `🗑️ [TRAILING] ${symbol}: SL antigo cancelado: ${state.currentStopOrderId}`
          );
        } catch (error) {
          Logger.warn(
            `⚠️ [TRAILING] ${symbol}: Erro ao cancelar SL antigo:`,
            error.message
          );
        }
      }

      // 2. Calcular novo Stop Loss
      const callbackPercent = this.config.trailingStopCallbackPercent || 0.3;
      let newStopPrice;

      if (positionSide === "LONG") {
        newStopPrice = currentPrice * (1 - callbackPercent / 100);
      } else {
        newStopPrice = currentPrice * (1 + callbackPercent / 100);
      }

      // 3. Criar novo Stop Loss
      const stopOrderId = await this.createTrailingStopOrder(
        symbol,
        newStopPrice,
        positionSide,
        quantity
      );

      state.currentStopOrderId = stopOrderId;

      Logger.info(
        `🔄 [TRAILING] ${symbol}: SL atualizado → $${newStopPrice.toFixed(2)}`
      );
    } catch (error) {
      Logger.error(
        `❌ [TRAILING] ${symbol}: Erro ao atualizar trailing:`,
        error.message
      );
    }
  }

  async createTrailingStopOrder(symbol, stopPrice, positionSide, quantity) {
    try {
      const closeSide = positionSide === "LONG" ? "Ask" : "Bid";

      // Buscar decimais corretos
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);
      const priceDecimals = marketInfo?.filters?.price?.tickSize
        ? this.getDecimalPlaces(marketInfo.filters.price.tickSize)
        : 2;
      const quantityDecimals = marketInfo?.filters?.quantity?.stepSize
        ? this.getDecimalPlaces(marketInfo.filters.quantity.stepSize)
        : 4;

      const formattedStopPrice = parseFloat(stopPrice.toFixed(priceDecimals));
      const formattedQuantity = parseFloat(quantity.toFixed(quantityDecimals));

      const clientId = Math.floor(Date.now() / 1000) % 1000000;

      const orderBody = {
        symbol: symbol,
        side: closeSide,
        orderType: "Market",
        triggerPrice: formattedStopPrice.toString(),
        triggerQuantity: formattedQuantity.toString(),
        timeInForce: "IOC",
        reduceOnly: true,
        selfTradePrevention: "RejectTaker",
        clientId: clientId,
      };

      const result = await BackpackAPI.executeOrder(
        orderBody,
        this.config.apiKey,
        this.config.apiSecret
      );

      if (result && !result.error && result.id) {
        // Salvar no banco
        await OrdersService.addOrder({
          botId: this.botId,
          symbol: symbol,
          side: closeSide === "Bid" ? "Buy" : "Sell",
          quantity: formattedQuantity,
          price: formattedStopPrice,
          externalOrderId: result.id,
          status: "pending",
          orderType: "TrailingStop",
          marginType: "cross",
        });

        return result.id;
      } else {
        Logger.error(
          `❌ [TRAILING] ${symbol}: Falha ao criar SL trailing`,
          result?.error || result
        );
        return null;
      }
    } catch (error) {
      Logger.error(
        `❌ [TRAILING] ${symbol}: Erro ao criar ordem trailing:`,
        error.message
      );
      return null;
    }
  }

  async validateCanOpenOrder(symbol) {
    try {
      // 1. Buscar posições REAIS abertas na Backpack
      Logger.debug(
        `🔍 [BOT-${this.botId}] ${symbol}: Verificando posições abertas na Backpack...`
      );

      const positions = await BackpackAPI.getOpenPositions(
        this.config.apiKey,
        this.config.apiSecret
      );

      if (!positions || !Array.isArray(positions)) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Não foi possível buscar posições da Backpack`
        );
        // Se falhar, permite abrir (fail-safe)
        return true;
      }

      // 2. Verificar se já tem posição aberta nesse symbol específico
      const positionInSymbol = positions.find(
        (pos) =>
          pos.symbol === symbol && Math.abs(Number(pos.netQuantity || 0)) > 0
      );

      if (positionInSymbol) {
        const quantity = Number(positionInSymbol.netQuantity);
        const side = quantity > 0 ? "LONG" : "SHORT";
        Logger.warn(
          `⚠️ [BOT-${
            this.botId
          }] ${symbol}: Já existe posição ${side} aberta (qty: ${Math.abs(
            quantity
          )})`
        );
        return false;
      }

      // 3. Verificar se já atingiu máximo de posições abertas
      const activePositions = positions.filter(
        (pos) => Math.abs(Number(pos.netQuantity || 0)) > 0
      );

      const maxOpenOrders = this.config.maxOpenOrders || 5; // Permitir múltiplas posições

      if (activePositions.length >= maxOpenOrders) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Máximo de posições atingido (${activePositions.length}/${maxOpenOrders})`
        );
        return false;
      }

      // 4. Verificar se há margem suficiente para nova posição
      const collateral = await BackpackAPI.getCollateral(
        this.config.apiKey,
        this.config.apiSecret
      );
      if (!collateral || !collateral.netEquityAvailable) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Não foi possível obter balance da conta`
        );
        return false;
      }

      const totalBalance = parseFloat(collateral.netEquityAvailable);
      const requiredMarginPerPosition =
        (totalBalance * this.config.capitalPercentage) / 100;
      const totalMarginUsed =
        activePositions.length * requiredMarginPerPosition;
      const availableMargin = totalBalance - totalMarginUsed;

      if (requiredMarginPerPosition > availableMargin) {
        Logger.warn(
          `⚠️ [BOT-${
            this.botId
          }] ${symbol}: Margin insuficiente! Necessário: $${requiredMarginPerPosition.toFixed(
            2
          )} | Disponível: $${availableMargin.toFixed(
            2
          )} | Total usado: $${totalMarginUsed.toFixed(2)}`
        );
        return false;
      }

      Logger.info(
        `✅ [BOT-${this.botId}] ${symbol}: Margin OK! Posições: ${
          activePositions.length
        }/${maxOpenOrders} | Margin por posição: $${requiredMarginPerPosition.toFixed(
          2
        )} | Disponível: $${availableMargin.toFixed(2)}`
      );

      Logger.info(
        `✅ [BOT-${this.botId}] ${symbol}: Validações OK (${activePositions.length}/${maxOpenOrders} posições abertas na Backpack)`
      );
      return true;
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro na validação:`,
        error.message
      );
      // Em caso de erro, permite abrir (fail-safe)
      return true;
    }
  }

  async getAssetLeverage(symbol) {
    try {
      // Buscar informações do mercado para verificar alavancagem específica
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);

      if (!marketInfo) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] ${symbol}: Informações do mercado não encontradas, usando alavancagem padrão`
        );
        return 50; // Alavancagem padrão
      }

      // Categorias de alavancagem por ativo (baseado nos limites da Backpack)
      const highLeverageTokens = [
        "BTC_USDC_PERP",
        "ETH_USDC_PERP",
        "SOL_USDC_PERP",
      ]; // 50x
      const mediumHighLeverageTokens = ["BNB_USDC_PERP"]; // 20x
      const lowLeverageTokens = [
        "PUMP_USDC_PERP",
        "MET_USDC_PERP",
        "AVNT_USDC_PERP",
        "2Z_USDC_PERP",
        "0G_USDC_PERP",
        "PIPE_USDC_PERP",
      ]; // 5x

      let assetLeverage = 10; // Default: 10x (APT, AERO, FLOCK, W, HYPE, etc)

      if (highLeverageTokens.includes(symbol)) {
        assetLeverage = 50;
      } else if (mediumHighLeverageTokens.includes(symbol)) {
        assetLeverage = 20;
      } else if (lowLeverageTokens.includes(symbol)) {
        assetLeverage = 5;
      }
      Logger.debug(
        `🔍 [BOT-${this.botId}] ${symbol}: Alavancagem específica do ativo: ${assetLeverage}x`
      );

      return assetLeverage;
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] ${symbol}: Erro ao obter alavancagem do ativo:`,
        error.message
      );
      return 50; // Alavancagem padrão em caso de erro
    }
  }

  calculatePositionSize(totalBalance, currentPrice, symbol, leverage = 1) {
    try {
      // Calcula capital BASE a ser usado (baseado em capitalPercentage do balance total)
      const capitalBase = (totalBalance * this.config.capitalPercentage) / 100;

      // Aplica alavancagem no capital
      const capitalWithLeverage = capitalBase * leverage;

      Logger.info(
        `💰 [BOT-${this.botId}] Capital base: $${capitalBase.toFixed(2)} (${
          this.config.capitalPercentage
        }% de $${totalBalance.toFixed(2)})`
      );
      Logger.info(
        `⚡ [BOT-${
          this.botId
        }] Capital com alavancagem ${leverage}x: $${capitalWithLeverage.toFixed(
          2
        )}`
      );

      // Calcula quantidade baseada no capital alavancado
      const quantity = capitalWithLeverage / currentPrice;

      // Buscar informações do mercado para determinar decimais corretos
      const marketInfo = this.marketsData.find((m) => m.symbol === symbol);
      const quantityDecimals = marketInfo?.filters?.quantity?.stepSize
        ? this.getDecimalPlaces(marketInfo.filters.quantity.stepSize)
        : 4; // Padrão: 4 casas decimais

      Logger.debug(
        `🔍 [BOT-${this.botId}] ${symbol}: Usando ${quantityDecimals} decimais para quantidade`
      );

      // Arredonda para o número correto de casas decimais
      const roundedQuantity = parseFloat(quantity.toFixed(quantityDecimals));

      Logger.info(
        `📊 [BOT-${
          this.botId
        }] Quantidade calculada: ${roundedQuantity} @ $${currentPrice.toFixed(
          2
        )}`
      );

      // Validação: quantidade mínima de $0.01 (evita quantidades muito pequenas)
      const minValue = 0.01;
      if (roundedQuantity * currentPrice < minValue) {
        Logger.warn(
          `⚠️ [BOT-${this.botId}] Quantidade muito pequena (< $${minValue}). Aumentando para $${minValue}...`
        );
        return parseFloat((minValue / currentPrice).toFixed(quantityDecimals));
      }

      return roundedQuantity;
    } catch (error) {
      Logger.error(
        `❌ [BOT-${this.botId}] Erro ao calcular posição:`,
        error.message
      );
      return 0;
    }
  }

  // Helper: Determinar quantas casas decimais um stepSize tem
  getDecimalPlaces(stepSize) {
    const str = stepSize.toString();
    if (str.includes("e")) {
      // Notação científica (ex: 1e-8)
      return parseInt(str.split("e-")[1]) || 8;
    }
    // Decimal normal (ex: 0.0001)
    const match = str.match(/\.(\d+)/);
    return match ? match[1].length : 0;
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

  async startBot(botConfig, marketsData, ordersService) {
    const botId = botConfig.id;

    if (this.activeBots.has(botId)) {
      Logger.warn(`⚠️ [BOT_MANAGER] Bot ${botId} já está rodando`);
      return;
    }

    const runner = new BotRunner(botConfig, marketsData, ordersService);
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

// Inicializar banco de dados
Logger.info(`🔧 [API] Inicializando banco de dados...`);
const dbService = new DatabaseService();
await dbService.init();
ConfigManagerSQLite.initialize(dbService);

// Inicializar OrdersService (método estático)
OrdersService.initialize(dbService);
const ordersServiceInstance = OrdersService;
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

// Endpoint para verificar posições abertas
app.get("/api/positions", async (req, res) => {
  try {
    const config = await ConfigManagerSQLite.getBotConfigById(1);
    if (!config) {
      return res.status(400).json({
        success: false,
        message: "Configuração do bot não encontrada",
      });
    }

    const positions = await BackpackAPI.getOpenPositions(
      config.apiKey,
      config.apiSecret
    );

    res.json({
      success: true,
      positions: positions || [],
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    Logger.error("❌ Erro ao buscar posições:", error.message);
    res.status(500).json({
      success: false,
      message: "Erro ao buscar posições",
      error: error.message,
    });
  }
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

      // Buscar Account e Collateral em paralelo
      const [accountData, collateralData] = await Promise.all([
        BackpackAPI.getAccount(apiKey, apiSecret),
        BackpackAPI.getCollateral(apiKey, apiSecret),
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

    // Buscar dados de mercados e tickers em paralelo
    const [markets, tickers] = await Promise.all([
      BackpackAPI.getMarkets(),
      BackpackAPI.getTickers(),
    ]);

    Logger.debug("✅ [API] Dados de markets e tickers obtidos");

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
    Logger.debug(`📝 [API] Dados recebidos:`, {
      enableTrailingStop: config?.enableTrailingStop,
      trailingStopActivationPercent: config?.trailingStopActivationPercent,
      trailingStopCallbackPercent: config?.trailingStopCallbackPercent,
    });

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

    Logger.debug(`💾 [API] Config após merge:`, {
      enableTrailingStop: updatedConfig.enableTrailingStop,
      trailingStopActivationPercent:
        updatedConfig.trailingStopActivationPercent,
      trailingStopCallbackPercent: updatedConfig.trailingStopCallbackPercent,
    });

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

// GET /api/orders - Busca ordens do banco de dados
app.get("/api/orders", async (req, res) => {
  try {
    const { botId, symbol } = req.query;

    Logger.info(
      `🔍 [API] Buscando ordens - botId: ${botId}, symbol: ${symbol}`
    );

    let query = "SELECT * FROM bot_orders WHERE 1=1";
    const params = [];

    if (botId) {
      query += " AND botId = ?";
      params.push(parseInt(botId));
    }

    if (symbol) {
      query += " AND symbol = ?";
      params.push(symbol);
    }

    query += " ORDER BY timestamp DESC";

    Logger.debug(`📝 [API] Query: ${query} | Params:`, params);

    // Verificar se dbService existe e tem o método getAll
    if (!dbService || typeof dbService.getAll !== "function") {
      Logger.error(
        "❌ [API] dbService não está disponível ou não tem método getAll"
      );
      return res.status(500).json({
        success: false,
        error: "Serviço de banco de dados não disponível",
      });
    }

    const orders = await dbService.getAll(query, params);

    Logger.info(`✅ [API] Total de ordens encontradas: ${orders.length}`);

    // Log das primeiras ordens para debug
    if (orders.length > 0) {
      Logger.debug(`📋 [API] Primeira ordem:`, {
        id: orders[0].id,
        botId: orders[0].botId,
        symbol: orders[0].symbol,
        orderType: orders[0].orderType,
        status: orders[0].status,
        closeType: orders[0].closeType,
      });
    }

    res.json({
      success: true,
      data: orders,
    });
  } catch (error) {
    Logger.error("❌ [API] Erro ao buscar ordens:", error.message);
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
    const marketsData = await BackpackAPI.getMarkets();
    Logger.debug(`✅ [API] Markets carregados: ${marketsData.length} mercados`);

    await botManager.startBot(botConfig, marketsData, ordersServiceInstance);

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

    // 🗑️ Limpar todas as ordens salvas deste bot
    Logger.info(`🗑️ [API] Limpando ordens do bot ${botId}...`);
    await OrdersService.removeOrdersByBotId(botId);
    Logger.info(`✅ [API] Ordens do bot ${botId} removidas com sucesso`);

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
