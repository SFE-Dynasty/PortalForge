import React, { useState, useEffect } from 'react';
import { Terminal, ChevronDown, ChevronUp, Layers, CheckCircle2, AlertCircle } from 'lucide-react';
import { useStore } from '../store/useStore';

interface WorkbenchProps {
  payload: any;
}

export const Workbench: React.FC<WorkbenchProps> = ({ payload }) => {
  const { activeChamber } = useStore();
  const [isJsonOpen, setIsJsonOpen] = useState(false);
  const [stats, setStats] = useState({
    bytes: 0,
    buttons: 0,
    inputs: 0,
    selects: 0,
    textareas: 0,
    scripts: 0,
    hasScriptClose: true,
  });

  useEffect(() => {
    let htmlContent = '';
    if (typeof payload === 'string') {
      htmlContent = payload;
    } else if (payload?.assistantHtml) {
      htmlContent = payload.assistantHtml;
    } else if (payload) {
      htmlContent = JSON.stringify(payload);
    }

    const bytes = new Blob([htmlContent]).size;
    const buttons = (htmlContent.match(/<button\b/gi) || []).length;
    const inputs = (htmlContent.match(/<input\b/gi) || []).length;
    const selects = (htmlContent.match(/<select\b/gi) || []).length;
    const textareas = (htmlContent.match(/<textarea\b/gi) || []).length;
    const scripts = (htmlContent.match(/<script\b/gi) || []).length;
    const scriptCloses = (htmlContent.match(/<\/script>/gi) || []).length;

    setStats({
      bytes,
      buttons,
      inputs,
      selects,
      textareas,
      scripts,
      hasScriptClose: scripts === scriptCloses,
    });
  }, [payload]);

  const totalControls = stats.buttons + stats.inputs + stats.selects + stats.textareas;

  return (
    <div className="w-[380px] shrink-0 h-full flex flex-col bg-slate-900 border-r border-slate-800">
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-950 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-2">
          <Terminal size={14} />
          <span>Resolution Inspector</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-500/30 text-indigo-300 text-[10px]">
          <Layers size={11} /> {activeChamber}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 font-mono text-xs">
        {/* Integrity & Status Badge */}
        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
          <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">DOM & Script Integrity</div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Script Tag Matching</span>
            {stats.hasScriptClose ? (
              <span className="flex items-center gap-1 text-emerald-400 text-[11px]">
                <CheckCircle2 size={13} /> Secure ({stats.scripts} tags)
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-400 text-[11px]">
                <AlertCircle size={13} /> Unclosed Script
              </span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Footprint Size</span>
            <span className="text-indigo-300 font-bold">{(stats.bytes / 1024).toFixed(1)} KB</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Interactive Controls</span>
            <span className="text-slate-100 font-bold">{totalControls} elements</span>
          </div>
        </div>

        {/* Breakdown Grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800 flex flex-col">
            <span className="text-[10px] text-slate-500">Buttons</span>
            <span className="text-sm font-bold text-indigo-300">{stats.buttons}</span>
          </div>
          <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800 flex flex-col">
            <span className="text-[10px] text-slate-500">Inputs / Selects</span>
            <span className="text-sm font-bold text-indigo-300">{stats.inputs + stats.selects}</span>
          </div>
        </div>

        {/* Collapsible Raw JSON Toggle */}
        <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
          <button
            onClick={() => setIsJsonOpen(!isJsonOpen)}
            className="w-full h-9 px-3 flex items-center justify-between bg-slate-900/80 text-slate-300 hover:text-white transition-colors"
          >
            <span className="text-[11px] font-bold">Raw Payload JSON</span>
            {isJsonOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {isJsonOpen && (
            <div className="p-3 max-h-60 overflow-auto text-[11px] text-indigo-300 whitespace-pre-wrap border-t border-slate-800">
              {payload ? (
                JSON.stringify(payload, null, 2)
              ) : (
                <span className="text-slate-600 italic">No payload loaded...</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
