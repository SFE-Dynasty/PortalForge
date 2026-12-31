import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X, MessageSquare } from 'lucide-react';
import { engine } from '../services/Engine';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const repairCountRef = useRef(0);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [commsSummary, setCommsSummary] = useState<string | null>(null);
  const [forgingChars, setForgingChars] = useState<number | null>(null);
  const [renderKey, setRenderKey] = useState(0);

  const extractComms = (html: string) => {
    const match = html.match(/<div[^>]*id=["']copilot-voice-summary["'][^>]*>([\s\S]*?)<\/div>/i);
    if (match && match[1]?.trim()) {
      setCommsSummary(match[1].replace(/<[^>]+>/g, '').trim());
    }
  };

  useEffect(() => {
    repairCountRef.current = 0;
    if (content.startsWith('<!-- CHAT_REPLY -->')) {
      setCommsSummary(content.replace('<!-- CHAT_REPLY -->', '').replace(/<[^>]+>/g, '').trim());
    } else {
      setCurrentHtml(content);
      extractComms(content);
    }
  }, [content]);

  useEffect(() => {
    const handleStreamChunk = (e: any) => {
      const chunk = e.detail;
      if (typeof chunk === 'string') {
        setForgingChars(chunk === "" ? null : chunk.length);
      }
    };
    const handleRestore = (e: any) => {
      if (e.detail?.assistantHtml) {
        repairCountRef.current = 0;
        setCurrentHtml(e.detail.assistantHtml);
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
      if (event.data?.type === 'RUNTIME_ERROR') {
        const error = event.data.error;
        onRuntimeError(error);
        if (repairCountRef.current < 1) {
          repairCountRef.current += 1;
          try {
            const fixedHtml = await engine.execute(
              `Fix this runtime error: "${error}". Return ONLY the complete fixed HTML.\n\n${currentHtml}`
            );
            if (fixedHtml && !fixedHtml.includes('Pipeline Diagnostic Notice')) {
              setCurrentHtml(fixedHtml);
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
      html, body { overflow-y: auto !important; height: auto !important; min-height: 100vh; margin: 0; padding: 0; background: #080B12; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; }
      @keyframes forgeFadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      body > * { animation: forgeFadeUp 0.3s ease-out both; }
    </style>
  </head>
  <body class="bg-slate-950 text-slate-200 min-h-screen w-full">
    ${currentHtml}
  </body>
</html>`;

  return (
    <div className="flex-1 w-full h-full flex flex-col bg-[#080B12] overflow-hidden relative">
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-900 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <span>Live Render Portal</span>
        <div className="flex items-center gap-3">
          {commsSummary && (
            <button
              onClick={() => (window as any).voiceSpeak?.(commsSummary)}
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

      {commsSummary && (
        <div className="bg-slate-900/95 border-b border-indigo-500/30 px-4 py-3 text-xs text-slate-200 flex items-start justify-between gap-3 max-h-36 overflow-y-auto">
          <div className="flex items-start gap-2.5">
            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px] uppercase shrink-0 mt-0.5">
              Co-Pilot Comms
            </span>
            <p className="leading-relaxed text-slate-300 whitespace-pre-line">{commsSummary}</p>
          </div>
          <button onClick={() => setCommsSummary(null)} className="text-slate-500 hover:text-white shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex-1 relative">
        {forgingChars !== null && (
          <div className="absolute top-4 right-4 z-30 flex items-center gap-2.5 bg-slate-900/90 border border-indigo-500/40 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-2xl pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping"></div>
            <span className="text-xs font-mono text-indigo-200">Forging UI • {forgingChars} chars</span>
          </div>
        )}
        <iframe
          key={renderKey}
          srcDoc={sandboxDoc}
          className="w-full h-full border-none"
          sandbox="allow-scripts"
        />
      </div>
    </div>
  );
};
