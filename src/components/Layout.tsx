import React, { useState } from 'react';
import { Settings, Database, Upload, Send, Mic, X } from 'lucide-react';
import { useStore } from '../store/useStore';

interface LayoutProps {
  children: React.ReactNode;
  pipelineStatus: ('idle' | 'intent' | 'ux' | 'sentinel' | 'render')[];
  onPromptSubmit: (prompt: string) => void;
  onFileUpload: (file: File) => void;
  onOpenSettings: () => void;
  onOpenVault: () => void;
}

export const Layout: React.FC<LayoutProps> = ({ 
  children, 
  pipelineStatus, 
  onPromptSubmit, 
  onFileUpload, 
  onOpenSettings, 
  onOpenVault 
}) => {
  const [input, setInput] = useState('');
  const { speechToSpeech } = useStore();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onPromptSubmit(input);
    setInput('');
  };

  const stages = [
    { id: 'intent', label: 'Intent' },
    { id: 'ux', label: 'UX' },
    { id: 'sentinel', label: 'Sentinel' },
    { id: 'render', label: 'Render' },
  ];

  return (
    <div className="flex h-screen w-full bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {/* Main Content Area */}
      <div className="flex-1 w-full flex flex-col relative">
        {/* Header */}
        <header className="h-14 border-b border-slate-800 flex items-center justify-between px-4 bg-slate-900/50 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <span className="font-bold tracking-tighter text-xl text-indigo-400">CORE_ENGINE</span>
            <div className="flex gap-2">
              {stages.map(stage => (
                <div 
                  key={stage.id}
                  className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold transition-all duration-300 border ${
                    pipelineStatus.includes(stage.id as any) 
                    ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300 shadow-[0_0_8px_rgba(99,102,241,0.5)]' 
                    : 'bg-slate-800 border-slate-700 text-slate-500'
                  }`}
                >
                  {stage.label}
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onOpenVault} className="p-2 hover:bg-slate-800 rounded-lg transition-colors" title="Memory Vault">
              <Database size={18} />
            </button>
            <button onClick={onOpenSettings} className="p-2 hover:bg-slate-800 rounded-lg transition-colors" title="Settings">
              <Settings size={18} />
            </button>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 overflow-hidden relative">
          {children}
        </main>

        {/* Command Bar */}
        <footer className="p-4 bg-gradient-to-t from-slate-950 via-slate-900 to-transparent">
          <form onSubmit={handleSubmit} className="max-w-4xl mx-auto relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl blur opacity-20 group-focus-within:opacity-40 transition duration-500"></div>
            <div className="relative flex items-center gap-2 bg-slate-900 border border-slate-700 p-2 rounded-xl shadow-2xl">
              <label className="p-2 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors text-slate-400">
                <Upload size={20} />
                <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && onFileUpload(e.target.files[0])} />
              </label>
              
              <input 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Enter command or @filename..."
                className="flex-1 bg-transparent border-none outline-none px-2 text-slate-200 placeholder-slate-500"
              />

              <div className="flex items-center gap-1">
                <button 
                  type="button"
                  className={`p-2 rounded-lg transition-colors ${speechToSpeech ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:bg-slate-800'}`}
                >
                  <Mic size={20} />
                </button>
                <button type="submit" className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors">
                  <Send size={20} />
                </button>
              </div>
            </div>
          </form>
        </footer>
      </div>
    </div>
  );
};
