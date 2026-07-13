import React, { useState, useEffect } from "react";
import { X, TrendingUp, TrendingDown } from "lucide-react";
import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

interface LogModalProps {
  botId: number;
  tokens: string[];
  isOpen: boolean;
  onClose: () => void;
}

interface OrderLog {
  id: number;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  orderType: string;
  timestamp: string;
  pnl?: number;
  pnlPct?: number;
  closeReason?: string;
  status: string;
}

interface PnlStats {
  totalPnl: number;
  totalPnlPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  avgWin: number;
  avgLoss: number;
}

export const LogModal: React.FC<LogModalProps> = ({
  botId,
  tokens,
  isOpen,
  onClose,
}) => {
  const [selectedToken, setSelectedToken] = useState<string>(tokens[0] || "");
  const [logs, setLogs] = useState<OrderLog[]>([]);
  const [stats, setStats] = useState<PnlStats>({
    totalPnl: 0,
    totalPnlPct: 0,
    totalTrades: 0,
    winningTrades: 0,
    losingTrades: 0,
    avgWin: 0,
    avgLoss: 0,
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && selectedToken && botId) {
      console.log("🔍 [LogModal] Buscando logs para:", {
        botId,
        selectedToken,
        tokens,
      });
      fetchLogs();
    }
  }, [isOpen, selectedToken, botId]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const url = `${API_BASE_URL}/api/orders?botId=${botId}&symbol=${selectedToken}`;
      console.log("📡 [LogModal] Buscando ordens:", url);

      const response = await axios.get(url);
      console.log("📥 [LogModal] Resposta da API:", response.data);

      if (response.data.success) {
        const orders = response.data.data || [];
        console.log("📋 [LogModal] Total de ordens:", orders.length);
        console.log("📋 [LogModal] Exemplo de ordem:", orders[0]);

        // Filtrar apenas ordens de fechamento (Close, TakeProfit, StopLoss)
        const closeOrders = orders.filter(
          (order: OrderLog) =>
            order.orderType === "Close" ||
            order.orderType === "TakeProfit" ||
            order.orderType === "StopLoss"
        );

        console.log("✅ [LogModal] Ordens de fechamento:", closeOrders.length);
        console.log(
          "✅ [LogModal] Exemplo de ordem de fechamento:",
          closeOrders[0]
        );
        setLogs(closeOrders);

        // Calcular estatísticas
        calculateStats(closeOrders);
      }
    } catch (error: any) {
      console.error("❌ [LogModal] Erro ao buscar logs:", error);
      console.error("❌ [LogModal] Detalhes:", error.response?.data);
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (orders: OrderLog[]) => {
    const closedOrders = orders.filter(
      (order) => order.status === "filled" && order.pnl !== undefined
    );

    const totalPnl = closedOrders.reduce(
      (sum, order) => sum + (order.pnl || 0),
      0
    );
    const totalPnlPct = closedOrders.reduce(
      (sum, order) => sum + (order.pnlPct || 0),
      0
    );

    const winningTrades = closedOrders.filter(
      (order) => (order.pnl || 0) > 0
    ).length;
    const losingTrades = closedOrders.filter(
      (order) => (order.pnl || 0) < 0
    ).length;

    const winningOrders = closedOrders.filter((order) => (order.pnl || 0) > 0);
    const losingOrders = closedOrders.filter((order) => (order.pnl || 0) < 0);

    const avgWin =
      winningOrders.length > 0
        ? winningOrders.reduce((sum, order) => sum + (order.pnl || 0), 0) /
          winningOrders.length
        : 0;
    const avgLoss =
      losingOrders.length > 0
        ? losingOrders.reduce((sum, order) => sum + (order.pnl || 0), 0) /
          losingOrders.length
        : 0;

    setStats({
      totalPnl,
      totalPnlPct,
      totalTrades: closedOrders.length,
      winningTrades,
      losingTrades,
      avgWin,
      avgLoss,
    });
  };

  const formatDate = (timestamp: string) => {
    return new Date(timestamp).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getReasonText = (orderType: string, closeReason?: string) => {
    if (closeReason) return closeReason;

    switch (orderType) {
      case "TakeProfit":
        return "Take Profit atingido";
      case "StopLoss":
        return "Stop Loss atingido";
      case "Close":
        return "Fechamento manual";
      default:
        return "Fechado";
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
            Logs de Operações
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Token Selector */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Selecionar Token:
          </label>
          <select
            value={selectedToken}
            onChange={(e) => setSelectedToken(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {tokens.map((token) => (
              <option key={token} value={token}>
                {token}
              </option>
            ))}
          </select>
        </div>

        {/* Statistics */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            Estatísticas de P&L
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                P&L Total
              </p>
              <p
                className={`text-xl font-bold ${
                  stats.totalPnl >= 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                ${stats.totalPnl.toFixed(2)}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                % Total
              </p>
              <p
                className={`text-xl font-bold ${
                  stats.totalPnlPct >= 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {stats.totalPnlPct.toFixed(2)}%
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Total Trades
              </p>
              <p className="text-xl font-bold text-gray-900 dark:text-white">
                {stats.totalTrades}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Win Rate
              </p>
              <p className="text-xl font-bold text-gray-900 dark:text-white">
                {stats.totalTrades > 0
                  ? ((stats.winningTrades / stats.totalTrades) * 100).toFixed(1)
                  : 0}
                %
              </p>
            </div>
          </div>
        </div>

        {/* Logs Table */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="text-center py-8">
              <p className="text-gray-500 dark:text-gray-400">
                Carregando logs...
              </p>
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500 dark:text-gray-400">
                Nenhuma operação encontrada para {selectedToken}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      Data/Hora
                    </th>
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      Tipo
                    </th>
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      Quantidade
                    </th>
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      Preço
                    </th>
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      P&L
                    </th>
                    <th className="text-left py-2 px-3 text-gray-700 dark:text-gray-300">
                      Motivo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900"
                    >
                      <td className="py-2 px-3 text-gray-900 dark:text-white">
                        {formatDate(log.timestamp)}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            log.side === "Buy"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                              : "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200"
                          }`}
                        >
                          {log.side} / {log.orderType}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-gray-900 dark:text-white">
                        {log.quantity}
                      </td>
                      <td className="py-2 px-3 text-gray-900 dark:text-white">
                        ${log.price ? log.price.toFixed(2) : "0.00"}
                      </td>
                      <td className="py-2 px-3">
                        {log.pnl !== undefined && log.pnl !== null ? (
                          <span
                            className={`font-medium ${
                              log.pnl >= 0
                                ? "text-green-600 dark:text-green-400"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            ${log.pnl.toFixed(2)} (
                            {log.pnlPct?.toFixed(2) || "0.00"}%)
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-gray-700 dark:text-gray-300">
                        {getReasonText(log.orderType, log.closeReason)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
