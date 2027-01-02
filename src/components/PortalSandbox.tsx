import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X, MessageSquare, Send, Wrench, ChevronUp, ChevronDown, Maximize2, Minimize2, Trash2, Pin, Download, FileUp, Zap, Search } from 'lucide-react';
import { engine } from '../services/Engine';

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
  const [pins, setPins] = useState<{ id: string; name: string; html: string }[]>([]);
  const [droppedFileContent, setDroppedFileContent] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [useDeepSearch, setUseDeepSearch] = useState(false);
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
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isChatOpen]);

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

  const handlePinSnapshot = () => {
    const pinName = `v${pins.length + 1}`;
    if (pins.some(p => p.html === currentHtml)) return;
    setPins(prev => [...prev, { id: `pin_${Date.now()}`, name: pinName, html: currentHtml }]);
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
    const fullText = droppedFileContent ? `Attached File Data:\n${droppedFileContent}\n\nUser Question: ${text}` : text;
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
      const patchPayload = `User Request: ${rawTopic}\n\nRecent Comms Context:\n${commsContext}`;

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
    const promptText = `Create a complete, standalone interactive HTML portal with working JavaScript controls for: ${rawTopic}` + (droppedFileContent ? `\n\nDataset / File Context:\n${droppedFileContent}` : '');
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
                <button
                  key={p.id}
                  onClick={() => { setCurrentHtml(p.html); setRenderKey(k => k + 1); }}
                  className="px-2 py-0.5 bg-indigo-950 border border-indigo-500/40 text-indigo-300 rounded text-[10px] hover:bg-indigo-900 transition-colors"
                  title="Restore Snapshot"
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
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
