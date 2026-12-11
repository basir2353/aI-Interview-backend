/**
 * Single LLM provider export. Set LLM_PROVIDER=ollama|openrouter|groq.
 * Defaults: GROQ_API_KEY → groq, else OPENROUTER_API_KEY → openrouter, else ollama.
 */
import type { ILLMService, LLMMessage, LLMOptions, LLMResponse } from './types';
import { config } from '../../config';
import { OpenRouterLLMService } from './OpenRouterLLMService';
import { GroqLLMService } from './GroqLLMService';
import { OllamaLLMService } from './OllamaLLMService';

let instance: ILLMService | null = null;

export function getLLMService(): ILLMService {
  if (!instance) {
    if (config.ai.llmProvider === 'groq') {
      instance = new GroqLLMService();
    } else if (config.ai.llmProvider === 'openrouter') {
      instance = new OpenRouterLLMService();
    } else {
      instance = new OllamaLLMService();
    }
  }
  return instance;
}

export type { ILLMService, LLMMessage, LLMOptions, LLMResponse } from './types';
