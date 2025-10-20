import Logger from "../utils/logger.js";

class OrdersService {
  static dbService = null;

  /**
   * Inicializar com instância do DatabaseService
   */
  static initialize(dbService) {
    this.dbService = dbService;
  }

  /**
   * Adicionar ordem ao banco de dados
   */
  static async addOrder(orderData) {
    try {
      const {
        botId,
        symbol,
        side,
        quantity,
        price,
        externalOrderId,
        status,
        orderType,
        stopLoss,
        takeProfit,
        marginType = "cross",
      } = orderData;

      const query = `
        INSERT INTO bot_orders (
          botId, symbol, side, quantity, price, externalOrderId,
          status, orderType, stopLoss, takeProfit, marginType, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const params = [
        botId,
        symbol,
        side,
        quantity,
        price,
        externalOrderId,
        status,
        orderType,
        stopLoss || null,
        takeProfit || null,
        marginType,
        new Date().toISOString(),
      ];

      await this.dbService.run(query, params);
      Logger.info(
        `✅ [ORDERS_SERVICE] Ordem adicionada: ${symbol} ${side} ${quantity}`
      );
    } catch (error) {
      Logger.error(
        "❌ [ORDERS_SERVICE] Erro ao adicionar ordem:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Buscar todas as ordens de um bot
   */
  static async getOrdersByBotId(botId) {
    try {
      const query =
        "SELECT * FROM bot_orders WHERE botId = ? ORDER BY timestamp DESC";
      const orders = await this.dbService.getAll(query, [botId]);
      return orders || [];
    } catch (error) {
      Logger.error("❌ [ORDERS_SERVICE] Erro ao buscar ordens:", error.message);
      return [];
    }
  }

  /**
   * Remover todas as ordens de um bot
   */
  static async removeOrdersByBotId(botId) {
    try {
      const query = "DELETE FROM bot_orders WHERE botId = ?";
      await this.dbService.run(query, [botId]);
      Logger.info(`✅ [ORDERS_SERVICE] Ordens do bot ${botId} removidas`);
    } catch (error) {
      Logger.error(
        "❌ [ORDERS_SERVICE] Erro ao remover ordens:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Atualizar status de uma ordem
   */
  static async updateOrderStatus(externalOrderId, status, reason = null) {
    try {
      const query = `
        UPDATE bot_orders 
        SET status = ?, closeReason = ?, updatedAt = ? 
        WHERE externalOrderId = ?
      `;
      await this.dbService.run(query, [
        status,
        reason,
        new Date().toISOString(),
        externalOrderId,
      ]);
      Logger.debug(
        `✅ [ORDERS_SERVICE] Status atualizado: ${externalOrderId} → ${status}`
      );
    } catch (error) {
      Logger.error(
        "❌ [ORDERS_SERVICE] Erro ao atualizar status:",
        error.message
      );
    }
  }
}

export default OrdersService;
