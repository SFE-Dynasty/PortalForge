import React, { useEffect, useRef } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'RUNTIME_ERROR') {
        onRuntimeError(event.data.error);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRuntimeError]);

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
      </head>
      <body class="bg-slate-950 text-slate-200 p-4">
        ${content}
      </body>
    </html>
  `;

  return (
    <div className="h-full flex flex-col bg-slate-950">
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-900 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <span>Live Render Portal</span>
        <button onClick={() => iframeRef.current?.reload()} className="hover:text-white transition-colors">
          <RefreshCw size={14} />
        </button>
      </div>
      <div className="flex-1 relative">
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
