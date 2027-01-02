import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X, MessageSquare, Send, Wrench, ChevronUp, ChevronDown, Maximize2, Minimize2, Trash2, Pin, Download, FileUp, Zap, Search, Crosshair, Compass } from 'lucide-react';
import { engine } from '../services/Engine';
import { useStore } from '../store/useStore';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

interface ChatMessage {
  sender: 'user' | 'copilot';
  text: string;
}

const CommsFormattedBody: React.FC<{ text: string }> = ({ text }) => {
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          return (
            <div key={i} className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 pt-2 pb-1 border-b border-indigo-500/20">
              {trimmed.replace(/^#{2,3}\s+/, '')}
            </div>
          );
        }
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const cleanLine = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
          part.startsWith('**') && part.endsWith('**')
            ? <strong key={idx} className="font-semibold text-white">{part.slice(2, -2)}</strong>
            : <span key={idx}>{part}</span>
        );
        return isBullet ? (
          <div key={i} className="flex items-start gap-2 pl-1">
            <span className="text-indigo-400">•</span>
            <div className="flex-1 leading-relaxed">{parts}</div>
          </div>
        ) : (
          <p key={i} className="leading-relaxed">{parts}</p>
        );
      })}
    </div>
  );
};

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const repairCountRef = useRef(0);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isChatExpanded, setIsChatExpanded] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [forgingChars, setForgingChars] = useState<number | null>(null);
  const [renderKey, setRenderKey] = useState(0);
  const activeChamber = useStore(state => state.activeChamber);
  const [pins, setPins] = useState<{ id: string; name: string; html: string }[]>([]);
  const [droppedFileContent, setDroppedFileContent] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [useDeepSearch, setUseDeepSearch] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);
  const [liveAppState, setLiveAppState] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const addMessage = (sender: 'user' | 'copilot', text: string) => {
    setMessages(prev => [...prev, { sender, text }]);
  };

  const extractComms = (html: string) => {
    const match = html.match(/<div[^>]*id=["']copilot-voice-summary["'][^>]*>([\s\S]*?)<\/div>/i);
    if (match && match[1]?.trim()) {
      const summary = match[1].replace(/<[^>]+>/g, '').trim();
      addMessage('copilot', summary);
    }
  };

  useEffect(() => {
    repairCountRef.current = 0;
    setForgingChars(null);
    if (content.startsWith('<!-- CHAT_REPLY -->')) {
      const summary = content.replace('<!-- CHAT_REPLY -->', '').replace(/<[^>]+>/g, '').trim();
      addMessage('copilot', summary);
    } else {
      setCurrentHtml(content);
      extractComms(content);
    }
  }, [content]);

  useEffect(() => {
    engine.getCommsHistory().then((saved) => {
      if (saved && saved.length > 0) setMessages(saved);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('portal-html-updated', { detail: currentHtml }));
  }, [currentHtml]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isChatOpen]);

  useEffect(() => {
    const handleGenesisApply = async (e: any) => {
      const { proposedHtml, summaryLabel, dnaRule } = e.detail || {};
      if (proposedHtml) {
        handlePinSnapshot();
        setCurrentHtml(proposedHtml);
        setForgingChars(null);
        setRenderKey(k => k + 1);
        try {
          await engine.commitGenesisLightgate(proposedHtml, summaryLabel || 'Genesis Lightgate Commit', dnaRule);
        } catch {}
        addMessage('copilot', `Genesis Lightgate authorized and committed: "${summaryLabel || 'Update'}".`);
      }
    };
    window.addEventListener("genesis-lightgate-apply", handleGenesisApply);
    return () => window.removeEventListener("genesis-lightgate-apply", handleGenesisApply);
  }, [currentHtml, pins]);

  useEffect(() => {
    const handleStreamChunk = (e: any) => {
      const chunk = e.detail;
      if (typeof chunk === 'string') {
        if (chunk.trim().startsWith('{')) return;
        setForgingChars(chunk === "" ? null : chunk.length);
      }
    };
    const handleRestore = (e: any) => {
      if (e.detail?.assistantHtml) {
        repairCountRef.current = 0;
        setCurrentHtml(e.detail.assistantHtml);
        setForgingChars(null);
        extractComms(e.detail.assistantHtml);
        setRenderKey(k => k + 1);
      }
    };
    window.addEventListener("engine-stream-chunk", handleStreamChunk);
    window.addEventListener("restore-portal", handleRestore);
    return () => {
      window.removeEventListener("engine-stream-chunk", handleStreamChunk);
      window.removeEventListener("restore-portal", handleRestore);
    };
  }, []);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.data?.type === 'PF_STATE_SYNC') {
        setLiveAppState(event.data.state);
      }
      if (event.data?.type === 'PF_ELEMENT_PICKED') {
        setIsInspecting(false);
        setIsChatOpen(true);
        setChatInput(`Target Element [${event.data.tag}]: `);
        addMessage('copilot', `**Component Locked:** \`${event.data.tag}\` — describe the exact upgrade or fix you want and click **Patch**.`);
      }
      if (event.data?.type === 'PF_IN_APP_AI' && event.data.prompt) {
        setIsChatOpen(true);
        const q = String(event.data.prompt);
        addMessage('user', '[In-App AI Query] ' + q);
        engine.chatOnly(q, useDeepSearch).then(ans => addMessage('copilot', ans));
      }
      if (event.data?.type === 'RUNTIME_ERROR') {
        const error = event.data.error;
        onRuntimeError(error);
        if (repairCountRef.current < 1) {
          repairCountRef.current += 1;
          try {
            const fixedHtml = await engine.patchPortal(
              currentHtml,
              `Fix this runtime error: "${error}".`
            );
            if (fixedHtml && !fixedHtml.includes('Pipeline Diagnostic Notice')) {
              setCurrentHtml(fixedHtml);
              setForgingChars(null);
              setRenderKey(k => k + 1);
            }
          } catch (e) {
            console.warn('Silent auto-repair skipped:', e);
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRuntimeError, currentHtml]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('pf_pins_' + activeChamber);
      setPins(saved ? JSON.parse(saved) : []);
    } catch {
      setPins([]);
    }
  }, [activeChamber]);

  const handlePinSnapshot = () => {
    const pinName = `v${pins.length + 1}`;
    if (pins.some(p => p.html === currentHtml)) return;
    const next = [...pins, { id: `pin_${Date.now()}`, name: pinName, html: currentHtml }];
    setPins(next);
    try { localStorage.setItem('pf_pins_' + activeChamber, JSON.stringify(next)); } catch {}
  };

  const handleRemovePin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = pins.filter(p => p.id !== id);
    setPins(next);
    try { localStorage.setItem('pf_pins_' + activeChamber, JSON.stringify(next)); } catch {}
  };

  const handleExportSnapshot = () => {
    let finalHtml = currentHtml;
    try {
      const doc = iframeRef.current?.contentDocument;
      if (doc) {
        const inputs = doc.querySelectorAll('input, select, textarea');
        inputs.forEach((el: any) => {
          if (el.type === 'checkbox' || el.type === 'radio') {
            if (el.checked) el.setAttribute('checked', 'checked');
            else el.removeAttribute('checked');
          } else if (el.tagName === 'SELECT') {
            const opts = el.querySelectorAll('option');
            opts.forEach((o: any) => {
              if (o.value === el.value) o.setAttribute('selected', 'selected');
              else o.removeAttribute('selected');
            });
          } else {
            el.setAttribute('value', el.value);
          }
        });
        finalHtml = doc.documentElement.outerHTML;
      }
    } catch {}

    const blob = new Blob([finalHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portalforge-snapshot-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      if (!text) return;
      setDroppedFileContent(text);
      addMessage('user', `[Attached File: ${file.name}] Analysis requested.`);
      try {
        const prompt = `Analyze and integrate the following attached file content into an interactive portal UI:\n\nFileName: ${file.name}\nContent:\n${text.slice(0, 10000)}`;
        const reply = await engine.execute(prompt);
        if (!reply.includes('Pipeline Diagnostic Notice')) {
          setCurrentHtml(reply);
          setForgingChars(null);
          setRenderKey(k => k + 1);
          addMessage('copilot', `Successfully analyzed ${file.name} and updated the live portal.`);
        }
      } catch (err: any) {
        addMessage('copilot', `File analysis error: ${err?.message}`);
      }
    };
    reader.readAsText(file);
  };

  const handleSendChat = async () => {
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    const stateContext = liveAppState ? `\n\nLive App State Snapshot:\n${JSON.stringify(liveAppState, null, 2)}` : '';
    const fullText = (droppedFileContent ? `Attached File Data:\n${droppedFileContent}\n\n` : '') + text + stateContext;
    addMessage('user', text);
    try {
      const reply = await engine.chatOnly(fullText, useDeepSearch);
      addMessage('copilot', reply);
    } catch (err: any) {
      addMessage('copilot', `Error: ${err?.message || 'Unknown error'}`);
    } finally {
      setForgingChars(null);
      setDroppedFileContent(null);
    }
  };

  const handlePatchAction = async () => {
    const fallbackTopic = [...messages].reverse().find(m => m.sender === 'user')?.text || "";
    const rawTopic = chatInput.trim() || fallbackTopic;
    if (!rawTopic) return;
    setChatInput('');
    addMessage('user', `[Patch Portal] ${rawTopic}`);

    try {
      const recentComms = messages.slice(-4);
      const commsContext = recentComms.map(m => `${m.sender}: ${m.text}`).join('\n');
      const stateContext = liveAppState ? `\n\nLive App State Snapshot:\n${JSON.stringify(liveAppState, null, 2)}` : '';
      const patchPayload = `User Request: ${rawTopic}\n\nRecent Comms Context:\n${commsContext}${stateContext}`;

      const reply = await engine.patchPortal(currentHtml, patchPayload);
      if (reply && !reply.includes('Pipeline Diagnostic Notice')) {
        setCurrentHtml(reply);
        setForgingChars(null);
        setRenderKey(k => k + 1);
        setIsChatOpen(false);
        addMessage('copilot', 'Portal successfully patched in place.');
      } else {
        addMessage('copilot', 'Failed to apply portal patch.');
      }
    } catch (err: any) {
      addMessage('copilot', `Patch Error: ${err?.message || 'Unknown error'}`);
    } finally {
      setDroppedFileContent(null);
    }
  };

  const handleForgeAction = async () => {
    const fallbackTopic = [...messages].reverse().find(m => m.sender === 'user')?.text || "";
    const rawTopic = chatInput.trim() || fallbackTopic;
    if (!rawTopic) return;
    const stateContext = liveAppState ? `\n\nPrior Live App State Snapshot:\n${JSON.stringify(liveAppState, null, 2)}` : '';
    const promptText = `Create a complete, standalone interactive HTML portal with working JavaScript controls for: ${rawTopic}` + (droppedFileContent ? `\n\nDataset / File Context:\n${droppedFileContent}` : '') + stateContext;
    setChatInput('');
    addMessage('user', `[Forge Portal] ${rawTopic}`);

    try {
      const reply = await engine.execute(promptText);
      if (!reply.includes('Pipeline Diagnostic Notice')) {
        setCurrentHtml(reply);
        setForgingChars(null);
        setRenderKey(k => k + 1);
        setIsChatOpen(false);
        addMessage('copilot', 'Portal forged and live on canvas.');
      } else {
        addMessage('copilot', 'Failed to forge portal update.');
      }
    } catch (err: any) {
      addMessage('copilot', `Forge Error: ${err?.message || 'Unknown error'}`);
    } finally {
      setDroppedFileContent(null);
    }
  };

  const latestCopilotMsg = messages.filter(m => m.sender === 'copilot').slice(-1)[0]?.text;

  const sandboxDoc = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
      window.onerror = function(message, source, lineno) {
        window.parent.postMessage({ type: 'RUNTIME_ERROR', error: 'Line ' + lineno + ': ' + message }, '*');
        return true;
      };
    </script>
    <style>
      html, body { overflow-y: auto !important; height: auto !important; min-height: 100vh; margin: 0; padding: 0; background: #080B12; color: #e2e8f0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; letter-spacing: -0.01em; content-visibility: auto; }
      h1, h2, h3 { letter-spacing: -0.025em; font-weight: 700; }
      .font-mono, [data-pf-bind], [data-pf-formula] { font-variant-numeric: tabular-nums; }
      @keyframes pfFadeUp { from { opacity: 0; transform: translateY(12px) scale(0.99); } to { opacity: 1; transform: translateY(0) scale(1); } }
      .pf-flex-shell { display: flex; flex-direction: column; min-height: 100vh; width: 100%; background: radial-gradient(circle at 50% 0%, #1e1b4b 0%, #080b12 75%); }
      .pf-bento { display: grid; gap: 1rem; }
      .pf-panel { background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(16px); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 1rem; box-shadow: 0 10px 30px -10px rgba(0,0,0,0.5); }
      .pf-card { background: rgba(30, 41, 59, 0.5); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 0.75rem; transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
      .pf-card:hover { border-color: rgba(99, 102, 241, 0.4); transform: translateY(-2px); box-shadow: 0 8px 25px -5px rgba(99, 102, 241, 0.15); }
      .pf-card { position: relative; overflow: hidden; }
      .pf-card::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(320px circle at var(--mx, 50%) var(--my, 50%), rgba(99, 102, 241, 0.16), transparent 70%); opacity: 0; transition: opacity 0.25s ease; }
      .pf-card:hover::before { opacity: 1; }
      .pf-card.active { border-color: rgba(99, 102, 241, 0.85); background: rgba(49, 46, 129, 0.32); transform: scale(1.01); }
      .pf-bento { perspective: 1100px; }
      .pf-card { transform-style: preserve-3d; will-change: transform; }
      .pf-card:hover:not(.pf-expanded) { transform: translateY(-2px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); }
      .pf-card[data-pf-status="nominal"] { border-color: rgba(16, 185, 129, 0.45) !important; box-shadow: 0 0 24px -6px rgba(16, 185, 129, 0.22); }
      .pf-card[data-pf-status="nominal"]::before { background: radial-gradient(320px circle at var(--mx, 50%) var(--my, 50%), rgba(16, 185, 129, 0.18), transparent 70%); }
      .pf-card[data-pf-status="warning"] { border-color: rgba(245, 158, 11, 0.55) !important; box-shadow: 0 0 26px -6px rgba(245, 158, 11, 0.25); }
      .pf-card[data-pf-status="warning"]::before { background: radial-gradient(320px circle at var(--mx, 50%) var(--my, 50%), rgba(245, 158, 11, 0.2), transparent 70%); }
      .pf-card[data-pf-status="critical"] { border-color: rgba(244, 63, 94, 0.65) !important; box-shadow: 0 0 30px -6px rgba(244, 63, 94, 0.32); }
      .pf-card[data-pf-status="critical"]::before { background: radial-gradient(320px circle at var(--mx, 50%) var(--my, 50%), rgba(244, 63, 94, 0.22), transparent 70%); }
      @keyframes pfNextPulse { 0%, 100% { border-color: rgba(99, 102, 241, 0.25); } 50% { border-color: rgba(129, 140, 248, 0.75); } }
      .pf-next-hint { animation: pfNextPulse 2.2s ease-in-out infinite; }
      .pf-expanded { grid-column: 1 / -1 !important; flex: 1 1 100% !important; z-index: 20; transform: none !important; border-color: rgba(129, 140, 248, 0.75) !important; background: rgba(15, 23, 42, 0.92) !important; box-shadow: 0 20px 50px -12px rgba(79, 70, 229, 0.35) !important; transition: all 0.35s cubic-bezier(0.22, 1.35, 0.36, 1) !important; }
      body > * { animation: pfFadeUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) both; }
    </style>
  </head>
  <body class="bg-slate-950 text-slate-200 min-h-screen w-full">
    ${(currentHtml || '')}
    
    <!-- window.PF Intelligent Kernel Runtime -->
    <script>
      window.PF = {
        state: {},
        storageKey: 'PF_State_' + (document.title || 'App'),
        init() {
          try {
            const saved = localStorage.getItem(this.storageKey);
            if (saved) this.state = JSON.parse(saved);
          } catch(e) {}
          
          this.bindInputs();
          this.bindTriggers();
          this.bindMotionAndExpand();
          this.bindUniversalInteractivity();
          this.evalFormulas();
          this.evalStatusRules();
          this.setupCmdK();
          this.setupInspector();
          this.sync();
        },
        _hist: [],
        _future: [],
        _snapState() {
          try {
            this._hist.push(JSON.stringify(this.state));
            if (this._hist.length > 30) this._hist.shift();
            this._future = [];
          } catch {}
        },
        solveLinear(A, b) {
          const n = Array.isArray(b) ? b.length : 0;
          if (!n || !Array.isArray(A) || A.length !== n) return null;
          const M = A.map((row, i) => [...row.map(Number), Number(b[i])]);
          for (let i = 0; i < n; i++) {
            let maxRow = i;
            for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
            [M[i], M[maxRow]] = [M[maxRow], M[i]];
            if (Math.abs(M[i][i]) < 1e-12) return null;
            for (let k = i + 1; k < n; k++) {
              const f = M[k][i] / M[i][i];
              for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
            }
          }
          const x = new Array(n).fill(0);
          for (let i = n - 1; i >= 0; i--) {
            let sum = M[i][n];
            for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
            x[i] = sum / M[i][i];
          }
          return x;
        },
        correlate(xs, ys) {
          if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length || xs.length < 2) return 0;
          const n = xs.length;
          const mx = xs.reduce((a, b) => a + Number(b), 0) / n;
          const my = ys.reduce((a, b) => a + Number(b), 0) / n;
          let num = 0, dx2 = 0, dy2 = 0;
          for (let i = 0; i < n; i++) {
            const dx = Number(xs[i]) - mx, dy = Number(ys[i]) - my;
            num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
          }
          return (dx2 && dy2) ? +(num / Math.sqrt(dx2 * dy2)).toFixed(4) : 0;
        },
        toggleHud() {
          const existing = document.getElementById('pf-perf-hud');
          if (existing) { existing.remove(); return; }
          const hud = document.createElement('div');
          hud.id = 'pf-perf-hud';
          hud.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:9996;padding:6px 12px;border-radius:999px;background:rgba(15,23,42,0.88);backdrop-filter:blur(12px);border:1px solid rgba(99,102,241,0.4);color:#a5b4fc;font-family:monospace;font-size:11px;pointer-events:none;box-shadow:0 10px 25px rgba(0,0,0,0.5);';
          document.body.appendChild(hud);
          let frames = 0, last = performance.now(), fps = 60;
          const tick = (now) => {
            if (!document.body.contains(hud)) return;
            frames++;
            if (now - last >= 500) {
              fps = Math.round((frames * 1000) / (now - last));
              frames = 0; last = now;
              hud.textContent = 'PF KERNEL • ' + fps + ' FPS | State Keys: ' + Object.keys(window.PF.state).length + ' | Undo Depth: ' + window.PF._hist.length;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        solveLinear(A, b) {
          const n = Array.isArray(b) ? b.length : 0;
          if (!n || !Array.isArray(A) || A.length !== n) return null;
          const M = A.map((row, i) => [...row.map(Number), Number(b[i])]);
          for (let i = 0; i < n; i++) {
            let maxRow = i;
            for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
            [M[i], M[maxRow]] = [M[maxRow], M[i]];
            if (Math.abs(M[i][i]) < 1e-12) return null;
            for (let k = i + 1; k < n; k++) {
              const f = M[k][i] / M[i][i];
              for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
            }
          }
          const x = new Array(n).fill(0);
          for (let i = n - 1; i >= 0; i--) {
            let sum = M[i][n];
            for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
            x[i] = sum / M[i][i];
          }
          return x;
        },
        correlate(xs, ys) {
          if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length || xs.length < 2) return 0;
          const n = xs.length;
          const mx = xs.reduce((a, b) => a + Number(b), 0) / n;
          const my = ys.reduce((a, b) => a + Number(b), 0) / n;
          let num = 0, dx2 = 0, dy2 = 0;
          for (let i = 0; i < n; i++) {
            const dx = Number(xs[i]) - mx, dy = Number(ys[i]) - my;
            num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
          }
          return (dx2 && dy2) ? +(num / Math.sqrt(dx2 * dy2)).toFixed(4) : 0;
        },
        toggleHud() {
          const existing = document.getElementById('pf-perf-hud');
          if (existing) { existing.remove(); return; }
          const hud = document.createElement('div');
          hud.id = 'pf-perf-hud';
          hud.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:9996;padding:6px 12px;border-radius:999px;background:rgba(15,23,42,0.88);backdrop-filter:blur(12px);border:1px solid rgba(99,102,241,0.4);color:#a5b4fc;font-family:monospace;font-size:11px;pointer-events:none;box-shadow:0 10px 25px rgba(0,0,0,0.5);';
          document.body.appendChild(hud);
          let frames = 0, last = performance.now(), fps = 60;
          const tick = (now) => {
            if (!document.body.contains(hud)) return;
            frames++;
            if (now - last >= 500) {
              fps = Math.round((frames * 1000) / (now - last));
              frames = 0; last = now;
              hud.textContent = 'PF KERNEL • ' + fps + ' FPS | State Keys: ' + Object.keys(window.PF.state).length + ' | Undo Depth: ' + window.PF._hist.length;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        optimize(candidates, objectiveFn, constraintFn) {
          if (!Array.isArray(candidates) || candidates.length === 0) return null;
          let best = null, bestScore = -Infinity, feasibleCount = 0;
          for (let i = 0; i < candidates.length; i++) {
            const c = candidates[i];
            try {
              if (constraintFn && !constraintFn(c, this.state)) continue;
              feasibleCount++;
              const score = Number(objectiveFn(c, this.state));
              if (!isNaN(score) && score > bestScore) { bestScore = score; best = c; }
            } catch {}
          }
          return { best, bestScore: best ? bestScore : null, feasibleCount, totalEvaluated: candidates.length };
        },
        replayHistory(intervalMs = 300) {
          const frames = [...this._hist, JSON.stringify(this.state)];
          let idx = 0;
          const timer = setInterval(() => {
            if (idx >= frames.length) { clearInterval(timer); return; }
            try {
              this.state = JSON.parse(frames[idx++]);
              this.bindInputs(); this.evalFormulas(); this.evalStatusRules(); this.sync();
            } catch {}
          }, intervalMs);
          return () => clearInterval(timer);
        },
        undo() {
          if (this._hist.length === 0) return;
          try {
            this._future.push(JSON.stringify(this.state));
            this.state = JSON.parse(this._hist.pop());
            localStorage.setItem(this.storageKey, JSON.stringify(this.state));
            this.bindInputs(); this.evalFormulas(); this.evalStatusRules(); this.sync();
          } catch {}
        },
        forkScenario(name) {
          const key = this.storageKey + '_scenarios';
          let map = {};
          try { map = JSON.parse(localStorage.getItem(key) || '{}'); } catch {}
          map[name] = { ts: Date.now(), state: JSON.parse(JSON.stringify(this.state)) };
          try { localStorage.setItem(key, JSON.stringify(map)); } catch {}
          return map;
        },
        loadScenario(name) {
          const key = this.storageKey + '_scenarios';
          try {
            const map = JSON.parse(localStorage.getItem(key) || '{}');
            if (map[name]?.state) {
              this._snapState();
              this.state = map[name].state;
              localStorage.setItem(this.storageKey, JSON.stringify(this.state));
              this.bindInputs(); this.evalFormulas(); this.evalStatusRules(); this.sync();
            }
          } catch {}
        },
        compareScenarios(nameA, nameB) {
          const key = this.storageKey + '_scenarios';
          try {
            const map = JSON.parse(localStorage.getItem(key) || '{}');
            const a = map[nameA]?.state || {}, b = map[nameB]?.state || {};
            const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
            return keys.map(k => ({
              metric: k,
              [nameA]: a[k] ?? 0,
              [nameB]: b[k] ?? 0,
              delta: (!isNaN(Number(a[k])) && !isNaN(Number(b[k]))) ? +(Number(b[k]) - Number(a[k])).toFixed(4) : 'Changed'
            }));
          } catch { return []; }
        },
        redo() {
          if (this._future.length === 0) return;
          try {
            this._hist.push(JSON.stringify(this.state));
            this.state = JSON.parse(this._future.pop());
            localStorage.setItem(this.storageKey, JSON.stringify(this.state));
            this.bindInputs(); this.evalFormulas(); this.evalStatusRules(); this.sync();
          } catch {}
        },
        setState(key, val) {
          this._snapState();
          this.state[key] = val;
          try { localStorage.setItem(this.storageKey, JSON.stringify(this.state)); } catch(e) {}
          this.bindInputs();
          this.evalFormulas();
          this.evalStatusRules();
          this.sync();
        },
        _bus: (typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('portalforge_shared_bus') : null),
        broadcast(channel, data) {
          if (this._bus) this._bus.postMessage({ channel, data, from: document.title || 'Portal', ts: Date.now() });
        },
        onBroadcast(channel, fn) {
          if (!this._bus) return;
          this._bus.addEventListener('message', (e) => {
            if (e.data && e.data.channel === channel) fn(e.data.data, e.data);
          });
        },
        sync() {
          window.parent.postMessage({ type: 'PF_STATE_SYNC', state: this.state }, '*');
          if (this._bus) {
            try { this._bus.postMessage({ channel: 'PF_GLOBAL_STATE', data: this.state, from: document.title || 'Portal' }); } catch {}
          }
        },
        createMasterBus(ctx) {
          const shaper = ctx.createWaveShaper();
          const curve = new Float32Array(256);
          for (let i = 0; i < 256; i++) {
            const x = (i * 2) / 256 - 1;
            curve[i] = Math.tanh(x * 1.4);
          }
          shaper.curve = curve;
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -10;
          comp.knee.value = 12;
          comp.ratio.value = 6;
          comp.attack.value = 0.003;
          comp.release.value = 0.18;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          shaper.connect(comp);
          comp.connect(analyser);
          analyser.connect(ctx.destination);
          return { input: shaper, compressor: comp, analyser };
        },
        _audioCtx: null,
        _master: null,
        ensureAudio() {
          if (!this._audioCtx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            this._audioCtx = new AC();
            this._master = this.createMasterBus(this._audioCtx);
          }
          if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
          return { ctx: this._audioCtx, out: this._master.input, analyser: this._master.analyser };
        },
        playDrum(kind = 'kick', timeOffset = 0) {
          const { ctx, out } = this.ensureAudio();
          const t = ctx.currentTime + timeOffset;
          if (kind === 'kick' || kind === '808') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(kind === '808' ? 110 : 150, t);
            osc.frequency.exponentialRampToValueAtTime(kind === '808' ? 38 : 42, t + (kind === '808' ? 0.35 : 0.14));
            gain.gain.setValueAtTime(0.95, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + (kind === '808' ? 0.55 : 0.22));
            osc.connect(gain); gain.connect(out);
            osc.start(t); osc.stop(t + (kind === '808' ? 0.58 : 0.25));
          } else {
            const len = Math.floor(ctx.sampleRate * (kind === 'snare' ? 0.18 : 0.06));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            const flt = ctx.createBiquadFilter();
            flt.type = kind === 'snare' ? 'bandpass' : 'highpass';
            flt.frequency.value = kind === 'snare' ? 1800 : 7500;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(kind === 'snare' ? 0.65 : 0.32, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'snare' ? 0.18 : 0.06));
            noise.connect(flt); flt.connect(gain); gain.connect(out);
            noise.start(t);
          }
        },
        playNote(freq = 220, wave = 'triangle', dur = 0.28, timeOffset = 0) {
          const { ctx, out } = this.ensureAudio();
          const t = ctx.currentTime + timeOffset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.35, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(gain); gain.connect(out);
          osc.start(t); osc.stop(t + dur + 0.02);
        },
        exportWav(buffer, filename = 'portalforge-master.wav') {
          const numCh = buffer.numberOfChannels;
          const len = buffer.length * numCh * 2 + 44;
          const ab = new ArrayBuffer(len);
          const view = new DataView(ab);
          const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
          writeStr(0, 'RIFF');
          view.setUint32(4, len - 8, true);
          writeStr(8, 'WAVE');
          writeStr(12, 'fmt ');
          view.setUint32(16, 16, true);
          view.setUint16(20, 1, true);
          view.setUint16(22, numCh, true);
          view.setUint32(24, buffer.sampleRate, true);
          view.setUint32(28, buffer.sampleRate * numCh * 2, true);
          view.setUint16(32, numCh * 2, true);
          view.setUint16(34, 16, true);
          writeStr(36, 'data');
          view.setUint32(40, buffer.length * numCh * 2, true);
          let offset = 44;
          for (let i = 0; i < buffer.length; i++) {
            for (let ch = 0; ch < numCh; ch++) {
              const s = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
              view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
              offset += 2;
            }
          }
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
          a.download = filename;
          a.click();
        },
        exportFile(data, filename = 'portalforge-export.json', type = 'application/json') {
          let content = '';
          if (filename.endsWith('.csv') && Array.isArray(data) && data.length > 0) {
            const keys = Object.keys(data[0]);
            content = [keys.join(','), ...data.map(r => keys.map(k => JSON.stringify(r[k] ?? '')).join(','))].join('\n');
            type = 'text/csv';
          } else {
            content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
          }
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([content], { type }));
          a.download = filename;
          a.click();
        },
        drawSparkline(canvasOrId, values, color = '#818cf8') {
          const c = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
          if (!c || !c.getContext || !Array.isArray(values) || values.length < 2) return;
          const ctx = c.getContext('2d');
          const w = c.width || c.clientWidth || 300;
          const h = c.height || c.clientHeight || 80;
          c.width = w; c.height = h;
          ctx.clearRect(0, 0, w, h);
          const min = Math.min(...values), max = Math.max(...values);
          const span = (max - min) || 1;
          ctx.beginPath();
          values.forEach((v, i) => {
            const x = (i / (values.length - 1)) * w;
            const y = h - ((v - min) / span) * (h * 0.8) - h * 0.1;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        },
        query(rows, opts = {}) {
          if (!Array.isArray(rows)) return [];
          let res = opts.where ? rows.filter(opts.where) : [...rows];
          if (opts.sortBy) {
            const k = opts.sortBy, dir = opts.desc ? -1 : 1;
            res.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir);
          }
          if (opts.groupBy) {
            const map = {};
            res.forEach(r => {
              const g = String(r[opts.groupBy] ?? 'Other');
              if (!map[g]) map[g] = { [opts.groupBy]: g, count: 0, sum: 0 };
              map[g].count += 1;
              if (opts.sumField) map[g].sum += Number(r[opts.sumField] || 0);
            });
            res = Object.values(map);
          }
          return opts.limit ? res.slice(0, opts.limit) : res;
        },
        renderHeatmap(canvasOrId, matrix = []) {
          const c = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
          if (!c || !c.getContext || !Array.isArray(matrix) || matrix.length === 0) return null;
          const ctx = c.getContext('2d');
          const rows = matrix.length, cols = Array.isArray(matrix[0]) ? matrix[0].length : 0;
          if (!cols) return null;
          const flat = matrix.flat().map(Number).filter(v => !isNaN(v));
          const min = Math.min(...flat), max = Math.max(...flat), span = (max - min) || 1;
          const w = c.clientWidth || 420, h = c.clientHeight || 180;
          c.width = w; c.height = h;
          const cw = w / cols, ch = h / rows;
          for (let r = 0; r < rows; r++) {
            for (let col = 0; col < cols; col++) {
              const t = Math.max(0, Math.min(1, ((Number(matrix[r][col]) || 0) - min) / span));
              const red = Math.round(25 + t * 215);
              const grn = Math.round(185 - Math.abs(t - 0.5) * 180);
              const blu = Math.round(240 - t * 170);
              ctx.fillStyle = 'rgba(' + red + ',' + grn + ',' + blu + ',0.88)';
              ctx.fillRect(col * cw + 1, r * ch + 1, Math.max(1, cw - 2), Math.max(1, ch - 2));
            }
          }
        },
        startTour(customSteps) {
          const prev = document.getElementById('pf-tour-overlay');
          if (prev) prev.remove();
          const targets = Array.isArray(customSteps) && customSteps.length > 0
            ? customSteps
            : Array.from(document.querySelectorAll('[data-pf-tour], .pf-card, [data-pf-trigger], canvas')).slice(0, 8).map((el, i) => ({
                el,
                title: el.getAttribute('data-pf-tour-title') || el.querySelector('h1,h2,h3,h4,.font-bold')?.textContent?.trim() || ('Module ' + (i + 1)),
                text: el.getAttribute('data-pf-tour') || (el.tagName === 'CANVAS' ? 'Real-time GPU/Canvas telemetry visualizer synced with live app state.' : el.hasAttribute('data-pf-trigger') ? 'Interactive view trigger — click to switch active module state.' : 'Interactive operational module — hover for 3D tilt, double-click to expand full-width.')
              }));
          if (!targets.length) return;
          let step = 0;

          const overlay = document.createElement('div');
          overlay.id = 'pf-tour-overlay';
          overlay.style.cssText = 'position:fixed;inset:0;z-index:9997;pointer-events:none;';

          const spot = document.createElement('div');
          spot.style.cssText = 'position:fixed;border:2px solid #818cf8;border-radius:14px;box-shadow:0 0 0 9999px rgba(4,6,14,0.76), 0 0 35px rgba(99,102,241,0.55);transition:all 0.38s cubic-bezier(0.22, 1.25, 0.36, 1);pointer-events:none;';

          const card = document.createElement('div');
          card.style.cssText = 'position:fixed;width:300px;background:rgba(15,23,42,0.96);backdrop-filter:blur(16px);border:1px solid rgba(129,140,248,0.5);border-radius:14px;padding:14px 16px;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 24px 48px -12px rgba(0,0,0,0.8);transition:all 0.38s cubic-bezier(0.22, 1.25, 0.36, 1);pointer-events:auto;';

          overlay.appendChild(spot);
          overlay.appendChild(card);
          document.body.appendChild(overlay);

          const renderStep = () => {
            const item = targets[step];
            const el = typeof item.el === 'string' ? document.querySelector(item.el) : item.el;
            if (!el) { overlay.remove(); return; }
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const r = el.getBoundingClientRect();
            const pad = 6;
            spot.style.left = Math.max(4, r.left - pad) + 'px';
            spot.style.top = Math.max(4, r.top - pad) + 'px';
            spot.style.width = (r.width + pad * 2) + 'px';
            spot.style.height = (r.height + pad * 2) + 'px';

            const topPos = (r.bottom + 165 < window.innerHeight) ? (r.bottom + 14) : Math.max(14, r.top - 155);
            const leftPos = Math.min(window.innerWidth - 316, Math.max(14, r.left));
            card.style.top = topPos + 'px';
            card.style.left = leftPos + 'px';

            card.innerHTML = '';
            const hdr = document.createElement('div');
            hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:10px;font-family:monospace;color:#818cf8;text-transform:uppercase;letter-spacing:0.06em;';
            hdr.textContent = 'Interactive Walkthrough • Step ' + (step + 1) + ' / ' + targets.length;

            const ttl = document.createElement('div');
            ttl.style.cssText = 'font-size:13px;font-weight:700;color:#f8fafc;margin-bottom:4px;';
            ttl.textContent = item.title;

            const desc = document.createElement('div');
            desc.style.cssText = 'font-size:11.5px;line-height:1.45;color:#cbd5e1;margin-bottom:12px;';
            desc.textContent = item.text;

            const nav = document.createElement('div');
            nav.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';

            const closeBtn = document.createElement('button');
            closeBtn.textContent = 'Exit';
            closeBtn.style.cssText = 'padding:4px 10px;border-radius:7px;background:#1e293b;color:#94a3b8;border:1px solid #334155;font-size:11px;cursor:pointer;';
            closeBtn.onclick = () => overlay.remove();

            const rightBtns = document.createElement('div');
            rightBtns.style.cssText = 'display:flex;gap:6px;';

            if (step > 0) {
              const prevBtn = document.createElement('button');
              prevBtn.textContent = 'Prev';
              prevBtn.style.cssText = 'padding:4px 10px;border-radius:7px;background:#1e293b;color:#e2e8f0;border:1px solid #334155;font-size:11px;cursor:pointer;';
              prevBtn.onclick = () => { step--; renderStep(); };
              rightBtns.appendChild(prevBtn);
            }

            const nextBtn = document.createElement('button');
            nextBtn.textContent = step === targets.length - 1 ? 'Finish' : 'Next →';
            nextBtn.style.cssText = 'padding:4px 12px;border-radius:7px;background:#4f46e5;color:#fff;border:none;font-size:11px;font-weight:600;cursor:pointer;';
            nextBtn.onclick = () => {
              if (step < targets.length - 1) { step++; renderStep(); }
              else overlay.remove();
            };
            rightBtns.appendChild(nextBtn);

            nav.appendChild(closeBtn);
            nav.appendChild(rightBtns);
            card.appendChild(hdr);
            card.appendChild(ttl);
            card.appendChild(desc);
            card.appendChild(nav);
          };
          renderStep();
        },
        morphLayout(mutateFn) {
          const cards = Array.from(document.querySelectorAll('.pf-card'));
          const first = new Map(cards.map(el => [el, el.getBoundingClientRect()]));
          if (typeof mutateFn === 'function') mutateFn();
          requestAnimationFrame(() => {
            cards.forEach(el => {
              const prev = first.get(el);
              const next = el.getBoundingClientRect();
              if (!prev || !next.width || !next.height) return;
              const dx = prev.left - next.left, dy = prev.top - next.top;
              const sw = prev.width / next.width, sh = prev.height / next.height;
              if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sw - 1) < 0.01 && Math.abs(sh - 1) < 0.01) return;
              el.style.transition = 'none';
              el.style.transformOrigin = 'top left';
              el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sw + ',' + sh + ')';
              requestAnimationFrame(() => {
                el.style.transition = 'transform 0.36s cubic-bezier(0.22, 1.25, 0.36, 1)';
                el.style.transform = '';
              });
            });
          });
        },
        renderTopology(canvasOrId, nodes = [], edges = []) {
          const c = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
          if (!c || !c.getContext) return null;
          const ctx = c.getContext('2d');
          let alive = true, t = 0, hoverIdx = -1;
          c.addEventListener('pointermove', (e) => {
            const r = c.getBoundingClientRect();
            const mx = e.clientX - r.left, my = e.clientY - r.top;
            hoverIdx = nodes.findIndex(n => Math.hypot((n.x || 0) * c.width - mx, (n.y || 0) * c.height - my) < 26);
          });
          const draw = () => {
            if (!alive || !document.body.contains(c)) return;
            const w = c.clientWidth || 480, h = c.clientHeight || 220;
            if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
            ctx.clearRect(0, 0, w, h);
            t += 0.015;
            edges.forEach(([a, b]) => {
              const na = nodes[a], nb = nodes[b];
              if (!na || !nb) return;
              const x1 = na.x * w, y1 = na.y * h, x2 = nb.x * w, y2 = nb.y * h;
              ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
              ctx.strokeStyle = (hoverIdx === a || hoverIdx === b) ? 'rgba(129,140,248,0.75)' : 'rgba(148,163,184,0.22)';
              ctx.lineWidth = (hoverIdx === a || hoverIdx === b) ? 2 : 1.2;
              ctx.stroke();
              const p = (t % 1);
              ctx.beginPath();
              ctx.arc(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, 2.5, 0, Math.PI * 2);
              ctx.fillStyle = '#34d399';
              ctx.fill();
            });
            nodes.forEach((n, i) => {
              const x = n.x * w, y = n.y * h, active = i === hoverIdx;
              ctx.beginPath(); ctx.arc(x, y, active ? 15 : 12, 0, Math.PI * 2);
              ctx.fillStyle = active ? 'rgba(99,102,241,0.35)' : 'rgba(15,23,42,0.9)';
              ctx.fill();
              ctx.strokeStyle = active ? '#818cf8' : (n.color || '#6366f1');
              ctx.lineWidth = 2; ctx.stroke();
              ctx.fillStyle = '#e2e8f0'; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
              ctx.fillText(String(n.label || ('Node ' + (i + 1))), x, y + 26);
            });
            requestAnimationFrame(draw);
          };
          requestAnimationFrame(draw);
          return () => { alive = false; };
        },
        renderParticles(canvasOrId, count = 42) {
          const c = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
          if (!c || !c.getContext) return null;
          const ctx = c.getContext('2d');
          let alive = true, mx = -999, my = -999;
          c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; });
          c.addEventListener('pointerleave', () => { mx = -999; my = -999; });
          const pts = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.002, vy: (Math.random() - 0.5) * 0.002 }));
          const draw = () => {
            if (!alive || !document.body.contains(c)) return;
            const w = c.clientWidth || 480, h = c.clientHeight || 180;
            if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
            ctx.clearRect(0, 0, w, h);
            pts.forEach((p, i) => {
              p.x = (p.x + p.vx + 1) % 1; p.y = (p.y + p.vy + 1) % 1;
              const px = p.x * w, py = p.y * h;
              pts.slice(i + 1).forEach(q => {
                const d = Math.hypot(px - q.x * w, py - q.y * h);
                if (d < 95) {
                  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(q.x * w, q.y * h);
                  ctx.strokeStyle = 'rgba(99,102,241,' + (1 - d / 95) * 0.28 + ')';
                  ctx.stroke();
                }
              });
              if (Math.hypot(px - mx, py - my) < 120) {
                ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(mx, my);
                ctx.strokeStyle = 'rgba(52,211,153,0.4)'; ctx.stroke();
              }
              ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2);
              ctx.fillStyle = '#818cf8'; ctx.fill();
            });
            requestAnimationFrame(draw);
          };
          requestAnimationFrame(draw);
          return () => { alive = false; };
        },
        mountShader(canvasOrId, mode = 'aurora') {
          const c = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
          if (!c) return null;
          const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
          if (!gl) return null;
          const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
          const fs = 'precision mediump float;uniform float t;uniform vec2 r;uniform float u_val;
void main(){vec2 uv=(gl_FragCoord.xy*2.-r)/min(r.x,r.y);for(float i=1.;i<5.;i++){uv.x+=0.35/i*sin(i*3.0*uv.y+t*(0.8+u_val*0.5)+i);uv.y+=0.35/i*cos(i*3.0*uv.x+t*(0.7+u_val*0.5)+i);}float glow=abs(sin(uv.x+uv.y+t*0.5));vec3 col=mix(vec3(0.12,0.16,0.45),vec3(0.38,0.42,0.98),glow);col=mix(col,vec3(0.06,0.72,0.55),clamp(u_val*0.6,0.,0.85)*sin(uv.y*2.+t));gl_FragColor=vec4(col*0.85,1.);}';
          const compile = (type, src) => {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            return sh;
          };
          const prog = gl.createProgram();
          gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
          gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
          gl.linkProgram(prog);
          gl.useProgram(prog);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, 'p');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          const uT = gl.getUniformLocation(prog, 't');
          const uR = gl.getUniformLocation(prog, 'r');
          const uV = gl.getUniformLocation(prog, 'u_val');
          let alive = true, start = performance.now();
          const frame = (now) => {
            if (!alive || !document.body.contains(c)) return;
            const w = c.clientWidth || 400, h = c.clientHeight || 180;
            if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
            gl.uniform1f(uT, (now - start) * 0.001);
            gl.uniform2f(uR, w, h);
            const dyn = Number(this.state.intensity ?? this.state.energy ?? this.state.rate ?? 0.5);
            gl.uniform1f(uV, isNaN(dyn) ? 0.5 : Math.max(0.1, Math.min(2.0, dyn)));
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
          return () => { alive = false; };
        },
        async packageRelease(appName = 'PortalForge-App') {
          const raw = document.documentElement.outerHTML;
          let sha256 = 'local-unhashed';
          try {
            if (crypto?.subtle) {
              const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
              sha256 = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
            }
          } catch {}
          const banner = '<!-- PORTALFORGE VERIFIED RELEASE | App: ' + appName + ' | SHA-256: ' + sha256 + ' | Built: ' + new Date().toISOString() + ' -->\n';
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([banner + raw], { type: 'text/html' }));
          a.download = appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-release.html';
          a.click();
          return { appName, sha256 };
        },
        runWorker(computeFn, payload) {
          return new Promise((resolve, reject) => {
            try {
              const code = 'self.onmessage = async (e) => { try { const fn = (' + computeFn.toString() + '); const res = await fn(e.data); self.postMessage({ ok: true, res }); } catch (err) { self.postMessage({ ok: false, err: err.message }); } };';
              const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
              const w = new Worker(url);
              w.onmessage = (e) => { w.terminate(); URL.revokeObjectURL(url); e.data.ok ? resolve(e.data.res) : reject(new Error(e.data.err)); };
              w.onerror = (err) => { w.terminate(); URL.revokeObjectURL(url); reject(err); };
              w.postMessage(payload);
            } catch (e) { reject(e); }
          });
        },
        simulate(stepFn, iterations = 400) {
          const out = [];
          for (let i = 0; i < iterations; i++) {
            try {
              const v = Number(stepFn(i, this.state));
              if (!isNaN(v)) out.push(v);
            } catch {}
          }
          if (out.length === 0) return { min: 0, p10: 0, median: 0, mean: 0, p90: 0, max: 0, samples: [] };
          out.sort((a, b) => a - b);
          const pick = (q) => out[Math.min(out.length - 1, Math.floor(q * out.length))];
          const mean = out.reduce((a, b) => a + b, 0) / out.length;
          return { min: out[0], p10: pick(0.1), median: pick(0.5), mean, p90: pick(0.9), max: out[out.length - 1], samples: out.filter((_, idx) => idx % Math.max(1, Math.floor(out.length / 40)) === 0) };
        },
        askAi(prompt) {
          window.parent.postMessage({ type: 'PF_IN_APP_AI', prompt }, '*');
        },
        addRecord(listKey, record, tableContainerId) {
          if (!Array.isArray(this.state[listKey])) this.state[listKey] = [];
          this.state[listKey] = [{ id: Date.now(), ...record }, ...this.state[listKey]];
          try { localStorage.setItem(this.storageKey, JSON.stringify(this.state)); } catch(e) {}
          if (tableContainerId) this.renderTable(tableContainerId, this.state[listKey]);
          this.evalFormulas();
          this.evalStatusRules();
          this.sync();
          return this.state[listKey];
        },
        renderTable(containerOrId, rows) {
          const el = typeof containerOrId === 'string' ? document.getElementById(containerOrId) : containerOrId;
          if (!el || !Array.isArray(rows) || rows.length === 0) return;
          const cols = Object.keys(rows[0]);
          el.innerHTML = '';
          const search = document.createElement('input');
          search.placeholder = 'Filter ' + rows.length + ' records...';
          search.style.cssText = 'width:100%;margin-bottom:0.5rem;padding:0.4rem 0.65rem;border-radius:0.5rem;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.1);color:#e2e8f0;font-size:12px;outline:none;';
          const wrap = document.createElement('div');
          wrap.style.cssText = 'overflow-x:auto;border:1px solid rgba(255,255,255,0.08);border-radius:0.75rem;';
          const tbl = document.createElement('table');
          tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;text-align:left;font-variant-numeric:tabular-nums;';
          const thead = document.createElement('thead');
          const trH = document.createElement('tr');
          cols.forEach(c => {
            const th = document.createElement('th');
            th.textContent = c;
            th.style.cssText = 'padding:0.5rem 0.75rem;background:rgba(30,41,59,0.7);color:#94a3b8;font-size:10px;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid rgba(255,255,255,0.08);';
            trH.appendChild(th);
          });
          thead.appendChild(trH);
          const tbody = document.createElement('tbody');
          const paint = (q) => {
            tbody.innerHTML = '';
            const term = (q || '').toLowerCase();
            rows.filter(r => !term || cols.some(c => String(r[c] ?? '').toLowerCase().includes(term))).forEach(r => {
              const tr = document.createElement('tr');
              tr.style.cssText = 'border-bottom:1px solid rgba(255,255,255,0.04);';
              cols.forEach(c => {
                const td = document.createElement('td');
                td.textContent = String(r[c] ?? '');
                td.style.cssText = 'padding:0.45rem 0.75rem;color:#e2e8f0;';
                tr.appendChild(td);
              });
              tbody.appendChild(tr);
            });
          };
          search.addEventListener('input', (e) => paint(e.target.value));
          paint('');
          tbl.appendChild(thead);
          tbl.appendChild(tbody);
          wrap.appendChild(tbl);
          el.appendChild(search);
          el.appendChild(wrap);
        },
        _streams: [],
        connectStream(source, intervalMs = 1500) {
          const id = setInterval(async () => {
            try {
              const patch = typeof source === 'function'
                ? await source(this.state)
                : await (await fetch(source)).json();
              if (patch && typeof patch === 'object') {
                Object.assign(this.state, patch);
                this.bindInputs();
                this.evalFormulas();
                this.evalStatusRules();
                this.sync();
              }
            } catch {}
          }, intervalMs);
          this._streams.push(id);
          return () => clearInterval(id);
        },
        evalStatusRules() {
          document.querySelectorAll('[data-pf-status-expr]').forEach(el => {
            const expr = el.getAttribute('data-pf-status-expr');
            if (!expr) return;
            try {
              const keys = Object.keys(this.state);
              const vals = keys.map(k => {
                const v = this.state[k];
                return (v !== '' && !isNaN(Number(v)) && typeof v !== 'boolean') ? Number(v) : v;
              });
              const fn = new Function(...keys, 'return (' + expr + ');');
              const res = fn(...vals);
              if (res === 'nominal' || res === 'warning' || res === 'critical') {
                el.setAttribute('data-pf-status', res);
              }
            } catch {}
          });
        },
        async callRelay(route, payload = {}, relayUrl = 'http://localhost:8787/relay') {
          const res = await fetch(relayUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ route, payload })
          });
          const data = await res.json();
          if (data && typeof data === 'object' && data.statePatch) {
            Object.assign(this.state, data.statePatch);
            this.bindInputs();
            this.evalFormulas();
            this.evalStatusRules();
            this.sync();
          }
          return data;
        },
        bindMotionAndExpand() {
          document.querySelectorAll('.pf-card, [data-pf-expand]').forEach(card => {
            if (card._pfMotion) return;
            card._pfMotion = true;
            card.addEventListener('pointermove', (e) => {
              const rect = card.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              card.style.setProperty('--mx', x + 'px');
              card.style.setProperty('--my', y + 'px');
              const rx = (((y / rect.height) - 0.5) * -4).toFixed(2);
              const ry = (((x / rect.width) - 0.5) * 4).toFixed(2);
              card.style.setProperty('--rx', rx + 'deg');
              card.style.setProperty('--ry', ry + 'deg');
            });
            card.addEventListener('pointerleave', () => {
              card.style.setProperty('--rx', '0deg');
              card.style.setProperty('--ry', '0deg');
            });
            card.addEventListener('dblclick', () => {
              card.classList.toggle('pf-expanded');
            });
          });
          document.querySelectorAll('[data-pf-expand]').forEach(el => {
            if (el._pfExpBound) return;
            el._pfExpBound = true;
            el.addEventListener('click', () => {
              const allTrigs = Array.from(document.querySelectorAll('[data-pf-trigger]'));
              allTrigs.forEach(t => t.classList.remove('pf-next-hint'));
              const nextTrig = allTrigs[allTrigs.indexOf(el) + 1];
              if (nextTrig) nextTrig.classList.add('pf-next-hint');
              const wasExpanded = el.classList.contains('pf-expanded');
              document.querySelectorAll('.pf-expanded').forEach(x => x.classList.remove('pf-expanded'));
              if (!wasExpanded) el.classList.add('pf-expanded');
            });
          });
        },
        bindInputs() {
          document.querySelectorAll('[data-pf-model]').forEach(el => {
            const key = el.getAttribute('data-pf-model');
            if (this.state[key] !== undefined && el.value !== String(this.state[key])) {
              if (el.type === 'checkbox') el.checked = !!this.state[key];
              else el.value = this.state[key];
            }
            if (!el._pfBound) {
              el._pfBound = true;
              el.addEventListener('input', (e) => {
                const val = el.type === 'checkbox' ? el.checked : el.value;
                this.setState(key, val);
              });
              el.addEventListener('change', (e) => {
                const val = el.type === 'checkbox' ? el.checked : el.value;
                this.setState(key, val);
              });
            }
          });

          document.querySelectorAll('[data-pf-bind]').forEach(el => {
            const key = el.getAttribute('data-pf-bind');
            if (this.state[key] !== undefined) {
              el.textContent = this.state[key];
            }
          });
        },
        bindTriggers() {
          document.querySelectorAll('[data-pf-trigger]').forEach(el => {
            if (!el._pfTriggerBound) {
              el._pfTriggerBound = true;
              el.addEventListener('click', () => {
                const targetView = el.getAttribute('data-pf-trigger');
                document.querySelectorAll('[data-pf-view]').forEach(v => {
                  if (v.getAttribute('data-pf-view') === targetView) {
                    v.style.display = '';
                    v.classList.remove('hidden');
                  } else {
                    v.style.display = 'none';
                    v.classList.add('hidden');
                  }
                });
                document.querySelectorAll('[data-pf-trigger]').forEach(t => {
                  if (t.getAttribute('data-pf-trigger') === targetView) t.classList.add('active');
                  else t.classList.remove('active');
                });
              });
            }
          });
        },
        evalFormulas() {
          document.querySelectorAll('[data-pf-formula]').forEach(el => {
            const expr = el.getAttribute('data-pf-formula');
            try {
              const fn = new Function('state', 'with(state) { return (' + expr + '); }');
              const res = fn(this.state);
              if (res !== undefined) el.textContent = res;
            } catch(e) {}
          });
        },
        bindUniversalInteractivity() {
          const cards = Array.from(document.querySelectorAll('.pf-card, [data-pf-card]'));
          if (cards.length > 0) {
            cards.forEach((card, idx) => {
              if (card._pfUniBound) return;
              card._pfUniBound = true;
              if (!card.style.cursor) card.style.cursor = 'pointer';
              card.addEventListener('click', (e) => {
                if (e.target && e.target.closest && e.target.closest('input, select, textarea, button, a')) return;
                if (card.hasAttribute('data-pf-trigger') || card.hasAttribute('data-pf-expand')) return;
                const wasActive = card.classList.contains('active');
                cards.forEach(c => c.classList.remove('active'));
                if (!wasActive) {
                  card.classList.add('active');
                  const title = card.querySelector('h1,h2,h3,h4,.font-bold')?.textContent?.trim() || ('Module ' + (idx + 1));
                  const log = document.getElementById('pf-live-log');
                  if (log) {
                    const row = document.createElement('div');
                    row.className = 'text-xs font-mono text-indigo-300 py-1 border-b border-white/5';
                    row.textContent = '[' + new Date().toLocaleTimeString() + '] Selected: ' + title;
                    log.prepend(row);
                  }
                }
              });
            });
          }
        },
        setupInspector() {
          let active = false;
          const box = document.createElement('div');
          box.style.cssText = 'display:none;position:fixed;pointer-events:none;z-index:9998;border:2px solid #818cf8;background:rgba(99,102,241,0.12);border-radius:6px;transition:all 0.08s ease;';
          document.body.appendChild(box);
          window.addEventListener('message', (e) => {
            if (e.data?.type === 'PF_START_TOUR') {
              window.PF.startTour();
            }
            if (e.data?.type === 'PF_TOGGLE_INSPECT') {
              active = !!e.data.enabled;
              if (!active) box.style.display = 'none';
            }
          });
          document.addEventListener('pointermove', (e) => {
            if (!active) return;
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || el === box || el === document.body || el === document.documentElement) return;
            const r = el.getBoundingClientRect();
            box.style.display = 'block';
            box.style.left = r.left + 'px';
            box.style.top = r.top + 'px';
            box.style.width = r.width + 'px';
            box.style.height = r.height + 'px';
          }, true);
          document.addEventListener('click', (e) => {
            if (!active) return;
            e.preventDefault();
            e.stopPropagation();
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || el === box) return;
            active = false;
            box.style.display = 'none';
            const tag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0,2).join('.') : '');
            window.parent.postMessage({ type: 'PF_ELEMENT_PICKED', tag, snippet: el.outerHTML.slice(0, 600) }, '*');
          }, true);
        },
        setupCmdK() {
          if (document.getElementById('pf-cmdk-modal')) return;
          const modal = document.createElement('div');
          modal.id = 'pf-cmdk-modal';
          modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:9999;background:rgba(5,8,17,0.8);backdrop-filter:blur(8px);align-items:center;justify-content:center;padding:1rem;';

          const box = document.createElement('div');
          box.style.cssText = 'width:100%;max-width:32rem;background:#0f172a;border:1px solid rgba(99,102,241,0.4);border-radius:1rem;box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);overflow:hidden;';

          const top = document.createElement('div');
          top.style.cssText = 'padding:0.75rem 1rem;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;gap:0.5rem;';

          const badge = document.createElement('span');
          badge.style.cssText = 'color:#818cf8;font-size:12px;font-family:monospace;';
          badge.textContent = 'PF KERNEL';

          const input = document.createElement('input');
          input.id = 'pf-cmdk-input';
          input.type = 'text';
          input.placeholder = 'Type a view or action...';
          input.style.cssText = 'width:100%;background:transparent;border:none;outline:none;color:#f1f5f9;font-size:13px;';

          const results = document.createElement('div');
          results.id = 'pf-cmdk-results';
          results.style.cssText = 'max-height:16rem;overflow-y:auto;padding:0.5rem;display:flex;flex-direction:column;gap:0.25rem;';

          top.appendChild(badge);
          top.appendChild(input);
          box.appendChild(top);
          box.appendChild(results);
          modal.appendChild(box);
          document.body.appendChild(modal);

          const renderCmdKResults = (query) => {
            results.innerHTML = '';
            const triggers = Array.from(document.querySelectorAll('[data-pf-trigger], .pf-card'));
            const q = (query || '').toLowerCase();
            const matches = triggers.filter(t =>
              (t.textContent || '').toLowerCase().includes(q) ||
              (t.getAttribute('data-pf-trigger') || '').toLowerCase().includes(q)
            ).slice(0, 12);

            if (matches.length === 0) {
              const empty = document.createElement('div');
              empty.style.cssText = 'padding:0.75rem;color:#64748b;font-size:12px;text-align:center;';
              empty.textContent = 'No matching views or modules';
              results.appendChild(empty);
              return;
            }

            matches.forEach(t => {
              const item = document.createElement('div');
              item.style.cssText = 'padding:0.5rem 0.75rem;border-radius:0.5rem;cursor:pointer;font-size:12px;color:#e2e8f0;display:flex;align-items:center;justify-content:space-between;';
              const lbl = document.createElement('span');
              lbl.textContent = (t.getAttribute('data-pf-trigger') || t.querySelector('h1,h2,h3,h4')?.textContent || t.textContent || 'Module').trim().slice(0, 48);
              const tag = document.createElement('span');
              tag.style.cssText = 'color:#64748b;font-size:10px;font-family:monospace;';
              tag.textContent = t.hasAttribute('data-pf-trigger') ? 'View' : 'Card';
              item.appendChild(lbl);
              item.appendChild(tag);
              item.onmouseenter = () => { item.style.background = 'rgba(99,102,241,0.2)'; };
              item.onmouseleave = () => { item.style.background = 'transparent'; };
              item.onclick = () => {
                t.click();
                modal.style.display = 'none';
              };
              results.appendChild(item);
            });
          };

          window.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
              e.preventDefault();
              modal.style.display = modal.style.display === 'flex' ? 'none' : 'flex';
              if (modal.style.display === 'flex') {
                input.value = '';
                renderCmdKResults('');
                input.focus();
              }
            } else if (e.altKey && e.code === 'KeyP') {
              e.preventDefault();
              window.PF.toggleHud();
            } else if (e.altKey && e.code === 'KeyP') {
              e.preventDefault();
              window.PF.toggleHud();
            } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !['INPUT','TEXTAREA'].includes(document.activeElement?.tagName || '')) {
              e.preventDefault();
              if (e.shiftKey) window.PF.redo(); else window.PF.undo();
            } else if (e.key === 'Escape') {
              modal.style.display = 'none';
            }
          });

          modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
          });

          input.addEventListener('input', (e) => renderCmdKResults(e.target.value));
        }
      };
      if (document.readyState === 'complete') window.PF.init();
      else window.addEventListener('DOMContentLoaded', () => window.PF.init());
    </script>
  </body>
</html>`;

  return (
    <div 
      className="flex-1 w-full h-full flex flex-col bg-[#080B12] overflow-hidden relative"
      onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="absolute inset-0 z-50 bg-indigo-950/80 backdrop-blur-md flex flex-col items-center justify-center border-4 border-dashed border-indigo-500 text-indigo-200 gap-2">
          <FileUp size={48} className="animate-bounce text-indigo-400" />
          <span className="text-lg font-bold">Drop file to analyze into Portal Engine</span>
        </div>
      )}

      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-900 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-2">
          <span>Live Render Portal</span>
          {pins.length > 0 && (
            <div className="flex items-center gap-1 ml-4">
              {pins.map(p => (
                <div key={p.id} className="flex items-center gap-0.5 px-2 py-0.5 bg-indigo-950 border border-indigo-500/40 text-indigo-300 rounded text-[10px]">
                  <button
                    onClick={() => { setCurrentHtml(p.html); setRenderKey(k => k + 1); }}
                    className="hover:text-white transition-colors"
                    title="Restore Snapshot"
                  >
                    {p.name}
                  </button>
                  <button
                    onClick={(e) => handleRemovePin(p.id, e)}
                    className="ml-1 text-indigo-400/70 hover:text-red-400 transition-colors"
                    title="Delete Snapshot"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              iframeRef.current?.contentWindow?.postMessage({ type: 'PF_START_TOUR' }, '*');
            }}
            className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600/30 text-indigo-300 border border-slate-700 hover:border-indigo-500/40 transition-colors"
            title="Launch GPU Spotlight UX Walkthrough of Active App"
          >
            <Compass size={12} /> Tour
          </button>
          <button
            onClick={() => {
              const next = !isInspecting;
              setIsInspecting(next);
              iframeRef.current?.contentWindow?.postMessage({ type: 'PF_TOGGLE_INSPECT', enabled: next }, '*');
            }}
            className={`flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg border transition-colors ${
              isInspecting
                ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title="Point-and-Click Component Inspector"
          >
            <Crosshair size={12} /> {isInspecting ? 'Click Element...' : 'Inspect'}
          </button>
          <button
            onClick={handlePinSnapshot}
            className="flex items-center gap-1 text-slate-300 hover:text-indigo-300 text-[10px] bg-slate-800 px-2 py-1 rounded transition-colors"
            title="Pin current state snapshot"
          >
            <Pin size={12} /> Pin Snapshot
          </button>
          <button
            onClick={handleExportSnapshot}
            className="flex items-center gap-1 text-slate-300 hover:text-indigo-300 text-[10px] bg-slate-800 px-2 py-1 rounded transition-colors"
            title="Export Live HTML Snapshot"
          >
            <Download size={12} /> Export HTML
          </button>
          {latestCopilotMsg && (
            <button
              onClick={() => (window as any).voiceSpeak?.(latestCopilotMsg)}
              className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 text-[10px]"
              title="Replay Co-Pilot Voice"
            >
              <MessageSquare size={12} /> Replay Comms
            </button>
          )}
          <button onClick={() => setRenderKey(k => k + 1)} className="hover:text-white transition-colors" title="Reload Portal">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 relative">
        {forgingChars !== null && (
          <div className="absolute top-4 right-4 z-30 flex items-center gap-2.5 bg-slate-900/90 border border-indigo-500/40 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-2xl pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping"></div>
            <span className="text-xs font-mono text-indigo-200">Forging UI • {forgingChars} chars</span>
          </div>
        )}

        {droppedFileContent && (
          <div className="absolute top-4 left-4 z-30 flex items-center gap-2 bg-indigo-950/90 border border-indigo-500/50 px-3 py-1.5 rounded-lg text-xs text-indigo-200 font-mono">
            <FileUp size={14} className="text-indigo-400" />
            <span>File attached & ready</span>
            <button onClick={() => setDroppedFileContent(null)} className="text-indigo-400 hover:text-white ml-2">×</button>
          </div>
        )}

        {/* Collapsible Bottom-Left Floating Chat Panel */}
        <div className={`absolute bottom-4 left-4 z-40 ${isChatExpanded ? "w-[36rem]" : "w-80"} max-w-[calc(100vw-2rem)] bg-slate-900/95 border border-indigo-500/40 backdrop-blur-xl rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300`}>
          <div 
            onClick={() => setIsChatOpen(!isChatOpen)}
            className="h-10 px-3.5 bg-slate-800/80 border-b border-slate-700/50 flex items-center justify-between cursor-pointer select-none"
          >
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></div>
              <span className="text-xs font-mono font-semibold text-indigo-200 tracking-wider">Co-Pilot Comms</span>
            </div>
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setUseDeepSearch(v => !v)}
                className={`flex items-center gap-1 text-[10px] px-2 py-1 rounded transition-colors border ${useDeepSearch ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'}`}
                title="Toggle Deep Search web-grounding"
              >
                <Search size={12} /> Deep Search
              </button>
              {messages.length > 0 && (
                <button
                  onClick={async () => { await engine.clearCommsHistory(); setMessages([]); }}
                  className="text-slate-400 hover:text-red-400 transition-colors p-1"
                  title="Clear Comms History"
                >
                  <Trash2 size={13} />
                </button>
              )}
              <button
                onClick={() => { setIsChatExpanded(v => !v); setIsChatOpen(true); }}
                className="text-slate-400 hover:text-indigo-300 transition-colors p-1"
                title={isChatExpanded ? "Compact Panel" : "Expand Panel"}
              >
                {isChatExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
              <button onClick={() => setIsChatOpen(o => !o)} className="text-slate-400 hover:text-white p-1">
                {isChatOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
              </button>
            </div>
          </div>

          {isChatOpen && (
            <>
              <div className={`flex-1 ${isChatExpanded ? "max-h-[65vh]" : "max-h-60"} overflow-y-auto p-3.5 flex flex-col gap-3 text-xs transition-all duration-300`}>
                {messages.length === 0 && (
                  <div className="text-slate-500 text-center py-4 italic">No conversation yet. Ask a question or request a build!</div>
                )}
                {messages.map((m, idx) => (
                  <div key={idx} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                    <span className="text-[9px] font-mono text-slate-500 mb-0.5 uppercase tracking-wider">{m.sender === 'user' ? 'You' : 'Co-Pilot'}</span>
                    <div className={`p-2.5 rounded-xl max-w-[90%] leading-relaxed ${m.sender === 'user' ? 'bg-indigo-600/30 text-indigo-100 border border-indigo-500/30' : 'bg-slate-800/90 text-slate-200 border border-slate-700/50'}`}>
                      {m.sender === "copilot" ? <CommsFormattedBody text={m.text} /> : m.text}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-2.5 bg-slate-950/80 border-t border-slate-800 flex flex-col gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                  placeholder="Ask a question or describe update..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSendChat}
                    className="flex-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors border border-slate-700"
                  >
                    <Send size={12} /> Send
                  </button>
                  <button
                    onClick={handlePatchAction}
                    className="flex-1 py-1.5 px-2 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors border border-indigo-500/40"
                  >
                    <Zap size={12} /> Patch
                  </button>
                  <button
                    onClick={async () => {
                      const topic = chatInput.trim() || latestCopilotMsg;
                      if (!topic) return;
                      setChatInput('');
                      addMessage('user', `[Auto-Chain 3-Pass Build] ${topic}`);
                      addMessage('copilot', 'Initiating **3-Pass Autonomous Synthesis** (Core Engine -> Telemetry & Visualizers -> Sentinel Hardening)...');
                      const finalHtml = await engine.executeAutonomousChain(topic, (stage, html) => {
                        setCurrentHtml(html);
                        setRenderKey(k => k + 1);
                        setPins(prev => {
                          const next = [...prev, { id: `pin_${Date.now()}_${stage}`, name: stage, html }];
                          try { localStorage.setItem('pf_pins_' + activeChamber, JSON.stringify(next)); } catch {}
                          return next;
                        });
                      });
                      setCurrentHtml(finalHtml);
                      setForgingChars(null);
                      setRenderKey(k => k + 1);
                      setIsChatOpen(false);
                      addMessage('copilot', '**3-Pass Autonomous Build Complete** (`v1-core`, `v2-telemetry`, and `v3-final` auto-pinned).');
                    }}
                    className="py-1.5 px-2.5 bg-purple-600/80 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors shadow-lg shadow-purple-600/20"
                    title="Run 3-Pass Iterative Autonomous Synthesis"
                  >
                    <Zap size={12} /> 3-Pass
                  </button>
                  <button
                    onClick={handleForgeAction}
                    className="flex-1 py-1.5 px-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors shadow-lg shadow-indigo-600/20"
                  >
                    <Wrench size={12} /> Forge
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <iframe
          ref={iframeRef}
          key={renderKey}
          srcDoc={sandboxDoc}
          className="w-full h-full border-none"
          sandbox="allow-scripts"
        />
      </div>
    </div>
  );
};
