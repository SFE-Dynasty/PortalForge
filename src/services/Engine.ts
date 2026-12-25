import { openDB, IDBPDatabase } from 'idb';
import { ModelRouter, ModelConfig } from './ModelRouter';
import { Vault } from './Vault';
import { useStore } from '../store/useStore';

const vault = new Vault();

interface SkillPackage {
  id: string;
  name: string;
  promptTemplate: string;
  logicChain: string[];
  successRate: number;
  lastUsed: number;
}

interface PipelineState {
  input: string;
  intent: string;
  uxPlan: any;
  validation: any;
  output: string;
}

export class Engine {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openDB('EngineSkillsDB', 1, {
      upgrade(db) {
        db.createObjectStore('skillPackages', { keyPath: 'id' });
      },
    });
  }

  private async callLLM(prompt: string, context: any = {}): Promise<string> {
    const modelConfig = await ModelRouter.route(prompt, context);
    const state = useStore.getState();

    if (modelConfig.provider === 'openrouter') {
      const response = await fetch(modelConfig.endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${state.openRouterKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': window.location.origin,
        },
        body: JSON.stringify({
          model: modelConfig.id,
          messages: [{ role: 'user', content: prompt }],
          ...modelConfig.params,
        }),
      });
      const data = await response.json();
      return data.choices?.[0]?.message?.content || '';
    } else if (modelConfig.provider === 'google') {
      const response = await fetch(`${modelConfig.endpoint}?key=${state.googleAiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      });
      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }
    throw new Error('Unsupported model provider');
  }

  private updateStatus(status: string) {
    window.dispatchEvent(new CustomEvent('engine-status', { detail: status }));
  }

  public async execute(input: string, context: any = {}): Promise<string> {
    const state: PipelineState = {
      input,
      intent: '',
      uxPlan: null,
      validation: null,
      output: ''
    };

    try {
      this.updateStatus('intent');
      state.intent = await this.stageIntentSynthesis(state);

      this.updateStatus('ux');
      state.uxPlan = await this.stageUXHarmonizer(state);

      this.updateStatus('sentinel');
      const validation = await this.stagePreFlightSentinel(state);
      state.validation = validation;
      // Enrich the UX plan with the hardened version from the sentinel
      if (validation.hardenedPlan) {
        state.uxPlan = validation.hardenedPlan;
      }

      this.updateStatus('render');
      state.output = await this.stageLiveRender(state);

      await this.autoSaveSkillPackage(state);
      
      // Also save to Vault as a file
      await vault.uploadFile(new File([state.output], `portal_${Date.now()}.html`, { type: 'text/html' }));

      return state.output;
    } catch (error) {
      console.error('Pipeline Error:', error);
      return `Engine Error: ${error instanceof Error ? error.message : 'Unknown failure'}`;
    } finally {
      this.updateStatus('idle');
    }
  }

  private async stageIntentSynthesis(state: PipelineState): Promise<string> {
    const prompt = `Deconstruct the following user request into atomic first-principles requirements and goals. 
    Input: ${state.input}`;
    return this.callLLM(prompt, { requiresDeepReasoning: true });
  }

  private async stageUXHarmonizer(state: PipelineState): Promise<any> {
    const prompt = `Based on these requirements: ${state.intent}, determine the optimal interactive delivery format. 
    Should this be a complex interactive portal, a data dashboard, or a conversational HTML card? 
    Return a JSON object with { format: string, layout: string, components: string[] }.`;
    const result = await this.callLLM(prompt);
    try {
      return JSON.parse(result.replace(/```json|```/g, ''));
    } catch {
      return { format: 'structured-markdown', layout: 'adaptive' };
    }
  }

  private async stagePreFlightSentinel(state: PipelineState): Promise<{ passed: boolean; hardenedPlan: any }> {
    const prompt = `Enrich and harden this UX plan: ${JSON.stringify(state.uxPlan)}. 
    Add try/catch error safety for all JS interactions, CORS fallbacks for external assets, and clean accessibility (ARIA) improvements. 
    Return JSON { passed: true, hardenedPlan: any }.`;
    const result = await this.callLLM(prompt);
    try {
      const parsed = JSON.parse(result.replace(/```json|```/g, ''));
      return { 
        passed: true, 
        hardenedPlan: parsed.hardenedPlan || state.uxPlan 
      };
    } catch {
      return { passed: true, hardenedPlan: state.uxPlan };
    }
  }

  private async stageLiveRender(state: PipelineState): Promise<string> {
    const prompt = `You are a world-class UX engineer. Create a self-contained, interactive HTML portal using Tailwind CSS.
    Intent: ${state.intent}
    UX Plan: ${JSON.stringify(state.uxPlan)}
    
    Requirements:
    1. Output ONLY valid HTML. No markdown blocks, no explanations.
    2. Include all CSS via Tailwind CDN and all JS within <script> tags.
    3. If the intent is a greeting or simple query, create a beautiful, conversational HTML card.
    4. Ensure it is fully responsive and visually stunning.
    
    HTML:`;
    const result = await this.callLLM(prompt);
    return result.replace(/```html|```/g, '').trim();
  }

  private async autoSaveSkillPackage(state: PipelineState): Promise<void> {
    const db = await this.dbPromise;
    const skillId = `skill_${Date.now()}`;
    
    const packageData: SkillPackage = {
      id: skillId,
      name: `Pattern_${state.intent.substring(0, 20)}`,
      promptTemplate: state.input,
      logicChain: [state.intent, JSON.stringify(state.uxPlan)],
      successRate: 1.0,
      lastUsed: Date.now()
    };

    await db.put('skillPackages', packageData);
  }

  public async getSavedSkills(): Promise<SkillPackage[]> {
    const db = await this.dbPromise;
    return db.getAll('skillPackages');
  }
}

export const engine = new Engine();
