import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { engine } from '../services/Engine';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const repairCountRef = useRef(0);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [chatReply, setChatReply] = useState<string | null>(null);
  const [forgingChars, setForgingChars] = useState<number | null>(null);
  const [renderKey, setRenderKey] = useState(0);

  useEffect(() => {
    repairCountRef.current = 0;
    if (content.startsWith('<!-- CHAT_REPLY -->')) {
      setChatReply(content.replace('<!-- CHAT_REPLY -->', ''));
    } else {
      setCurrentHtml(content);
      setChatReply(null);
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
        setChatReply(null);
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
            setCurrentHtml(fixedHtml);
          } catch (e) {
            console.error('Repair failed', e);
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
        <button onClick={() => setRenderKey(k => k + 1)} className="hover:text-white transition-colors" title="Reload Portal">
          <RefreshCw size={14} />
        </button>
      </div>
      <div className="flex-1 relative">
        {chatReply && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4">
            <div className="relative bg-slate-900/95 border border-indigo-500/50 backdrop-blur-xl p-4 rounded-2xl shadow-2xl">
              <button onClick={() => setChatReply(null)} className="absolute top-2 right-2 text-slate-500 hover:text-white">
                <X size={16} />
              </button>
              <div dangerouslySetInnerHTML={{ __html: chatReply }} />
            </div>
          </div>
        )}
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
