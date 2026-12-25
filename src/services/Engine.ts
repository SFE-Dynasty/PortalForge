import { openDB, IDBPDatabase } from "idb";
import { Vault } from "./Vault";
import { useStore } from "../store/useStore";

const vault = new Vault();

class PortalEngine {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openDB("EngineSkillsDB", 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("skills")) {
          db.createObjectStore("skills", { keyPath: "id" });
        }
      },
    });
  }

  private updateStatus(status: string) {
    window.dispatchEvent(new CustomEvent("engine-status", { detail: status }));
  }

  private async callUnifiedLLM(systemPrompt: string, userPrompt: string): Promise<string> {
    const { openRouterKey, googleAiKey } = useStore.getState();
    const errors: string[] = [];

    if (openRouterKey && openRouterKey.trim().length > 10) {
      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + openRouterKey.trim(),
            "Content-Type": "application/json",
            "HTTP-Referer": window.location.origin,
            "X-Title": "PortalForge",
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const text = data.choices?.[0]?.message?.content?.trim();
          if (text) return text;
          errors.push("OpenRouter returned empty content");
        } else {
          const errBody = await res.text();
          errors.push("OpenRouter " + res.status + ": " + errBody.slice(0, 120));
        }
      } catch (e: any) {
        errors.push("OpenRouter fetch failed: " + e.message);
      }
    }

    if (googleAiKey && googleAiKey.trim().length > 10) {
      try {
        const url = "https://https://googleapis.com/v1beta/models/gemma-4-31b-it:generateContent?key=" + googleAiKey.trim();
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: systemPrompt + "\n\nUser Request:\n" + userPrompt }] }],
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) return text;
          errors.push("Google AI Studio returned empty content");
        } else {
          const errBody = await res.text();
          errors.push("Google AI " + res.status + ": " + errBody.slice(0, 120));
        }
      } catch (e: any) {
        errors.push("Google AI fetch failed: " + e.message);
      }
    }

    throw new Error(errors.length > 0 ? errors.join(" | ") : "No valid API keys found. Open Settings and paste your OpenRouter or Google AI Studio key.");
  }

  public async execute(input: string): Promise<string> {
    try {
      this.updateStatus("intent");
      await new Promise((r) => setTimeout(r, 150));
      this.updateStatus("ux");
      await new Promise((r) => setTimeout(r, 150));
      this.updateStatus("sentinel");

      const systemPrompt = "You are PortalForge Universal First-Principles Engine. Execute Intent Synthesis, UX Harmonization, and Pre-Flight Sentinel hardening in one pass. Model root functional mechanics of any domain (Law/Trust, Finance, Audiovisual DSP, Systems Engineering, or general queries). Enforce try/catch error handling, CORS-safe mock fallbacks, and sleek obsidian dark-mode Tailwind CSS styling. Output ONLY valid, self-contained HTML (using Tailwind classes and inline <script> for interactivity). Do NOT wrap output in markdown fences or include text outside HTML.";

      const rawOutput = await this.callUnifiedLLM(systemPrompt, input);
      const cleanHtml = rawOutput.replace(/^```html\s*/i, "").replace(/```$/g, "").trim();

      this.updateStatus("render");
      const db = await this.dbPromise;
      await db.put("skills", { id: "skill_" + Date.now(), name: input.slice(0, 32), promptTemplate: input, logicChain: [cleanHtml], successRate: 1.0, timestamp: Date.now() });

      return cleanHtml;
    } catch (error: any) {
      return "<div class=\"p-6 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 font-mono text-sm\"><div class=\"font-bold text-red-400 mb-2\">Pipeline Diagnostic Notice</div><div>" + (error?.message || "Unknown error") + "</div></div>";
    } finally {
      setTimeout(() => this.updateStatus("idle"), 600);
    }
  }
}

export const engine = new PortalEngine();
