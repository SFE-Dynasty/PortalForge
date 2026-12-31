import React, { useEffect, useRef, useState, useMemo } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { engine } from '../services/Engine';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const repairCountRef = useRef(0);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [chatReply, setChatReply] = useState<string | null>(null);
  const [forgingChars, setForgingChars] = useState<number | null>(null);

  // Keep track of final html vs streaming html
  const [finalHtml, setFinalHtml] = useState(content);

  useEffect(() => {
    repairCountRef.current = 0;
  }, [content]);

  useEffect(() => {
    const handleStreamChunk = (e: any) => {
      const chunk = e.detail;
      if (typeof chunk === 'string') {
        if (chunk === "") {
          setForgingChars(null);
        } else {
          setForgingChars(chunk.length);
          setCurrentHtml(chunk);
          // Mid-stream updates removed to prevent flashing
        }
      }
    };
    const r = (e: any) => { 
      if (e.detail?.assistantHtml) {
        setCurrentHtml(e.detail.assistantHtml);
        setFinalHtml(e.detail.assistantHtml);
        iframeRef.current?.contentWindow?.postMessage({ type: 'FINAL_HTML', html: e.detail.assistantHtml }, '*');
      }
    };
    window.addEventListener("engine-stream-chunk", handleStreamChunk);
    window.addEventListener("restore-portal", r);
    return () => {
      window.removeEventListener("engine-stream-chunk", handleStreamChunk);
      window.removeEventListener("restore-portal", r);
    };
  }, [finalHtml]);

  useEffect(() => {
    if (content.startsWith('<!-- CHAT_REPLY -->')) {
      setChatReply(content.replace('<!-- CHAT_REPLY -->', ''));
    } else {
      setCurrentHtml(content);
      setFinalHtml(content);
      setChatReply(null);
      iframeRef.current?.contentWindow?.postMessage({ type: 'FINAL_HTML', html: content }, '*');
    }
  }, [content]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.data.type === 'RUNTIME_ERROR') {
        const error = event.data.error;
        onRuntimeError(error);
        
        // Auto-repair loop: Only trigger once per content change to prevent infinite loops
        if (repairCountRef.current < 1) {
          repairCountRef.current += 1;
          const repairPrompt = `The following HTML portal encountered a runtime error: "${error}". 
          Please fix the code and return the complete, corrected HTML.
          
          Current Code:
          ${currentHtml}`;
          
          try {
            const fixedHtml = await engine.execute(repairPrompt);
            setCurrentHtml(fixedHtml);
            setFinalHtml(fixedHtml);
            iframeRef.current?.contentWindow?.postMessage({ type: 'FINAL_HTML', html: fixedHtml }, '*');
          } catch (e) {
            console.error('Repair failed', e);
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRuntimeError, currentHtml]);

  // Completely static sandboxDoc that never reloads/re-creates the iframe
  const sandboxDoc = useMemo(() => {
    return `
    <!DOCTYPE html>
    <html>
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
        <script>
          function executeScripts(container) {
            const scripts = container.querySelectorAll('script');
            scripts.forEach(oldScript => {
              const newScript = document.createElement('script');
              Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
              newScript.appendChild(document.createTextNode(oldScript.innerHTML));
              oldScript.parentNode.replaceChild(newScript, oldScript);
            });
          }
          window.addEventListener('message', function(event) {
            if (event.data && (event.data.type === 'STREAM_HTML' || event.data.type === 'FINAL_HTML')) {
              const root = document.getElementById('sandbox-root');
              if (root) {
                let html = event.data.html || '';
                // Strip wrapper tags to prevent Tailwind / stylesheet re-parse flashing
                html = html.replace(/<!DOCTYPE[^>]*>/gi, '');
                html = html.replace(/<\\/?(html|head|body)\\b[^>]*>/gi, '');
                root.innerHTML = html;
                executeScripts(root);
                if (window.tailwind && typeof window.tailwind.refresh === "function") { window.tailwind.refresh(); }
                document.documentElement.classList.toggle("tw-refresh");
                if (event.data.type === 'FINAL_HTML') {
                  document.body.classList.remove('is-streaming');
                } else {
                  document.body.classList.add('is-streaming');
                }
              }
            }
          });
          window.onerror = function(message, source, lineno, colno, error) {
            window.parent.postMessage({ 
              type: 'RUNTIME_ERROR', 
              error: \`Error at line \${lineno}: \${message}\` 
            }, '*');
            return true;
          };
        </script>
        <style>
          html, body {
            overflow-y: auto !important;
            height: auto !important;
            min-height: 100vh;
          }
          @keyframes forgeFadeUp {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
          }
          body {
            font-family: system-ui, -apple-system, sans-serif;
            background: #080B12;
            color: #e2e8f0;
            margin: 0;
            padding: 0;
          }
          button {
            cursor: pointer;
            transition: all .2s;
          }
          /* Disable animations during streaming to prevent blinking */
          body.is-streaming section, 
          body.is-streaming .grid > div, 
          body.is-streaming .rounded-xl, 
          body.is-streaming .rounded-2xl, 
          body.is-streaming .card {
            animation: none !important;
          }
          body:not(.is-streaming) section, 
          body:not(.is-streaming) .grid > div, 
          body:not(.is-streaming) .rounded-xl, 
          body:not(.is-streaming) .rounded-2xl, 
          body:not(.is-streaming) .card {
            animation: forgeFadeUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
          }
        </style>
      </head>
      <body class="bg-slate-950 text-slate-200 min-h-screen w-full">
        <div id="sandbox-root"></div>
      </body>
    </html>
  `;
  }, [finalHtml]);

  return (
    <div className="flex-1 w-full h-full flex flex-col bg-[#080B12] overflow-hidden relative">
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-900 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <span>Live Render Portal</span>
        <button onClick={() => {
          iframeRef.current?.contentWindow?.postMessage({ type: 'FINAL_HTML', html: finalHtml }, '*');
        }} className="hover:text-white transition-colors">
          <RefreshCw size={14} />
        </button>
      </div>
      <div className="flex-1 relative">
        {chatReply && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4">
            <div className="relative bg-slate-900/90 border border-indigo-500/50 backdrop-blur-xl p-4 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
              <button 
                onClick={() => setChatReply(null)}
                className="absolute top-2 right-2 text-slate-500 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
              <div dangerouslySetInnerHTML={{ __html: chatReply }} />
            </div>
          </div>
        )}
        {forgingChars !== null && (
          <div className="absolute top-4 right-4 z-30 flex items-center gap-2.5 bg-slate-900/80 border border-indigo-500/40 backdrop-blur-md px-3 py-1.5 rounded-full shadow-2xl pointer-events-none animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping"></div>
            <span className="text-xs font-mono text-indigo-200">Forging UI • {forgingChars} chars</span>
          </div>
        )}
        <iframe 
          ref={iframeRef}
          srcDoc={sandboxDoc}
          className="w-full h-full border-none"
          sandbox="allow-scripts"
          onLoad={() => {
            iframeRef.current?.contentWindow?.postMessage({ type: 'FINAL_HTML', html: finalHtml }, '*');
          }}
        />
      </div>
    </div>
  );
};
