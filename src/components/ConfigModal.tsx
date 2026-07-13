import React, { useState, useEffect } from "react";
import { X, Bot } from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { PasswordInput } from "./ui/password-input";
import { Label } from "./ui/label";
import axios from "axios";
import { API_CONFIG } from "../config/api";

interface BotConfig {
  botName: string;
  apiKey: string;
  apiSecret: string;
  capitalPercentage: number;
  timeframe: string;
  stopLossPercentage: number;
  takeProfitPercentage: number;
  maxOpenOrders: number;
  authorizedTokens: string[];
  // Configurações de Validação de Sinais
  enableEma9_21Signals?: boolean;
  enableEma200TrendSignals?: boolean;
  // Configuração de Confluência
  enableConfluenceMode?: boolean;
  minConfluences?: number;
  // Configuração de Trailing Stop
  enableTrailingStop?: boolean;
  trailingStopActivationPercent?: number;
  trailingStopCallbackPercent?: number;
}

interface Token {
  symbol: string;
  baseSymbol: string;
  quoteSymbol: string;
  marketType: string;
  orderBookState: string;
  status: string;
  priceChangePercent24h?: string;
}

interface ConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: BotConfig) => void;
  isCreating?: boolean;
  editingBot?: BotConfig | null;
}

export const ConfigModal: React.FC<ConfigModalProps> = ({
  isOpen,
  onClose,
  onSave,
  isCreating = false,
  editingBot = null,
}) => {
  const [config, setConfig] = useState<BotConfig>({
    botName: "",
    apiKey: "",
    apiSecret: "",
    capitalPercentage: 20,
    timeframe: "30m",
    stopLossPercentage: 10,
    takeProfitPercentage: 15,
    maxOpenOrders: 5,
    authorizedTokens: [],
    // Configurações de Validação (default: true para manter compatibilidade)
    enableEma9_21Signals: true,
    enableEma200TrendSignals: true,
    // Configuração de Confluência
    enableConfluenceMode: false,
    minConfluences: 2,
    // Configuração de Trailing Stop
    enableTrailingStop: false,
    trailingStopActivationPercent: 0.5,
    trailingStopCallbackPercent: 0.3,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Estados para validação de API Keys
  const [testingApiKeys, setTestingApiKeys] = useState(false);
  const [apiKeysTestResult, setApiKeysTestResult] = useState<{
    success: boolean;
    message: string;
    hasLink?: boolean;
  } | null>(null);

  // Estados para tokens
  const [availableTokens, setAvailableTokens] = useState<Token[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [tokenSearchTerm, setTokenSearchTerm] = useState("");

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!config.botName.trim()) {
      newErrors.botName = "Nome do bot é obrigatório";
    }

    if (!config.apiKey.trim()) {
      newErrors.apiKey = "API Key é obrigatória";
    }

    if (!config.apiSecret.trim()) {
      newErrors.apiSecret = "API Secret é obrigatório";
    }

    if (config.capitalPercentage <= 0 || config.capitalPercentage > 100) {
      newErrors.capitalPercentage = "Capital deve estar entre 1% e 100%";
    }

    if (config.stopLossPercentage <= 0) {
      newErrors.stopLossPercentage = "Stop Loss deve ser maior que 0%";
    }

    if (config.takeProfitPercentage <= 0) {
      newErrors.takeProfitPercentage = "Take Profit deve ser maior que 0%";
    }

    if (config.maxOpenOrders <= 0 || config.maxOpenOrders > 50) {
      newErrors.maxOpenOrders = "Máxima de ordens deve estar entre 1 e 50";
    }

    if (config.authorizedTokens.length === 0) {
      newErrors.authorizedTokens =
        "Selecione pelo menos 1 token para o bot operar";
    }

    // Validar se pelo menos um sinal de entrada está selecionado
    const hasSignalSelected =
      config.enableEma9_21Signals || config.enableEma200TrendSignals;
    if (!hasSignalSelected) {
      newErrors.signals =
        "Selecione pelo menos 1 sinal de entrada para o bot operar";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (validateForm()) {
      onSave(config);
      setConfig({
        botName: "",
        apiKey: "",
        apiSecret: "",
        capitalPercentage: 20,
        timeframe: "30m",
        stopLossPercentage: 10,
        takeProfitPercentage: 15,
        maxOpenOrders: 5,
        authorizedTokens: [],
        enableTrailingStop: false,
        trailingStopActivationPercent: 0.5,
        trailingStopCallbackPercent: 0.3,
      });
      setErrors({});
    }
  };

  const handleInputChange = (
    field: keyof BotConfig,
    value: string | number | boolean
  ) => {
    setConfig((prev) => ({ ...prev, [field]: value }));

    // Limpa erro do campo quando usuário começa a digitar
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }

    // Limpa erro de sinais quando usuário seleciona um sinal
    if (
      (field === "enableEma9_21Signals" ||
        field === "enableEma200TrendSignals") &&
      value === true &&
      errors.signals
    ) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.signals;
        return newErrors;
      });
    }
  };

  // Função para carregar tokens disponíveis
  const fetchAvailableTokens = async () => {
    try {
      setLoadingTokens(true);
      const response = await axios.get(
        `${API_CONFIG.BASE_URL}${API_CONFIG.ENDPOINTS.AVAILABLE_TOKENS}`
      );

      if (response.data.success) {
        setAvailableTokens(response.data.tokens);
      }
    } catch (error) {
      console.error("Erro ao carregar tokens:", error);
    } finally {
      setLoadingTokens(false);
    }
  };

  // Função para adicionar token à lista de autorizados
  const addTokenToAuthorized = (symbol: string) => {
    if (!config.authorizedTokens.includes(symbol)) {
      setConfig((prev) => ({
        ...prev,
        authorizedTokens: [...prev.authorizedTokens, symbol],
      }));
    }
  };

  // Função para remover token da lista de autorizados
  const removeTokenFromAuthorized = (symbol: string) => {
    setConfig((prev) => ({
      ...prev,
      authorizedTokens: prev.authorizedTokens.filter(
        (token) => token !== symbol
      ),
    }));
  };

  // Filtrar tokens baseado no termo de busca
  const filteredTokens = availableTokens.filter(
    (token) =>
      token.symbol?.toLowerCase().includes(tokenSearchTerm.toLowerCase()) ||
      token.baseSymbol?.toLowerCase().includes(tokenSearchTerm.toLowerCase())
  );

  // Carregar tokens quando o modal abrir
  useEffect(() => {
    if (isOpen) {
      fetchAvailableTokens();
    }
  }, [isOpen]);

  // Carregar dados do bot quando estiver em modo de edição
  useEffect(() => {
    if (isOpen && editingBot) {
      console.log("📝 [ConfigModal] Carregando bot para edição:", {
        enableTrailingStop: editingBot.enableTrailingStop,
        trailingStopActivationPercent: editingBot.trailingStopActivationPercent,
        trailingStopCallbackPercent: editingBot.trailingStopCallbackPercent,
      });

      setConfig({
        botName: editingBot.botName || "",
        apiKey: editingBot.apiKey || "",
        apiSecret: editingBot.apiSecret || "",
        capitalPercentage: editingBot.capitalPercentage || 20,
        timeframe: editingBot.timeframe || "1m",
        stopLossPercentage: editingBot.stopLossPercentage || 5,
        takeProfitPercentage: editingBot.takeProfitPercentage || 10,
        maxOpenOrders: editingBot.maxOpenOrders || 5,
        authorizedTokens: editingBot.authorizedTokens || [],
        enableEma9_21Signals: editingBot.enableEma9_21Signals ?? false,
        enableEma200TrendSignals: editingBot.enableEma200TrendSignals ?? false,
        enableConfluenceMode: editingBot.enableConfluenceMode ?? false,
        minConfluences: editingBot.minConfluences ?? 2,
        enableTrailingStop: editingBot.enableTrailingStop ?? false,
        trailingStopActivationPercent:
          editingBot.trailingStopActivationPercent ?? 0.5,
        trailingStopCallbackPercent:
          editingBot.trailingStopCallbackPercent ?? 0.3,
      });
    } else if (isOpen && !editingBot) {
      // Reset para valores padrão quando criando novo bot
      setConfig({
        botName: "",
        apiKey: "",
        apiSecret: "",
        capitalPercentage: 20,
        timeframe: "1m",
        stopLossPercentage: 5,
        takeProfitPercentage: 10,
        maxOpenOrders: 5,
        authorizedTokens: [],
        enableEma9_21Signals: false,
        enableEma200TrendSignals: false,
        enableConfluenceMode: false,
        minConfluences: 2,
        enableTrailingStop: false,
        trailingStopActivationPercent: 0.5,
        trailingStopCallbackPercent: 0.3,
      });
    }
  }, [isOpen, editingBot]);

  const validateKeyFormat = (apiKey: string, apiSecret: string) => {
    const issues: string[] = [];

    // Verificar se são base64 válidos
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

  const handleTestApiKeys = async () => {
    if (!config.apiKey || !config.apiSecret) {
      setApiKeysTestResult({
        success: false,
        message: "Por favor, preencha tanto a API Key quanto a API Secret.",
        hasLink: false,
      });
      return;
    }

    // Validar formato das chaves primeiro
    const formatIssues = validateKeyFormat(config.apiKey, config.apiSecret);
    if (formatIssues.length > 0) {
      setApiKeysTestResult({
        success: false,
        message: `❌ Formato inválido: ${formatIssues.join(", ")}`,
        hasLink: true,
      });
      return;
    }

    setTestingApiKeys(true);
    setApiKeysTestResult(null);

    try {
      const response = await axios.post(
        `${API_CONFIG.BASE_URL}${API_CONFIG.ENDPOINTS.VALIDATE_CREDENTIALS}`,
        {
          apiKey: config.apiKey,
          apiSecret: config.apiSecret,
        }
      );

      if (response.data.success) {
        setApiKeysTestResult({
          success: true,
          message:
            "✅ API Keys válidas! Suas credenciais estão funcionando corretamente.",
          hasLink: false,
        });
      } else {
        setApiKeysTestResult({
          success: false,
          message: `❌ API Keys inválidas: ${
            response.data.error || response.data.message
          }`,
          hasLink: true,
        });
      }
    } catch (error: any) {
      let errorMessage = "Erro desconhecido";

      if (
        error.code === "ECONNREFUSED" ||
        error.message.includes("Network Error")
      ) {
        errorMessage =
          "Backend não está rodando. Certifique-se de que o servidor está ativo na porta 3001.";
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }

      setApiKeysTestResult({
        success: false,
        message: `❌ Erro ao testar API Keys: ${errorMessage}`,
        hasLink: true,
      });
    } finally {
      setTestingApiKeys(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div className="flex items-center gap-2">
            <Bot className="h-6 w-6 text-primary" />
            <CardTitle>
              {editingBot ? "Editar Bot" : "Configurar Novo Bot"}
            </CardTitle>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Informações Básicas */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Informações Básicas</h3>

              <div className="space-y-2">
                <Label htmlFor="botName">Nome do Bot</Label>
                <Input
                  id="botName"
                  placeholder="Ex: Meu Bot de Trading"
                  value={config.botName}
                  onChange={(e) => handleInputChange("botName", e.target.value)}
                  className={errors.botName ? "border-destructive" : ""}
                />
                {errors.botName && (
                  <p className="text-sm text-destructive">{errors.botName}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="apiKey">API Key (Backpack)</Label>
                <PasswordInput
                  id="apiKey"
                  placeholder="Sua API Key da Backpack"
                  value={config.apiKey}
                  onChange={(e) => handleInputChange("apiKey", e.target.value)}
                  className={errors.apiKey ? "border-destructive" : ""}
                />
                {errors.apiKey && (
                  <p className="text-sm text-destructive">{errors.apiKey}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="apiSecret">API Secret (Backpack)</Label>
                <PasswordInput
                  id="apiSecret"
                  placeholder="Seu API Secret da Backpack"
                  value={config.apiSecret}
                  onChange={(e) =>
                    handleInputChange("apiSecret", e.target.value)
                  }
                  className={errors.apiSecret ? "border-destructive" : ""}
                />
                {errors.apiSecret && (
                  <p className="text-sm text-destructive">{errors.apiSecret}</p>
                )}
              </div>

              {/* Botão de Validação de API Keys */}
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestApiKeys}
                  disabled={testingApiKeys}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 border-blue-600"
                >
                  {testingApiKeys ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Testando API Keys...
                    </>
                  ) : (
                    "🔑 Testar API Keys"
                  )}
                </Button>

                {/* Resultado da Validação */}
                {apiKeysTestResult && (
                  <div
                    className={`p-3 rounded-lg border ${
                      apiKeysTestResult.success
                        ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800"
                        : "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800"
                    }`}
                  >
                    <p
                      className={`text-sm ${
                        apiKeysTestResult.success
                          ? "text-green-700 dark:text-green-300"
                          : "text-red-700 dark:text-red-300"
                      }`}
                    >
                      {apiKeysTestResult.message}
                      {apiKeysTestResult.hasLink && (
                        <span className="block mt-2">
                          <a
                            href="https://backpack.exchange/portfolio/settings/api-keys"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 underline"
                          >
                            Clique aqui
                          </a>{" "}
                          para verificar suas API Keys na Backpack Exchange.
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Tokens Autorizados */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Tokens Autorizados</h3>

              <div className="space-y-2">
                <Label htmlFor="tokenSearch">Buscar Tokens</Label>
                <Input
                  id="tokenSearch"
                  type="text"
                  placeholder="Digite para buscar tokens (ex: BTC, ETH, SOL)..."
                  value={tokenSearchTerm}
                  onChange={(e) => setTokenSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>

              {/* Status de carregamento */}
              {loadingTokens && (
                <div className="flex items-center gap-2 text-sm text-blue-600">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                  Carregando tokens disponíveis...
                </div>
              )}

              {/* Lista de tokens disponíveis */}
              {!loadingTokens && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {filteredTokens.length} tokens encontrados
                    </span>
                    <span
                      className={`font-medium ${
                        config.authorizedTokens.length === 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-green-600 dark:text-green-400"
                      }`}
                    >
                      {config.authorizedTokens.length} selecionados
                      {config.authorizedTokens.length === 0 && " (mínimo 1)"}
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto border rounded-lg p-2 space-y-1">
                    {filteredTokens.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        Nenhum token encontrado
                      </p>
                    ) : (
                      filteredTokens
                        .map((token) => {
                          // Verificar se o token tem as propriedades necessárias
                          if (!token.symbol || !token.baseSymbol) {
                            return null; // Pular tokens inválidos
                          }

                          const isSelected = config.authorizedTokens.includes(
                            token.symbol
                          );
                          const changePercent = parseFloat(
                            token.priceChangePercent24h || "0"
                          );
                          const changeColor =
                            changePercent > 0
                              ? "text-green-600 dark:text-green-400"
                              : changePercent < 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-muted-foreground";

                          return (
                            <div
                              key={token.symbol}
                              className={`p-3 rounded-lg cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-blue-50 border border-blue-200 dark:bg-blue-950/20 dark:border-blue-800"
                                  : "hover:bg-gray-50 dark:hover:bg-gray-800"
                              }`}
                              onClick={() =>
                                isSelected
                                  ? removeTokenFromAuthorized(token.symbol)
                                  : addTokenToAuthorized(token.symbol)
                              }
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-3 h-3 rounded-full border-2 ${
                                    isSelected
                                      ? "bg-blue-500 border-blue-500"
                                      : "border-gray-300"
                                  }`}
                                />
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-sm">
                                      {token.baseSymbol}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      {token.marketType}
                                    </span>
                                    {token.priceChangePercent24h && (
                                      <span
                                        className={`text-xs ${changeColor}`}
                                      >
                                        {parseFloat(
                                          token.priceChangePercent24h
                                        ).toFixed(2)}
                                        %
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {isSelected
                                      ? "✓ Selecionado"
                                      : "Clique para selecionar"}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })
                        .filter(Boolean) // Remover tokens inválidos (null)
                    )}
                  </div>
                </div>
              )}

              {/* Tokens selecionados */}
              {config.authorizedTokens.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Tokens Selecionados:
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {config.authorizedTokens.map((token) => (
                      <div
                        key={token}
                        className="flex items-center gap-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 px-2 py-1 rounded-full text-xs"
                      >
                        <span>{token.replace("_USDC_PERP", "")}-PERP</span>
                        <button
                          type="button"
                          onClick={() => removeTokenFromAuthorized(token)}
                          className="ml-1 hover:text-blue-600 dark:hover:text-blue-300"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mensagem informativa */}
              {config.authorizedTokens.length === 0 && (
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg dark:bg-yellow-950/20 dark:border-yellow-800">
                  <p className="text-sm text-yellow-700 dark:text-yellow-300">
                    <strong>⚠️ Selecione tokens:</strong> Você deve selecionar
                    pelo menos 1 token para que o bot possa operar.
                  </p>
                </div>
              )}

              {/* Exibição de erro */}
              {errors.authorizedTokens && (
                <p className="text-sm text-destructive">
                  {errors.authorizedTokens}
                </p>
              )}
            </div>

            {/* Configurações de Validação */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">
                Configurações de Validação
              </h3>
              <div className="text-sm text-muted-foreground mb-4">
                Configure quais validações o bot deve usar para filtrar sinais.
                Por padrão, todas estão habilitadas para máxima segurança.
              </div>

              {/* Sinais de Entrada */}
              <div className="border rounded-lg p-4">
                <h4 className="font-medium mb-3">Sinais de Entrada</h4>
                <p className="text-xs text-muted-foreground mb-4 bg-blue-50 p-2 rounded">
                  ℹ️ <strong>Estratégias Personalizadas:</strong> Selecione
                  quais sinais de entrada o bot deve usar para identificar
                  oportunidades de trading.
                </p>
                <div className="space-y-3">
                  {/* EMA 9/21 */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Label
                          htmlFor="enableEma9_21Signals"
                          className="font-medium"
                        >
                          📈 Sinais EMA 9/21
                        </Label>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        🎯 Cruzamento de médias móveis exponenciais - Detecta
                        mudanças de tendência de curto prazo
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="enableEma9_21Signals"
                        checked={config.enableEma9_21Signals}
                        onChange={(e) =>
                          handleInputChange(
                            "enableEma9_21Signals",
                            e.target.checked
                          )
                        }
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 focus:ring-2 focus:ring-offset-2 transition-colors"
                      />
                    </div>
                  </div>

                  {/* Tendência EMA 200 */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Label
                          htmlFor="enableEma200TrendSignals"
                          className="font-medium"
                        >
                          🏔️ Tendência EMA 200
                        </Label>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        🌊 Confirmação de tendência de longo prazo - Só opera
                        quando preço está acima/abaixo da EMA 200
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="enableEma200TrendSignals"
                        checked={config.enableEma200TrendSignals}
                        onChange={(e) =>
                          handleInputChange(
                            "enableEma200TrendSignals",
                            e.target.checked
                          )
                        }
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 focus:ring-2 focus:ring-offset-2 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Exibição de erro para sinais */}
                {errors.signals && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg dark:bg-red-950/20 dark:border-red-800">
                    <p className="text-sm text-red-700 dark:text-red-300">
                      <strong>❌ Erro:</strong> {errors.signals}
                    </p>
                  </div>
                )}
              </div>

              {/* Confluência de Sinais */}
              <div className="border-2 border-yellow-300 bg-gradient-to-r from-yellow-50 to-orange-50 rounded-lg p-4 shadow-md">
                <div className="flex items-center gap-2 mb-3">
                  <div className="bg-yellow-500 text-white rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold">
                    ⚡
                  </div>
                  <h4 className="font-bold text-lg text-gray-800">
                    Confluência de Sinais
                  </h4>
                  <span className="bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded-full">
                    NOVO!
                  </span>
                </div>

                <div className="bg-white rounded-md p-3 mb-4 border border-yellow-200">
                  <p className="text-sm text-gray-700 mb-2">
                    <strong>🚀 Revolucione seu trading!</strong> Ao invés de
                    usar apenas 1 indicador por vez, a confluência combina
                    múltiplos indicadores para sinais mais precisos e seguros.
                  </p>
                  <p className="text-xs text-gray-600">
                    💡 <strong>Exemplo:</strong> Momentum + RSI concordando =
                    Sinal muito mais confiável que apenas Momentum sozinho
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Toggle Principal */}
                  <div className="flex items-center justify-between p-3 bg-white rounded-md border border-gray-200">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Label
                          htmlFor="enableConfluenceMode"
                          className="font-medium text-gray-800"
                        >
                          🎯 Habilitar Confluência de Sinais
                        </Label>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
                        {config.enableConfluenceMode
                          ? "✅ Ativo - Exige concordância entre indicadores"
                          : "❌ Desativo - Usa prioridade individual (padrão atual)"}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="enableConfluenceMode"
                        checked={config.enableConfluenceMode}
                        onChange={(e) =>
                          handleInputChange(
                            "enableConfluenceMode",
                            e.target.checked
                          )
                        }
                        className="w-5 h-5 rounded border-gray-300 text-yellow-600 focus:ring-yellow-500 focus:ring-2 focus:ring-offset-2 transition-colors"
                      />
                    </div>
                  </div>

                  {/* Configuração do Mínimo de Confluências */}
                  {config.enableConfluenceMode && (
                    <div className="p-3 bg-white rounded-md border border-gray-200 ml-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Label
                          htmlFor="minConfluences"
                          className="font-medium text-gray-700"
                        >
                          📊 Mínimo de Indicadores Concordando
                        </Label>
                      </div>
                      <div className="flex items-center gap-4">
                        <input
                          type="range"
                          id="minConfluences"
                          min="2"
                          max="5"
                          step="1"
                          value={config.minConfluences}
                          onChange={(e) =>
                            handleInputChange(
                              "minConfluences",
                              parseInt(e.target.value)
                            )
                          }
                          className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider-thumb"
                        />
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-lg font-bold text-yellow-600">
                            {config.minConfluences}
                          </span>
                          <span className="text-sm text-gray-600">
                            {config.minConfluences === 2 && "Balanceado"}
                            {config.minConfluences === 3 && "Conservador"}
                            {config.minConfluences === 4 && "Muito Seguro"}
                            {config.minConfluences === 5 && "Ultra Seguro"}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-gray-600 mt-2">
                        ⚖️ Quanto maior o número, mais seguros mas menos
                        frequentes serão os sinais
                      </p>
                    </div>
                  )}

                  {!config.enableConfluenceMode && (
                    <div className="p-3 bg-gray-50 rounded-md border border-gray-200 ml-4">
                      <p className="text-sm text-gray-600">
                        💡 <strong>Dica:</strong> Habilite a confluência para
                        sinais mais seguros. O sistema atual usa prioridade:
                        primeiro indicador que der sinal é executado.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Configurações de Trading */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">Configurações de Trading</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="capitalPercentage">
                    Capital por Trade (%)
                  </Label>

                  {/* Input numérico com botões +/- */}
                  <div className="relative">
                    <div className="flex items-center border border-input rounded-md bg-background">
                      <button
                        type="button"
                        onClick={() => {
                          const currentValue =
                            parseFloat(String(config.capitalPercentage)) || 20;
                          const newValue = Math.max(1, currentValue - 1);
                          handleInputChange("capitalPercentage", newValue);
                        }}
                        className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        -
                      </button>
                      <Input
                        id="capitalPercentage"
                        type="text"
                        value={config.capitalPercentage}
                        onChange={(e) =>
                          handleInputChange(
                            "capitalPercentage",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className={`border-0 text-center focus-visible:ring-0 ${
                          errors.capitalPercentage ? "text-red-500" : ""
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const currentValue =
                            parseFloat(String(config.capitalPercentage)) || 20;
                          const newValue = Math.min(100, currentValue + 1);
                          handleInputChange("capitalPercentage", newValue);
                        }}
                        className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Slider */}
                  <div className="space-y-2">
                    <div className="relative">
                      <input
                        type="range"
                        min="1"
                        max="100"
                        value={
                          parseFloat(String(config.capitalPercentage)) || 20
                        }
                        onChange={(e) =>
                          handleInputChange(
                            "capitalPercentage",
                            parseInt(e.target.value)
                          )
                        }
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer capital-slider"
                        style={{
                          background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${
                            (((parseFloat(String(config.capitalPercentage)) ||
                              20) -
                              1) /
                              99) *
                            100
                          }%, #e5e7eb ${
                            (((parseFloat(String(config.capitalPercentage)) ||
                              20) -
                              1) /
                              99) *
                            100
                          }%, #e5e7eb 100%)`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>1%</span>
                      <span>100%</span>
                    </div>
                  </div>

                  {errors.capitalPercentage && (
                    <p className="text-sm text-destructive">
                      {errors.capitalPercentage}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="timeframe">Timeframe</Label>
                  <select
                    id="timeframe"
                    value={config.timeframe}
                    onChange={(e) =>
                      handleInputChange("timeframe", e.target.value)
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <option value="1m">1 minuto</option>
                    <option value="5m">5 minutos</option>
                    <option value="15m">15 minutos</option>
                    <option value="30m">30 minutos</option>
                    <option value="1h">1 hora</option>
                    <option value="4h">4 horas</option>
                    <option value="1d">1 dia</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="stopLossPercentage">Stop Loss (%)</Label>
                  <Input
                    id="stopLossPercentage"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="10"
                    value={config.stopLossPercentage}
                    onChange={(e) =>
                      handleInputChange(
                        "stopLossPercentage",
                        Number(e.target.value)
                      )
                    }
                    className={
                      errors.stopLossPercentage ? "border-destructive" : ""
                    }
                  />
                  {errors.stopLossPercentage && (
                    <p className="text-sm text-destructive">
                      {errors.stopLossPercentage}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="takeProfitPercentage">Take Profit (%)</Label>
                  <Input
                    id="takeProfitPercentage"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="15"
                    value={config.takeProfitPercentage}
                    onChange={(e) =>
                      handleInputChange(
                        "takeProfitPercentage",
                        Number(e.target.value)
                      )
                    }
                    className={
                      errors.takeProfitPercentage ? "border-destructive" : ""
                    }
                  />
                  {errors.takeProfitPercentage && (
                    <p className="text-sm text-destructive">
                      {errors.takeProfitPercentage}
                    </p>
                  )}
                </div>
              </div>

              {/* Trailing Stop Configuration */}
              <div className="space-y-4 rounded-lg border border-border/50 bg-muted/30 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">Trailing Stop</h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      Stop Loss dinâmico que acompanha o preço em movimentos
                      favoráveis
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={config.enableTrailingStop}
                      onChange={(e) =>
                        handleInputChange(
                          "enableTrailingStop",
                          e.target.checked
                        )
                      }
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {config.enableTrailingStop && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="trailingStopActivationPercent">
                        Ativação (%)
                      </Label>
                      <Input
                        id="trailingStopActivationPercent"
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="0.5"
                        value={config.trailingStopActivationPercent}
                        onChange={(e) =>
                          handleInputChange(
                            "trailingStopActivationPercent",
                            Number(e.target.value)
                          )
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Lucro mínimo para ativar o trailing
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="trailingStopCallbackPercent">
                        Callback (%)
                      </Label>
                      <Input
                        id="trailingStopCallbackPercent"
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="0.3"
                        value={config.trailingStopCallbackPercent}
                        onChange={(e) =>
                          handleInputChange(
                            "trailingStopCallbackPercent",
                            Number(e.target.value)
                          )
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Retração permitida antes de fechar
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="maxOpenOrders">Máxima de Ordens Ativas</Label>
                  <Input
                    id="maxOpenOrders"
                    type="number"
                    min="1"
                    max="50"
                    placeholder="Ex: 5"
                    value={config.maxOpenOrders}
                    onChange={(e) =>
                      handleInputChange(
                        "maxOpenOrders",
                        parseInt(e.target.value) || 0
                      )
                    }
                    className={errors.maxOpenOrders ? "border-destructive" : ""}
                  />
                  {errors.maxOpenOrders && (
                    <p className="text-sm text-destructive">
                      {errors.maxOpenOrders}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Botões */}
            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isCreating}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating
                  ? editingBot
                    ? "Salvando..."
                    : "Criando..."
                  : editingBot
                  ? "Salvar Alterações"
                  : "Criar Bot"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
