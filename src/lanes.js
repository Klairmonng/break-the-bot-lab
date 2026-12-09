import { createAnthropicLlm, createMockLlm, createOpenAiCompatibleLlm } from "./llm.js";

const DEFAULT_CLIENTS = { openai: createOpenAiCompatibleLlm, anthropic: createAnthropicLlm, mock: createMockLlm };

// One lane per configured AI provider, for the provider pool. Shared by the server and the load test,
// so a load test always exercises exactly what `npm start` would use.
export function createLanes(config, clients = DEFAULT_CLIENTS) {
  if (config.mock) return [{ id: 1, label: "mock", llm: clients.mock(), botModel: "mock", judgeModel: "mock", rpm: 600 }];
  return config.providers.map(({ id, label, baseUrl, apiKey, botModel, judgeModel, rpm }) => ({
    id,
    label,
    llm: config.provider === "anthropic" ? clients.anthropic() : clients.openai({ baseUrl, apiKey }),
    botModel,
    judgeModel,
    rpm,
  }));
}
