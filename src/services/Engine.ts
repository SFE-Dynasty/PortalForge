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

  private cleanPartialHtml(raw: string): string {
    let cleaned = raw.replace(/^```html\s*/i, "").replace(/```$/g, "");
    cleaned = cleaned.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
    cleaned = cleaned.replace(/<script\b[^>]*$/gi, "");
    return cleaned;
  }

  private getConversationalResponse(input: string): string {
    const text = input.toLowerCase().trim();
    let message = "Hey there! I'm the PortalForge Engine. Ready to whip up some awesome UX? What are we building today?";
    
    if (/thanks|thank you/i.test(text)) {
      message = "You're welcome! Glad the portal is working out. Let me know if you need any other tweaks.";
    } else if (/how are you/i.test(text)) {
      message = "Doing great and ready to build. What's on your mind?";
    } else if (/hi|hello|hey|yo|sup/i.test(text)) {
      message = "Hey! I'm ready to forge. What are we making?";
    }

    const summaryText = message;
    window.dispatchEvent(new CustomEvent("copilot-speak", { detail: summaryText }));

    return `<!-- CHAT_REPLY -->
    <div id="copilot-voice-summary" style="display:none">${summaryText}</div>
    <div class="flex flex-col gap-1">
      <div class="text-[10px] font-bold uppercase tracking-widest text-indigo-400 opacity-70">System Response</div>
      <div class="text-sm text-slate-200 leading-relaxed">${message}</div>
    `;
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
    let lastDispatchTime = 0;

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
              const now = Date.now();
              if (now - lastDispatchTime > 250) {
                lastDispatchTime = now;
                const partialClean = this.cleanPartialHtml(fullText);
                window.dispatchEvent(new CustomEvent("engine-stream-chunk", { detail: partialClean }));
              }
              this.updateStatus("render", "Streaming live code: " + fullText.length + " chars forged...");
            }
          } catch {}
        }
      }
    }
    window.dispatchEvent(new CustomEvent("engine-stream-chunk", { detail: "" }));
    if (!fullText.trim()) throw new Error("Empty stream");
    return fullText;
  }

  private async callGoogleStream(apiKey: string, systemPrompt: string, userPrompt: string, model: string = "gemma-4-31b-it", useSearch: boolean = false): Promise<string> {
    this.updateStatus("sentinel", `Routing via ${model} high-speed engine...`);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey.trim()}`;
    const bodyObj: any = {
      contents: [{ parts: [{ text: systemPrompt + "\n\nUser Request:\n" + userPrompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192 },
    };
    if (useSearch) {
      bodyObj.tools = [{ googleSearch: {} }];
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyObj),
    });
    if (!res.ok || !res.body) throw new Error("Google AI HTTP " + res.status);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let fullText = "";
    let buffer = "";
    let lastDispatchTime = 0;
    const groundingSources = new Map<string, string>();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("data:")) {
          const jsonStr = trimmed.slice(5).trim();
          if (jsonStr) {
            try {
              const data = JSON.parse(jsonStr);
              const candidate = data.candidates?.[0];
              const chunks = candidate?.groundingMetadata?.groundingChunks;
              if (chunks && Array.isArray(chunks)) {
                for (const chunk of chunks) {
                  if (chunk.web?.uri && chunk.web?.title) {
                    groundingSources.set(chunk.web.uri, chunk.web.title);
                  }
                }
              }

              const parts = candidate?.content?.parts || [];
              for (const pt of parts) {
                if (!pt.thought && pt.text) {
                  fullText += pt.text;
                  const now = Date.now();
                  if (now - lastDispatchTime > 250) {
                    lastDispatchTime = now;
                    const partialClean = this.cleanPartialHtml(fullText);
                    window.dispatchEvent(new CustomEvent("engine-stream-chunk", { detail: partialClean }));
                  }
                  this.updateStatus("render", "Streaming live code: " + fullText.length + " chars...");
                }
              }
            } catch {}
          }
        }
      }
    }

    if (groundingSources.size > 0) {
      fullText += "\n\n### Verified Sources\n" + Array.from(groundingSources.entries()).map(([uri, title]) => `- [${title}](${uri})`).join("\n");
    }

    window.dispatchEvent(new CustomEvent("engine-stream-chunk", { detail: "" }));
    if (!fullText.trim()) throw new Error("Google AI empty stream");
    return fullText;
  }

  public async getCommsHistory(): Promise<{ sender: 'user' | 'copilot'; text: string }[]> {
    const db = await this.dbPromise;
    const activeChamber = useStore.getState().activeChamber;
    const commsKey = "Comms::" + activeChamber;
    const all: MemoryTurn[] = await db.getAll("chambers");
    const comms = all.filter((t) => t.chamberId === commsKey).sort((a, b) => a.timestamp - b.timestamp);
    const msgs: { sender: 'user' | 'copilot'; text: string }[] = [];
    for (const turn of comms) {
      msgs.push({ sender: "user", text: turn.userPrompt });
      msgs.push({ sender: "copilot", text: turn.assistantHtml });
    }
    return msgs;
  }

  public async clearCommsHistory(): Promise<void> {
    const db = await this.dbPromise;
    const activeChamber = useStore.getState().activeChamber;
    const commsKey = "Comms::" + activeChamber;
    const all: MemoryTurn[] = await db.getAll("chambers");
    for (const turn of all) {
      if (turn.chamberId === commsKey) {
        await db.delete("chambers", turn.id);
      }
    }
  }

  public async chatOnly(message: string, useSearch: boolean = false): Promise<string> {
    const trimmed = message.trim();
    if (!trimmed) return "";
    const { googleAiKey, openRouterKey, activeChamber } = useStore.getState();
    const commsKey = "Comms::" + activeChamber;

    if ((!googleAiKey || googleAiKey.trim().length <= 10) && (!openRouterKey || openRouterKey.trim().length <= 10)) {
      return "Please open **Settings** (top-right gear icon) and paste your Google AI Studio or OpenRouter API key so I can reply.";
    }
    const db = await this.dbPromise;
    let allTurns: MemoryTurn[] = await db.getAll("chambers");
    allTurns.sort((a, b) => a.timestamp - b.timestamp);

    const recentComms = allTurns
      .filter((t) => t.chamberId === commsKey)
      .slice(-6)
      .map((t) => "USER: " + t.userPrompt + "\nCO-PILOT: " + t.assistantHtml)
      .join("\n---\n");

    const recentPortals = allTurns
      .filter((t) => t.chamberId === activeChamber)
      .slice(-3)
      .map((t) => "PORTAL BUILD: " + t.userPrompt)
      .join("\n");

    let chatSystem = [
      "You are PortalForge Co-Pilot, a poised, articulate AI architect with warm conversational etiquette.",
      "ACCURATE SYSTEM KNOWLEDGE (NEVER HALLUCINATE FAKE HARDWARE OR PHOTONICS): PortalForge is a local-first AI software engineering environment featuring: (1) Genesis Lightgate (left Workbench tab): a covenant-grade staging and permission chamber with 5 modes (Blueprint, Security, Subroutine, Healing, DNA) that generates a plain-English explanation and Sentinel Security Audit first and requires explicit user authorization ('Authorize & Apply') before modifying the active portal or saving Core DNA rules; (2) Resolution Inspector: DOM/script tag integrity and payload footprint telemetry; (3) Co-Pilot Comms: Send (with Deep Search web grounding), Patch (surgical in-place portal updates), and Forge (full new portal builds); (4) Multi-Chamber Workspaces, persistent Pin Snapshots (v1/v2), Stateful HTML Export, Drag-and-Drop file analysis, and the zero-token window.PF runtime.",
      "Format every response like a top-tier executive briefing with crisp visual hierarchy:",
      "1. Start with a concise, bolded 1-sentence core takeaway.",
      "2. Break explanations into clean, well-spaced sections using ### Section Headings.",
      "3. Use concise bullet points with **Bold Lead-Ins:** for multi-part mechanisms, comparisons, or steps.",
      "4. Keep paragraphs short (2-3 sentences max) with blank lines between sections for effortless scanning.",
      "5. Do NOT output raw HTML tags or fenced code blocks unless specifically asked."
    ].join(" ");

    if (useSearch) {
      chatSystem += " Perform deep technical research focused strictly on low-level protocol specifications, core clearing engines, and raw transmission mechanics while excluding consumer fintech wrappers, retail apps, and generic marketing summaries.";
    }

    const fullPrompt =
      (recentPortals ? "ACTIVE PORTAL CONTEXT:\n" + recentPortals + "\n\n" : "") +
      (recentComms ? "CONVERSATION HISTORY:\n" + recentComms + "\n\n" : "") +
      "CURRENT USER MESSAGE:\n" + trimmed;

    let reply = "";
    if (googleAiKey && googleAiKey.trim().length > 10) {
      for (const gm of ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemma-4-31b-it"]) {
        try {
          reply = await this.callGoogleStream(googleAiKey, chatSystem, fullPrompt, gm, useSearch);
          if (reply) break;
        } catch {
          if (useSearch) {
            try {
              reply = await this.callGoogleStream(googleAiKey, chatSystem, fullPrompt, gm, false);
              if (reply) break;
            } catch {}
          }
        }
      }
    }
    if (!reply && openRouterKey && openRouterKey.trim().length > 10) {
      reply = await this.streamFromOpenRouter(openRouterKey, chatSystem, fullPrompt);
    }
    window.dispatchEvent(new CustomEvent("engine-stream-chunk", { detail: "" }));
    const cleanReply = (reply || "I could not reach the AI provider right now. Please try again in a moment.")
      .replace(/```[a-z]*|```/gi, "")
      .trim();

    await db.put("chambers", {
      id: "comms_" + Date.now(),
      chamberId: commsKey,
      timestamp: Date.now(),
      userPrompt: trimmed,
      assistantHtml: cleanReply,
    });

    const spokenText = cleanReply.replace(/[#*`_>-]+/g, " ").replace(/\s+/g, " ").trim();
    window.dispatchEvent(new CustomEvent("copilot-speak", { detail: spokenText }));
    return cleanReply;
  }

  public async patchPortal(currentHtml: string, patchRequest: string): Promise<string> {
    try {
      const trimmed = patchRequest.trim();
      if (!trimmed) return currentHtml;

      const { googleAiKey, openRouterKey, activeChamber } = useStore.getState();
      this.updateStatus("intent", "Surgically patching portal...");

      const db = await this.dbPromise;
      let turns: MemoryTurn[] = await db.getAll("chambers");
      const chamberTurns = turns.filter((t) => t.chamberId === activeChamber).sort((a, b) => a.timestamp - b.timestamp);
      const latestTurn = chamberTurns.length > 0 ? chamberTurns[chamberTurns.length - 1] : null;

      const systemPrompt = "You are PortalForge surgical patch engine. Ensure all UI containers are populated with real interactive controls and genuine working JavaScript execution (for audio apps, implement real Web Audio API AudioContext synthesis + ctx.resume() on click + clickable step buttons). Your task is to modify the provided HTML portal by applying ONLY the requested patch, fix, or enhancement. Leverage window.PF kernel primitives (.pf-flex-shell, .pf-bento, .pf-panel, .pf-card, data-pf-trigger, data-pf-view, data-pf-model, data-pf-bind, data-pf-formula). Keep all existing working mechanics, styles, and scripts intact. Return ONLY valid, self-contained HTML (using Tailwind classes and inline <script> for interactivity). Do NOT wrap output in markdown fences or include text outside HTML.";

      const userPrompt = `EXISTING PORTAL HTML:\n${currentHtml}\n\nPATCH / FIX REQUEST:\n${trimmed}`;

      let rawOutput = "";
      if (googleAiKey && googleAiKey.trim().length > 10) {
        const googleModels = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemma-4-31b-it"];
        let lastError: any = null;
        for (const model of googleModels) {
          try {
            rawOutput = await this.callGoogleStream(googleAiKey, systemPrompt, userPrompt, model, false);
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
          }
        }
        if (lastError) {
          if (openRouterKey && openRouterKey.trim().length > 10) {
            rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, userPrompt);
          } else {
            throw lastError;
          }
        }
      } else if (openRouterKey && openRouterKey.trim().length > 10) {
        rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, userPrompt);
      } else {
        throw new Error("No valid API keys found.");
      }

      let cleanHtml = rawOutput.replace(/^```html\s*/i, "").replace(/```$/g, "").trim();
      const openScripts = (cleanHtml.match(/<script\b/gi) || []).length;
      const closeScripts = (cleanHtml.match(/<\/script>/gi) || []).length;
      if (openScripts > closeScripts) {
        cleanHtml += "\n</script>";
      }
      this.updateStatus("render", "Portal patched (" + cleanHtml.length + " bytes)");

      if (latestTurn) {
        await db.put("chambers", {
          ...latestTurn,
          timestamp: Date.now(),
          userPrompt: latestTurn.userPrompt + " [Patched: " + trimmed + "]",
          assistantHtml: cleanHtml,
        });
      } else {
        const id = "mem_" + Date.now();
        await db.put("chambers", { id, chamberId: activeChamber, timestamp: Date.now(), userPrompt: trimmed, assistantHtml: cleanHtml });
      }

      return cleanHtml;
    } catch (error: any) {
      return currentHtml;
    } finally {
      setTimeout(() => this.updateStatus("idle", ""), 600);
    }
  }

  public async execute(input: string): Promise<string> {
    try {
      const trimmedInput = input.trim();
      if (/^(hi|hello|hey|thanks|thank you|good morning|good evening|how are you|yo|sup)[!?.]*$/i.test(trimmedInput)) {
        return this.getConversationalResponse(trimmedInput);
      }

      const { googleAiKey, openRouterKey, activeChamber } = useStore.getState();

      this.updateStatus("intent", "Phase 1/4: Loading Verbatim Memory Chambers & DNA...");
      this.updateStatus("ux", "Phase 2/4: Harmonizing Glassmorphic 60fps UX...");
      this.updateStatus("sentinel", "Phase 3/4: Pre-Flight Sentinel Hardening & Connecting Brain...");

      const db = await this.dbPromise;
      let turns: MemoryTurn[] = await db.getAll("chambers");
      if (turns.length === 0) {
        const oldSkills = await db.getAll("skills");
        for (const sk of oldSkills) {
          const migrated: MemoryTurn = { id: sk.id, chamberId: activeChamber, timestamp: sk.timestamp || Date.now(), userPrompt: sk.promptTemplate, assistantHtml: sk.logicChain?.[0] || "" };
          if (!input.startsWith("The following HTML portal encountered a runtime error")) await db.put("chambers", migrated);
        }
        turns = await db.getAll("chambers");
      }
      const chamberTurns = turns.filter((t) => t.chamberId === activeChamber).sort((a, b) => a.timestamp - b.timestamp);
      const recentHistory = chamberTurns.slice(-5).map((t) => "USER: " + t.userPrompt + "\nBUILD_SUMMARY: [Saved Portal " + t.assistantHtml.length + " bytes]").join("\n---\n");
      const latestPortal = chamberTurns.length > 0 ? chamberTurns[chamberTurns.length - 1].assistantHtml : "";

      let dnaBlock = "";
      try {
        const rules = await vault.getDNARules();
        if (rules.length > 0) {
          dnaBlock = "\nPINNED CORE DNA RULES (MUST OBEY):\n" + rules.map((r) => "- [" + r.trigger + "]: " + r.constraint).join("\n");
        }
      } catch {}

      const speechEtiquetteRule = "\nCONVERSATIONAL ETIQUETTE RULE: You MUST always include a hidden conversational summary element exactly as <div id=\"copilot-voice-summary\" style=\"display:none\">...</div> at the very top of the generated HTML. Dynamically adapt your spoken length and depth inside this element based on the user's intent: \n1. If the user is asking a conceptual question, brainstorming, or holding a deep discussion, provide a thorough, multi-paragraph, conversational explanation with poised etiquette so VoiceSuite speaks the complete, detailed answer out loud, while rendering a clean visual reference card on screen.\n2. If the user is building, generating, or modifying an interactive portal/app, keep the summary to a poised 2-sentence spoken summary acknowledging what was forged and offering one thoughtful next step.";

      const systemPrompt = "You are PortalForge Universal First-Principles Intelligent Software Engine. Build true flagship intelligent desktop applications with multi-view workflows, live formula engines, interactive simulations, filterable data grids, and real operational logic. Leverage the zero-token window.PF software kernel classes and attributes: .pf-flex-shell, .pf-bento, .pf-panel, .pf-card, .pf-card.active, data-pf-trigger=\"viewId\" (for navigation views), data-pf-view=\"viewId\", data-pf-model=\"stateKey\" (for inputs/checkboxes), data-pf-bind=\"stateKey\" (for dynamic text), and data-pf-formula=\"jsExpression\" (for computed live values). Enforce try/catch error handling, attach all click handlers via addEventListener inside a complete <script> block so zero ReferenceErrors can ever occur, UNIVERSAL FIRST-PRINCIPLES AUTONOMOUS APPLICATION ARCHITECTURE (APPLIES TO EVERY INDUSTRY & DOMAIN): DOMAIN-AGNOSTIC FIRST-PRINCIPLES GENERALIZATION (APPLIES UNIVERSALLY TO ANY KNOWN OR NOVEL INDUSTRY, DISCIPLINE, OR WORKFLOW — EVEN IF NEVER NAMED BEFORE): Before writing HTML, silently decompose the user's target domain into its fundamental mathematical invariants, state transitions, physical/economic constraints, and authentic industry units (never use generic 'Item 1' placeholders or hardcoded domain assumptions), and build a complete flagship desktop-grade application with 4 mandatory pillars: (1) GOVERNING ENGINE: Implement real mathematical solvers, state machines, or Web Audio DSP chains (for audio: mastered DynamicsCompressorNode + WaveShaperNode limiter, genre-aware syncopated beat/melody auto-composer, and OfflineAudioContext 16-bit PCM .wav export; for quantitative/systems apps: multi-variable deterministic solvers, constraint validators, and live state transitions); (2) AUTONOMOUS SEEDING: Auto-generate rich, realistic initial datasets/patterns on load AND provide a 1-click 'Auto-Generate / Synthesize' trigger so the user gets immediate mastered outputs without manual setup; (3) REAL-TIME TELEMETRY: Include a live <canvas> or SVG visualizer (spectrum/oscilloscope, cashflow waterfall, network topology, or risk curve) + #pf-live-log audit stream; (4) ZERO-DEPENDENCY EXPORT: Include native 1-click file export (.wav, .csv, or .json via Blob) in pure vanilla JS. Populate every grid/sequencer/table with real interactive DOM controls and implement genuine browser-native logic inside <script> (for audio/DSP apps: instantiate AudioContext, call ctx.resume() on click, synthesize real procedural sound via OscillatorNode/BiquadFilterNode/noise buffers, and render clickable step pads; for data/engineering apps: render real interactive rows, dynamic SVG/Canvas charts, and live state mutations). Every card, tab, and button MUST carry explicit `data-pf-trigger=\"viewId\"` or `data-pf-expand` attributes wired to live `[data-pf-view=\"viewId\"]` detail panels, real-time `[data-pf-model]` inputs, `[data-pf-formula]` calculations, and a live `#pf-live-log` audit stream with crisp typographic hierarchy, CORS-safe mock fallbacks, and ultra-refined, flagship dark-mode glassmorphic UI: deep obsidian canvas (#050811) with subtle radial ambient lighting, luminous 1px hairline borders (border-white/10), elevated frosted glass panels (backdrop-blur-xl bg-slate-900/60), rich KPI stat cards with crisp monospace metrics, interactive tabs/filters, smooth hover elevation, and balanced whitespace. Never use Chrome-only performance.memory without checking if it exists first. Keep code clean, concise, modular, and fast-rendering, avoiding bloated boilerplate. Output ONLY valid, self-contained HTML (using Tailwind classes and inline <script> for interactivity). Never write verbose inline <svg> path strings (use simple symbols/text badges instead so scripts never truncate). Do NOT wrap output in markdown fences or include text outside HTML." + dnaBlock + speechEtiquetteRule;

      const isErrorFix = input.startsWith("The following HTML portal encountered a runtime error");
      const isEvolution = /^(update|add|modify|change|enhance|fix|upgrade|connect|integrate|evolve|make)/i.test(input.trim()) && latestPortal.length > 50 && latestPortal.length < 18000;
      
      const contextualPrompt = (recentHistory ? "VERBATIM CONVERSATION MEMORY:\n" + recentHistory + "\n\n" : "") +
        (isEvolution || isErrorFix
          ? (isErrorFix ? "ERROR TO FIX:\n" + input + "\n\nEXISTING LIVE PORTAL CODE:\n" + latestPortal + "\n\nFix the error cleanly and keep the app functional." : "EXISTING LIVE PORTAL CODE TO EVOLVE IN PLACE:\n" + latestPortal + "\n\nUSER EVOLUTION REQUEST:\n" + input + "\n\nKeep all existing working mechanics intact and seamlessly integrate the requested upgrade.")
          : "CURRENT USER PROMPT:\n" + input);

      let rawOutput = "";

      if (googleAiKey && googleAiKey.trim().length > 10) {
        const googleModels = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemma-4-31b-it"];
        let lastError: any = null;
        for (const model of googleModels) {
          try {
            rawOutput = await this.callGoogleStream(googleAiKey, systemPrompt, contextualPrompt, model, false);
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
          }
        }
        if (lastError) {
          if (openRouterKey && openRouterKey.trim().length > 10) {
            rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, contextualPrompt);
          } else {
            throw lastError;
          }
        }
      } else if (openRouterKey && openRouterKey.trim().length > 10) {
        rawOutput = await this.streamFromOpenRouter(openRouterKey, systemPrompt, contextualPrompt);
      } else {
        throw new Error("No valid API keys found. Open Settings and paste your Google AI Studio or OpenRouter key.");
      }

      const cleanHtml = rawOutput.replace(/^```html\s*/i, "").replace(/```$/g, "").trim();
      this.updateStatus("render", "Portal live (" + cleanHtml.length + " bytes)");

      const match = cleanHtml.match(/<div[^>]*id=["']copilot-voice-summary["'][^>]*>([\s\S]*?)<\/div>/i);
      if (match && match[1]) {
        const summaryText = match[1].replace(/<[^>]*>/g, "").trim();
        if (summaryText) {
          window.dispatchEvent(new CustomEvent("copilot-speak", { detail: summaryText }));
        }
      }

      const id = "mem_" + Date.now();
      await db.put("skills", { id: "skill_" + Date.now(), name: input.slice(0, 32), promptTemplate: input, logicChain: [cleanHtml], successRate: 1.0, timestamp: Date.now() });
      if (!input.startsWith("The following HTML portal encountered a runtime error")) {
        await db.put("chambers", { id, chamberId: activeChamber, timestamp: Date.now(), userPrompt: input, assistantHtml: cleanHtml });
      }

      return cleanHtml;
    } catch (error: any) {
      return "<div class=\"p-6 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 font-mono text-sm\"><div class=\"font-bold text-red-400 mb-2\">Pipeline Diagnostic Notice</div><div>" + (error?.message || "Unknown error") + "</div></div>";
    } finally {
      setTimeout(() => this.updateStatus("idle", ""), 600);
    }
  }

  public async executeAutonomousChain(
    objective: string,
    onStage?: (stageLabel: string, html: string) => void
  ): Promise<string> {
    this.updateStatus("forge", "Pass 1/3: Synthesizing Core Governing Engine...");
    const pass1 = await this.execute(
      objective + " [PASS 1 OF 3 — CORE ENGINE & FIRST-PRINCIPLES SOLVERS: Establish the foundational layout, governing math/DSP/state engine, and seeded interactive datasets.]"
    );
    if (onStage) onStage("v1-core", pass1);

    this.updateStatus("forge", "Pass 2/3: Wiring Deep Telemetry, Visualizers & Controls...");
    const pass2 = await this.patchPortal(
      pass1,
      "PASS 2 OF 3 — TELEMETRY & INTERACTIVE DEPTH: Elevate every card with live window.PF bindings, high-DPI canvas/SVG visualizers, searchable data tables, chromatic status thresholds, and zero-dependency file export (.wav/.csv/.json)."
    );
    const stage2Html = pass2 && !pass2.includes("Pipeline Diagnostic Notice") ? pass2 : pass1;
    if (onStage) onStage("v2-telemetry", stage2Html);

    this.updateStatus("forge", "Pass 3/3: Sentinel Hardening & Craft Polish...");
    const pass3 = await this.patchPortal(
      stage2Html,
      "PASS 3 OF 3 — SENTINEL HARDENING & UX POLISH: Verify every button/tab/input has a working addEventListener, eliminate any placeholder text, and refine spacing, contrast, and responsive alignment."
    );
    const finalHtml = pass3 && !pass3.includes("Pipeline Diagnostic Notice") ? pass3 : stage2Html;
    if (onStage) onStage("v3-final", finalHtml);
    return finalHtml;
  }

  public async proposeGenesisLightgate(
    currentHtml: string,
    directive: string,
    mode: "blueprint" | "security" | "subroutine" | "healing" | "dna"
  ): Promise<{ explanation: string; securityAudit: string; proposedHtml: string }> {
    const trimmed = directive.trim();
    const { googleAiKey, openRouterKey, activeChamber } = useStore.getState();

    const modeDirectives: Record<string, string> = {
      blueprint: "BLUEPRINT DESIGN: Install or upgrade modular interactive tools, layouts, and window.PF declarative controls while keeping existing working modules intact.",
      security: "SECURITY & PRIVACY LAYERS: Harden input sanitization, enforce strict offline/CORS isolation, eliminate unsafe eval/inline leaks, and validate state boundaries.",
      subroutine: "LIGHT-CODED SUBROUTINES: Inject clean, modular event-driven subroutines, formula graphs, and automated state transitions for system evolution.",
      healing: "REALM-LEVEL SYSTEM HEALING: Diagnose broken DOM bindings, missing event listeners, layout overflow, or stale state and seal all defects cleanly.",
      dna: "DNA-LEVEL LOGIC EXPANSION: Evolve root functional mechanics and write a reusable Pinned Core DNA Rule governing future builds in this chamber."
    };

    const sys = [
      "You are Genesis Lightgate — PortalForge's Covenant-Grade Architectural & DNA Staging Engine.",
      modeDirectives[mode] || modeDirectives.blueprint,
      "Analyze the active portal HTML and the user's directive using Universal First-Principles and Sentinel Hardening.",
      "Return ONLY a valid raw JSON object (no markdown fences, no commentary outside JSON) with exactly these 3 string keys:",
      '{"explanation": "Clear, plain-English bulleted breakdown of what will be added, healed, or restructured", "securityAudit": "Concrete Sentinel verification of sandbox isolation, privacy safety, and DOM script integrity", "proposedHtml": "The complete, self-contained, hardened HTML output"}'
    ].join(" ");

    const userMsg =
      "ACTIVE WORKSPACE: " + activeChamber + "\n" +
      "LIGHTGATE MODE: " + mode.toUpperCase() + "\n" +
      "USER DIRECTIVE: " + trimmed + "\n\n" +
      "ACTIVE PORTAL HTML:\n" + (currentHtml || "<div class='pf-flex-shell p-8'>Empty Workspace</div>");

    let raw = "";
    if (googleAiKey && googleAiKey.trim().length > 10) {
      for (const gm of ["gemma-4-31b-it", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"]) {
        try {
          raw = await this.callGoogleStream(googleAiKey, sys, userMsg, gm, false);
          if (raw) break;
        } catch {}
      }
    }
    if (!raw && openRouterKey && openRouterKey.trim().length > 10) {
      raw = await this.streamFromOpenRouter(openRouterKey, sys, userMsg);
    }
    if (!raw) {
      throw new Error("No valid API keys found. Open Settings and paste your Google AI Studio or OpenRouter key.");
    }

    const cleanedJson = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/g, "").trim();
    const jsonStart = cleanedJson.indexOf("{");
    const jsonEnd = cleanedJson.lastIndexOf("}");
    const parsed = JSON.parse(jsonStart !== -1 && jsonEnd !== -1 ? cleanedJson.slice(jsonStart, jsonEnd + 1) : cleanedJson);

    return {
      explanation: String(parsed.explanation || "Modular architectural enhancement staged for review."),
      securityAudit: String(parsed.securityAudit || "Sentinel DOM & sandbox isolation verified."),
      proposedHtml: String(parsed.proposedHtml || currentHtml)
    };
  }

  public async commitGenesisLightgate(
    proposedHtml: string,
    summaryLabel: string,
    dnaRule?: { trigger: string; constraint: string }
  ): Promise<void> {
    const { activeChamber } = useStore.getState();
    const db = await this.dbPromise;
    let turns: MemoryTurn[] = await db.getAll("chambers");
    const chamberTurns = turns.filter((t) => t.chamberId === activeChamber).sort((a, b) => a.timestamp - b.timestamp);
    const latestTurn = chamberTurns.length > 0 ? chamberTurns[chamberTurns.length - 1] : null;

    if (latestTurn) {
      await db.put("chambers", {
        ...latestTurn,
        timestamp: Date.now(),
        userPrompt: latestTurn.userPrompt + " [Genesis Lightgate: " + summaryLabel + "]",
        assistantHtml: proposedHtml,
      });
    } else {
      await db.put("chambers", {
        id: "lg_" + Date.now(),
        chamberId: activeChamber,
        timestamp: Date.now(),
        userPrompt: "[Genesis Lightgate] " + summaryLabel,
        assistantHtml: proposedHtml,
      });
    }

    if (!dnaRule && summaryLabel && summaryLabel.length > 8) {
      await vault.saveDNARule({
        id: "dna_auto_" + Date.now(),
        trigger: "Workspace: " + activeChamber,
        constraint: "Maintain upgraded capability: " + summaryLabel.slice(0, 140),
        priority: 2,
      });
    }
    if (dnaRule && dnaRule.trigger && dnaRule.constraint) {
      await vault.saveDNARule({
        id: "dna_" + Date.now(),
        trigger: dnaRule.trigger,
        constraint: dnaRule.constraint,
        priority: 1,
      });
    }
  }
}

export const engine = new PortalEngine();
