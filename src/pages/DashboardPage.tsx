import React, { useState, useEffect } from "react";
import { Plus, Bot, Edit, Trash2, FileText } from "lucide-react";
import { Button } from "../components/ui/button";
import { ConfigModal } from "../components/ConfigModal";
import { LogModal } from "../components/LogModal";
import { ThemeToggle } from "../components/ThemeToggle";
import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

interface BotConfig {
  id?: number;
  botName: string;
  strategyName?: string;
  apiKey: string;
  apiSecret: string;
  capitalPercentage: number;
  timeframe: string;
  stopLossPercentage: number;
  takeProfitPercentage: number;
  maxOpenOrders: number;
  authorizedTokens: string[];
  enableEma9_21Signals?: boolean;
  enableEma200TrendSignals?: boolean;
  enableConfluenceMode?: boolean;
  minConfluences?: number;
  enableTrailingStop?: boolean;
  trailingStopActivationPercent?: number;
  trailingStopCallbackPercent?: number;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const DashboardPage: React.FC = () => {
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [bots, setBots] = useState<BotConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingBots, setLoadingBots] = useState<Record<string, boolean>>({});
  const [editingBot, setEditingBot] = useState<BotConfig | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [selectedLogBot, setSelectedLogBot] = useState<BotConfig | null>(null);

  // Carregar bots do backend ao inicializar
  useEffect(() => {
    fetchBots();
  }, []);

  const fetchBots = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await axios.get(`${API_BASE_URL}/api/configs`);

      if (response.data.success) {
        setBots(response.data.data || []);
      } else {
        setError("Erro ao carregar bots do servidor");
      }
    } catch (error: any) {
      console.error("Erro ao carregar bots:", error);
      setError(
        "Erro ao conectar com o servidor. Verifique se o backend está rodando."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBot = () => {
    setShowConfigModal(true);
  };

  const handleConfigModalClose = () => {
    setShowConfigModal(false);
    setEditingBot(null);
  };

  const handleConfigSave = async (config: BotConfig) => {
    const isEditing = editingBot !== null;

    try {
      setCreating(true);
      setError(null);

      // Preparar dados para envio
      const botData = {
        strategyName: "DEFAULT",
        config: {
          ...config,
          strategyName: "DEFAULT",
          enabled: false,
          executionMode: "REALTIME",
          maxNegativePnlStopPct: config.stopLossPercentage,
          minProfitPercentage: config.takeProfitPercentage,
          maxSlippagePct: 1,
          enableHybridStopStrategy: false,
          initialStopAtrMultiplier: 2.0,
          trailingStopAtrMultiplier: 1.5,
          partialTakeProfitAtrMultiplier: 1.5,
          partialTakeProfitPercentage: 50,
          // Trailing Stop configurado pelo usuário (não sobrescrever!)
          enableTrailingStop: config.enableTrailingStop ?? false,
          trailingStopActivationPercent:
            config.trailingStopActivationPercent ?? 0.5,
          trailingStopCallbackPercent:
            config.trailingStopCallbackPercent ?? 0.3,
          trailingStopDistance: 1.5,
          enablePostOnly: true,
          enableMarketFallback: true,
          enableOrphanOrderMonitor: true,
          enablePendingOrdersMonitor: true,
        },
      };

      console.log("📤 [DashboardPage] Enviando config:", {
        enableTrailingStop: botData.config.enableTrailingStop,
        trailingStopActivationPercent:
          botData.config.trailingStopActivationPercent,
        trailingStopCallbackPercent: botData.config.trailingStopCallbackPercent,
      });

      let response;
      if (isEditing) {
        // Editar bot existente
        const botId = editingBot.id || (editingBot as any).config?.id;
        response = await axios.put(
          `${API_BASE_URL}/api/configs/${botId}`,
          botData
        );
      } else {
        // Criar novo bot
        response = await axios.post(`${API_BASE_URL}/api/configs`, botData);
      }

      if (response.data.success) {
        // Recarregar lista de bots
        await fetchBots();
        setShowConfigModal(false);
        setEditingBot(null);

        // Mostrar mensagem de sucesso
        const action = isEditing ? "editado" : "criado";
        alert(`Bot "${config.botName}" ${action} com sucesso!`);
      } else {
        setError(
          response.data.error || `Erro ao ${isEditing ? "editar" : "criar"} bot`
        );
      }
    } catch (error: any) {
      console.error(`Erro ao ${isEditing ? "editar" : "criar"} bot:`, error);
      setError(
        error.response?.data?.error ||
          `Erro ao ${
            isEditing ? "editar" : "criar"
          } bot. Verifique suas configurações.`
      );
    } finally {
      setCreating(false);
    }
  };

  const handleEditBot = (botId: string) => {
    const bot = bots.find(
      (bot) => (bot.id || (bot as any).config?.id)?.toString() === botId
    );
    if (bot) {
      setEditingBot(bot);
      setShowConfigModal(true);
    } else {
      setError("Bot não encontrado para edição");
    }
  };

  const handleDeleteBot = async (botId: string) => {
    const botName =
      bots.find(
        (bot) => (bot.id || (bot as any).config?.id)?.toString() === botId
      )?.botName || "Bot";

    if (
      window.confirm(
        `Tem certeza que deseja excluir o bot "${botName}"?\n\nEsta ação não pode ser desfeita.`
      )
    ) {
      try {
        setLoadingBots((prev) => ({ ...prev, [botId]: true }));
        setError(null);

        await axios.delete(`${API_BASE_URL}/api/configs/${botId}`);

        // Recarregar bots após exclusão
        await fetchBots();

        alert(`Bot "${botName}" excluído com sucesso!`);
      } catch (error: any) {
        console.error("Erro ao excluir bot:", error);
        setError(
          error.response?.data?.error ||
            "Erro ao excluir bot. Verifique se o backend está rodando."
        );
      } finally {
        setLoadingBots((prev) => ({ ...prev, [botId]: false }));
      }
    }
  };

  const handleToggleEnabled = async (
    botId: string,
    newEnabledStatus: boolean
  ) => {
    const bot = bots.find(
      (bot) => (bot.id || (bot as any).config?.id)?.toString() === botId
    );
    if (!bot) {
      setError("Bot não encontrado");
      return;
    }

    const config = (bot as any).config || bot;
    const action = newEnabledStatus
      ? "habilitar e iniciar"
      : "desabilitar e parar";

    try {
      setLoadingBots((prev) => ({ ...prev, [botId]: true }));
      setError(null);

      // Atualiza o campo enabled
      const response = await axios.put(`${API_BASE_URL}/api/configs/${botId}`, {
        strategyName: config.strategyName || "DEFAULT",
        config: {
          enabled: newEnabledStatus,
        },
      });

      if (response.data.success) {
        // Se habilitando, inicia o bot automaticamente
        if (newEnabledStatus) {
          try {
            await axios.post(`${API_BASE_URL}/api/bot/start`, {
              botId: parseInt(botId),
            });
          } catch (startError: any) {
            // Se não conseguir iniciar, não é erro crítico
            console.warn(
              "Bot habilitado mas não conseguiu iniciar:",
              startError.response?.data?.error || startError.message
            );
          }
        } else {
          // Se desabilitando, para o bot automaticamente
          try {
            await axios.post(`${API_BASE_URL}/api/bot/stop`, {
              botId: parseInt(botId),
            });
          } catch (stopError: any) {
            // Se não conseguir parar, não é erro crítico
            console.warn(
              "Bot desabilitado mas não conseguiu parar:",
              stopError.response?.data?.error || stopError.message
            );
          }
        }

        // Recarregar lista de bots
        await fetchBots();
        // alert(`Bot "${config.botName}" ${action} com sucesso!`); // Removido conforme solicitação
      } else {
        setError(response.data.error || `Erro ao ${action} bot`);
      }
    } catch (error: any) {
      console.error(`Erro ao ${action} bot:`, error);
      setError(
        error.response?.data?.error || `Erro ao ${action} bot. Tente novamente.`
      );
    } finally {
      setLoadingBots((prev) => ({ ...prev, [botId]: false }));
    }
  };

  return (
    <div className="w-full px-8 sm:px-12 lg:px-16 pt-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">
            Trading Bot Dashboard
          </h1>
          <p className="text-muted-foreground">
            Gerencie seus bots de trading da Backpack Exchange
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle size="sm" variant="outline" />
        </div>
      </div>

      {/* Mensagens de status */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg dark:bg-red-900/20 dark:border-red-800">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0">
              <svg
                className="w-5 h-5 text-red-600 dark:text-red-400"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">
                Erro
              </h3>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                {error}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchBots}
                className="mt-2"
              >
                Tentar Novamente
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Aviso sobre funcionalidades */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg dark:bg-blue-900/20 dark:border-blue-800">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0">
            <svg
              className="w-5 h-5 text-blue-600 dark:text-blue-400"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-medium text-blue-800 dark:text-blue-200">
              Sistema Pronto para Uso
            </h3>
            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
              Interface completa e pronta. O backend será implementado em breve
              para salvar e gerenciar seus bots.
            </p>
          </div>
        </div>
      </div>

      {/* Botão para criar bot */}
      <div className="mb-6 flex justify-end gap-4">
        <Button
          onClick={handleCreateBot}
          className="flex items-center gap-2"
          size="lg"
          disabled={creating}
        >
          <Plus className="h-5 w-5" />
          {creating ? "Criando..." : "Criar Bot"}
        </Button>
      </div>

      {/* Lista de bots */}
      {loading ? (
        <div className="text-center py-12">
          <div className="max-w-md mx-auto">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
            <h3 className="text-lg font-medium mb-2">Carregando bots...</h3>
            <p className="text-muted-foreground">
              Conectando com o servidor para carregar seus bots.
            </p>
          </div>
        </div>
      ) : bots.length === 0 ? (
        <div className="text-center py-12">
          <div className="max-w-md mx-auto">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
              <Bot className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium mb-2">Nenhum bot criado</h3>
            <p className="text-muted-foreground">
              Clique em "Criar Bot" para configurar seu primeiro bot de trading.
            </p>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-[2400px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-4 gap-y-6">
            {bots.map((bot) => {
              // Extrair configuração do bot (pode estar em bot.config ou diretamente em bot)
              const config = (bot as any).config || bot;
              const isEnabled = config.enabled === true;

              return (
                <div
                  key={bot.id || (config as any).id}
                  className="border rounded-lg p-4 bg-card text-card-foreground shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-medium">
                        {config.botName || "Bot sem nome"}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {isEnabled ? "Ativo" : "Inativo"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-3 h-3 rounded-full ${
                          isEnabled ? "bg-green-500" : "bg-gray-400"
                        }`}
                      ></div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleToggleEnabled(
                            (bot.id || (config as any).id || "").toString(),
                            !isEnabled
                          )
                        }
                        disabled={
                          loadingBots[
                            (bot.id || (config as any).id || "").toString()
                          ]
                        }
                        className={`h-6 px-2 text-xs ${
                          isEnabled
                            ? "bg-green-50 text-green-700 border-green-200 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600"
                        }`}
                      >
                        {loadingBots[
                          (bot.id || (config as any).id || "").toString()
                        ] ? (
                          <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-current"></div>
                        ) : isEnabled ? (
                          "Habilitado"
                        ) : (
                          "Desabilitado"
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Capital:</span>
                      <span>{config.capitalPercentage || 0}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Timeframe:</span>
                      <span>{config.timeframe || "1m"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Stop Loss:</span>
                      <span>
                        {config.stopLossPercentage ||
                          config.maxNegativePnlStopPct ||
                          0}
                        %
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Take Profit:
                      </span>
                      <span>
                        {config.takeProfitPercentage ||
                          config.minProfitPercentage ||
                          0}
                        %
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Max Ordens:</span>
                      <span>{config.maxOpenOrders || 5}</span>
                    </div>
                    {config.authorizedTokens &&
                      config.authorizedTokens.length > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Tokens:</span>
                          <span>{config.authorizedTokens.length}</span>
                        </div>
                      )}
                  </div>

                  {/* Tokens Ativos */}
                  {config.authorizedTokens &&
                    config.authorizedTokens.length > 0 && (
                      <div className="mt-3 pt-3 border-t">
                        <div className="text-xs font-medium mb-2 text-muted-foreground">
                          Tokens Ativos
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {config.authorizedTokens
                            .slice(0, 4)
                            .map((token: string, index: number) => {
                              // Cores alternadas para diferentes tokens
                              const colorClasses = [
                                "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-700",
                                "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700",
                                "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-700",
                                "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-700",
                                "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-700",
                                "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-900/30 dark:text-pink-300 dark:border-pink-700",
                              ];
                              const colorClass =
                                colorClasses[index % colorClasses.length];

                              // Extrai apenas a parte do token antes do underscore (se houver) e limita a 4 caracteres
                              const baseToken = token.split("_")[0];
                              const truncatedToken =
                                baseToken.length > 4
                                  ? baseToken.substring(0, 4)
                                  : baseToken;

                              return (
                                <span
                                  key={token}
                                  className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border ${colorClass}`}
                                >
                                  {truncatedToken}
                                </span>
                              );
                            })}
                          {config.authorizedTokens.length > 4 && (
                            <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600">
                              +{config.authorizedTokens.length - 4}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                  <div className="mt-4 pt-3 border-t">
                    <div className="flex justify-between items-center">
                      <p className="text-xs text-muted-foreground">
                        ID: {bot.id || (config as any).id || "N/A"}
                      </p>
                      <div className="flex gap-1 flex-wrap">
                        {/* Botão de Log */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedLogBot(bot);
                            setShowLogModal(true);
                          }}
                          disabled={
                            loadingBots[
                              (bot.id || (config as any).id || "").toString()
                            ]
                          }
                          className="h-6 px-2 text-xs flex items-center gap-1"
                        >
                          <FileText className="h-3 w-3" />
                          Log
                        </Button>

                        {/* Botão de Editar */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleEditBot(
                              (bot.id || (config as any).id || "").toString()
                            )
                          }
                          disabled={
                            loadingBots[
                              (bot.id || (config as any).id || "").toString()
                            ]
                          }
                          className="h-6 px-2 text-xs flex items-center gap-1"
                        >
                          <Edit className="h-3 w-3" />
                          Editar
                        </Button>

                        {/* Botão de Excluir */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleDeleteBot(
                              (bot.id || (config as any).id || "").toString()
                            )
                          }
                          disabled={
                            loadingBots[
                              (bot.id || (config as any).id || "").toString()
                            ]
                          }
                          className="h-6 px-2 text-xs flex items-center gap-1 text-red-600 hover:text-red-700 hover:border-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                          Excluir
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de configuração */}
      <ConfigModal
        isOpen={showConfigModal}
        onClose={handleConfigModalClose}
        onSave={handleConfigSave}
        isCreating={creating}
        editingBot={editingBot}
      />

      {/* Modal de Logs */}
      {selectedLogBot && (
        <LogModal
          botId={(selectedLogBot as any).id || 0}
          tokens={
            (selectedLogBot as any).config?.authorizedTokens ||
            (selectedLogBot as any).authorizedTokens ||
            []
          }
          isOpen={showLogModal}
          onClose={() => {
            setShowLogModal(false);
            setSelectedLogBot(null);
          }}
        />
      )}
    </div>
  );
};
