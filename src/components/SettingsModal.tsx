import React from 'react';
import { X } from 'lucide-react';
import { useStore } from '../store/useStore';

export const SettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { 
    openRouterKey, setOpenRouterKey, 
    googleAiKey, setGoogleAiKey, 
    routingMode, setRoutingMode, 
    speechToSpeech, toggleSpeechToSpeech 
  } = useStore();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="h-14 flex items-center justify-between px-6 border-b border-slate-800 bg-slate-950">
          <h2 className="font-bold text-slate-200">System Configuration</h2>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded text-slate-400">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">OpenRouter API Key</label>
              <input 
                type="password" 
                value={openRouterKey}
                onChange={e => setOpenRouterKey(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2 rounded-lg text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Google AI Studio Key</label>
              <input 
                type="password" 
                value={googleAiKey}
                onChange={e => setGoogleAiKey(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2 rounded-lg text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-slate-800 rounded-xl border border-slate-700">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-3">Routing Mode</label>
              <div className="flex bg-slate-950 p-1 rounded-lg">
                {(['auto', 'manual'] as const).map(mode => (
                  <button 
                    key={mode}
                    onClick={() => setRoutingMode(mode)}
                    className={`flex-1 py-1 text-xs rounded-md transition-all ${
                      routingMode === mode ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-4 bg-slate-800 rounded-xl border border-slate-700 flex flex-col justify-between">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-3">S2S Loop</label>
              <button 
                onClick={toggleSpeechToSpeech}
                className={`w-full py-2 rounded-lg text-xs font-bold transition-all ${
                  speechToSpeech ? 'bg-indigo-600 text-white' : 'bg-slate-950 text-slate-500 border border-slate-700'
                }`}
              >
                {speechToSpeech ? 'ENABLED' : 'DISABLED'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
