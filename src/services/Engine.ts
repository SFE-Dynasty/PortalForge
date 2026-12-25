import { openDB, IDBPDatabase } from "idb";
import { useStore } from "../store/useStore";
import { vault } from "./Vault";

export interface MemoryTurn {
  id: string;
  chamberId: string;
  timestamp: number;
  userPrompt: string;
  assistantHtml: string;
}

class PortalEngine {
  public dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openDB("PortalChambersDB", 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("skills")) {
          db.createObjectStore("skills", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("chambers")) {
          db.createObjectStore("chambers", { keyPath: "id" });
        }
      },
    });
  }

  private updateStatus(status: string, detailText?: string) {
    window.dispatchEvent(new CustomEvent("engine-status", { detail: status }));
    if (detailText !== undefined) {
      window.dispatchEvent(new CustomEvent("engine-progress", { detail: detailText }));
    }
  }

  private async streamFromOpenRouter(apiKey: string, systemPrompt: string, userPrompt: string): Promise<string> {
    const res = await fetch("https://" + "openrouter.ai" + "/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey.trim(),
        "Content-Type": "application/json",
        "HTTP-Referer": window.location.origin,
        "X-Title": "PortalForge",
      },
      body: JSON.stringify({
        model: "openrouter/free",
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    if (!res.ok || !res.body) throw new Error("OpenRouter HTTP " + res.status);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let fullText = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      for (const line of chunk.split("\n")) {
        if (line.startsWith("data: ") && line !== "data: [DONE]") {
          try {
            const json = JSON.parse(line.slice(6));
            const delta = json.choices?.[0]?.delta?.content || "";
            if (delta) {
              fullText += delta;
              this.updateStatus("render", "Streaming live code: " + fullText.length + " chars forged...");
            }
          } catch {}
        }
      }
    }
    if (!fullText.trim()) throw new Error("Empty stream");
    return fullText;
  }

  private async callGoogleFallback(apiKey: string, systemPrompt: string, userPrompt: string): Promise<string> {
    this.updateStatus("sentinel", "Routing via Gemma 4 31B high-speed engine...");
    const url = "https://" + "generativelanguage.googleapis.com" + "/v1beta/models/gemma-4-31b-it:generateContent?key=" + apiKey.trim();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: systemPrompt + "\n\nUser Request:\n" + userPrompt }] }],
      }),
    });
    if (!res.ok) throw new Error("Google AI HTTP " + res.status);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Google AI empty response");
    return text;
  }

  public async execute(input: string): Promise<string> {
    try {
      this.updateStatus("intent", "Phase 1/4: Loading Verbatim Memory Chambers & DNA...");
      await new Promise((r) => setTimeout(r, 100));
      this.updateStatus("ux", "Phase 2/4: Harmonizing Glassmorphic 60fps UX...");
      await new Promise((r) => setTimeout(r, 100));
      this.updateStatus("sentinel", "Phase 3/4: Pre-Flight Sentinel Hardening & Connecting Brain...");

      const db = await this.dbPromise;
      let turns: MemoryTurn[] = await db.getAll("chambers");
      if (turns.length === 0) {
        const oldSkills = await db.getAll("skills");
        for (const sk of oldSkills) {
          const migrated: MemoryTurn = { id: sk.id, chamberId: "Primary Chamber", timestamp: sk.timestamp || Date.now(), userPrompt: sk.promptTemplate, assistantHtml: sk.logicChain?.[0] || "" };
          await db.put("chambers", migrated);
        }
        turns = await db.getAll("chambers");
      }
      turns.sort((a, b) => a.timestamp - b.timestamp);
      const recentHistory = turns.slice(-5).map((t) => "USER: " + t.userPrompt + "\nBUILD_SUMMARY: [Saved Portal " + t.assistantHtml.length + " bytes]").join("\n---\n");
      const latestPortal = turns.length > 0 ? turns[turns.length - 1].assistantHtml : "";

      let dnaBlock = "";
      try {
        const rules = await vault.getDNARules();
        if (rules.length > 0) {
          dnaBlock = "\nPINNED CORE DNA RULES (MUST OBEY):\n" + rules.map((r) => "- [" + r.trigger + "]: " + r.constraint).join("\n");
        }
      } catch {}

      const systemPrompt = "You are PortalForge Universal First-Principles Engine. Execute Intent Synthesis, UX Harmonization, and Pre-Flight Sentinel hardening in one pass. Model root functional mechanics of any domain (Law/Trust, Finance, Audiovisual DSP, Systems Engineering, or general queries). Enforce try/catch error handling, CORS-safe mock fallbacks, and stunning, high-craft glassmorphic dark-mode UI (gradient borders, glowing accents, smooth hover transitions, responsive grid cards, and clean typography). Never use Chrome-only performance.memory without checking if it exists first. Output ONLY valid, self-contained HTML (using Tailwind classes and inline <script> for interactivity). Do NOT wrap output in markdown fences or include text outside HTML." + dnaBlock;

      const isEvolution = /^(update|add|modify|change|enhance|fix|upgrade|connect|integrate|evolve|make)/i.test(input.trim()) && latestPortal.length > 50;
      const contextualPrompt = (recentHistory ? "VERBATIM CONVERSATION MEMORY:\n" + recentHistory + "\n\n" : "") +
        (isEvolution
          ? "EXISTING LIVE PORTAL CODE TO EVOLVE IN PLACE:\n" + latestPortal + "\n\nUSER EVOLUTION REQUEST:\n" + input + "\n\nKeep all existing working mechanics intact and seamlessly integrate the requested upgrade."
          : "CURRENT USER PROMPT:\n" + input);

      const { openRouterKey, googleAiKey } = useStore.getState();
      let rawOutput = "";

      if (googleAiKey && googleAiKey.trim().length > 10 && false) {
        try {
          rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, contextualPrompt);
        } catch (err) {
          if (googleAiKey && googleAiKey.trim().length > 10) {
        try {
          rawOutput = await this.callGoogleFallback(googleAiKey, systemPrompt, contextualPrompt);
        } catch {
          if (openRouterKey && openRouterKey.trim().length > 10) rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, contextualPrompt);
        }
      } else if (false) {
            rawOutput = await this.callGoogleFallback(googleAiKey, systemPrompt, contextualPrompt);
          } else {
            throw err;
          }
        }
      } else if (googleAiKey && googleAiKey.trim().length > 10) {
        try {
          rawOutput = await this.callGoogleFallback(googleAiKey, systemPrompt, contextualPrompt);
        } catch {
          if (openRouterKey && openRouterKey.trim().length > 10) rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, contextualPrompt);
        }
      } else if (false) {
        rawOutput = await this.callGoogleFallback(googleAiKey, systemPrompt, contextualPrompt);
      } else {
        throw new Error("No valid API keys found. Open Settings and paste your OpenRouter or Google AI Studio key.");
      }

      const cleanHtml = rawOutput.replace(/^```html\s*/i, "").replace(/```$/g, "").trim();
      this.updateStatus("render", "Portal live (" + cleanHtml.length + " bytes)");

      const id = "mem_" + Date.now();
      await db.put("skills", { id: "skill_" + Date.now(), name: input.slice(0, 32), promptTemplate: input, logicChain: [cleanHtml], successRate: 1.0, timestamp: Date.now() });
      await db.put("chambers", { id, chamberId: "Primary Chamber", timestamp: Date.now(), userPrompt: input, assistantHtml: cleanHtml });

      return cleanHtml;
    } catch (error: any) {
      return "<div class=\"p-6 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 font-mono text-sm\"><div class=\"font-bold text-red-400 mb-2\">Pipeline Diagnostic Notice</div><div>" + (error?.message || "Unknown error") + "</div></div>";
    } finally {
      setTimeout(() => this.updateStatus("idle", ""), 600);
    }
  }
}

export const engine = new PortalEngine();
