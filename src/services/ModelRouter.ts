import { useStore } from '../store/useStore';

export interface ModelConfig {
  id: string;
  provider: 'openrouter' | 'google';
  endpoint: string;
  params: Record<string, any>;
}

export class ModelRouter {
  private static OPENROUTER_MODELS = [
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'openrouter/free',
    'nemotron-3-nano-omni:free'
  ];

  private static GOOGLE_MODELS = [
    'gemma-4-31b-it'
  ];

  public static async checkHardwareCapabilities() {
    const hasWebGPU = !!navigator.gpu;
    const deviceMemory = (navigator as any).deviceMemory || 4; // GB
    
    return {
      webGPU: hasWebGPU,
      memory: deviceMemory,
      isHighEnd: deviceMemory >= 16 && hasWebGPU
    };
  }

  public static async route(input: string, context: any): Promise<ModelConfig> {
    const state = useStore.getState();
    const hw = await this.checkHardwareCapabilities();

    if (state.routingMode === 'manual') {
      // Default to high-end if available, otherwise fallback
      return this.getBestAvailableModel(hw);
    }

    // Auto-routing logic based on input complexity and hardware
    const isComplex = input.length > 1000 || context.requiresDeepReasoning;
    
    if (isComplex && state.openRouterKey) {
      return {
        id: this.OPENROUTER_MODELS[0],
        provider: 'openrouter',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        params: { temperature: 0.7 }
      };
    }

    if (hw.isHighEnd && state.googleAiKey) {
      return {
        id: this.GOOGLE_MODELS[0],
        provider: 'google',
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemma-4-31b-it:generateContent',
        params: { temperature: 0.5 }
      };
    }

    // Fallback to free OpenRouter model
    return {
      id: this.OPENROUTER_MODELS[1],
      provider: 'openrouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      params: { temperature: 0.8 }
    };
  }

  private static getBestAvailableModel(hw: any): ModelConfig {
    if (hw.isHighEnd) {
      return {
        id: this.OPENROUTER_MODELS[0],
        provider: 'openrouter',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        params: {}
      };
    }
    return {
      id: this.OPENROUTER_MODELS[2],
      provider: 'openrouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      params: {}
    };
  }
}
