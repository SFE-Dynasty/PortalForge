import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { engine } from '../services/Engine';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [progressMsg, setProgressMsg] = useState("");
  useEffect(() => {
    const h = (e: any) => setProgressMsg(e.detail || "");
    const r = (e: any) => { if (e.detail?.assistantHtml) setCurrentHtml(e.detail.assistantHtml); };
    window.addEventListener("engine-progress", h);
    window.addEventListener("restore-portal", r);
    return () => { window.removeEventListener("engine-progress", h); window.removeEventListener("restore-portal", r); };
  }, []);

  useEffect(() => {
    setCurrentHtml(content);
  }, [content]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.data.type === 'RUNTIME_ERROR') {
        const error = event.data.error;
        onRuntimeError(error);
        
        // Auto-repair loop: Send error and current code to Gemma 4
        const repairPrompt = `The following HTML portal encountered a runtime error: "${error}". 
        Please fix the code and return the complete, corrected HTML.
        
        Current Code:
        ${currentHtml}`;
        
        try {
          const fixedHtml = await engine.execute(repairPrompt);
          setCurrentHtml(fixedHtml);
        } catch (e) {
          console.error('Repair failed', e);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRuntimeError, currentHtml]);

  const sandboxDoc = `
    <!DOCTYPE html>
    <html>
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
        <script>
          window.onerror = function(message, source, lineno, colno, error) {
            window.parent.postMessage({ 
              type: 'RUNTIME_ERROR', 
              error: \`Error at line \${lineno}: \${message}\` 
            }, '*');
            return true;
          };
        </script>
        <style>body{font-family:system-ui,-apple-system,sans-serif;background:#080B12;color:#e2e8f0;margin:0;padding:24px}button{cursor:pointer;transition:all .2s}</style>
      </head>
      <body class="bg-slate-950 text-slate-200 p-4">
        ${currentHtml}
      </body>
    </html>
  `;

  return (
    <div className="flex-1 w-full h-full flex flex-col bg-[#080B12] overflow-hidden">
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-900 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <span>Live Render Portal</span>
        <button onClick={() => iframeRef.current && (iframeRef.current.srcdoc = sandboxDoc)} className="hover:text-white transition-colors">
          <RefreshCw size={14} />
        </button>
      </div>
      <div className="flex-1 relative">
        {progressMsg && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#080B12]/90 backdrop-blur-md">
            <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4"></div>
            <div className="text-indigo-300 font-mono text-sm animate-pulse">{progressMsg}</div>
          </div>
        )}
        <iframe 
          ref={iframeRef}
          srcDoc={sandboxDoc}
          className="w-full h-full border-none"
          sandbox="allow-scripts"
        />
      </div>
    </div>
  );
};
