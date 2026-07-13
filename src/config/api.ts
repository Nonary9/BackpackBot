// Configuração da API
export const API_CONFIG = {
  // URL base da API - ajuste conforme necessário
  BASE_URL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3001",

  // Endpoints
  ENDPOINTS: {
    VALIDATE_CREDENTIALS: "/api/validate-credentials",
    AVAILABLE_TOKENS: "/api/tokens/available",
  },
};

// Função para fazer requests para a API
export const apiRequest = async (endpoint: string, data: any) => {
  const response = await fetch(`${API_CONFIG.BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  return response.json();
};
