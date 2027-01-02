import React, { useState, useEffect } from 'react';
import { Terminal, ChevronDown, ChevronUp, Layers, CheckCircle2, AlertCircle } from 'lucide-react';
import { useStore } from '../store/useStore';

interface WorkbenchProps {
  payload: any;
}

import { engine } from '../services/Engine';

export const Workbench: React.FC<WorkbenchProps> = ({ payload }) => {
  const { activeChamber } = useStore();
  const [activeTab, setActiveTab] = useState<'resolution' | 'genesis'>('resolution');
  const [genesisMode, setGenesisMode] = useState<'blueprint' | 'security' | 'subroutine' | 'healing' | 'dna'>('blueprint');
  const [directive, setDirective] = useState('');
  const [proposal, setProposal] = useState<any>(null);
  const [isProposing, setIsProposing] = useState(false);
  const [dnaTrigger, setDnaTrigger] = useState('');
  const [dnaConstraint, setDnaConstraint] = useState('');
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
          <button
            onClick={() => setActiveTab('resolution')}
            className={`hover:text-white transition-colors ${activeTab === 'resolution' ? 'text-indigo-400 font-bold underline' : ''}`}
          >
            Resolution
          </button>
          <span>/</span>
          <button
            onClick={() => setActiveTab('genesis')}
            className={`hover:text-white transition-colors ${activeTab === 'genesis' ? 'text-indigo-400 font-bold underline' : ''}`}
          >
            Genesis Lightgate
          </button>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-500/30 text-indigo-300 text-[10px]">
          <Layers size={11} /> {activeChamber}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 font-mono text-xs">
        {activeTab === 'genesis' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Lightgate Mode</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['blueprint', 'security', 'subroutine', 'healing', 'dna'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setGenesisMode(m)}
                    className={`py-1.5 px-2 rounded text-[10px] uppercase font-bold border transition-colors ${genesisMode === m ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Directive / Prompt</span>
              <textarea
                value={directive}
                onChange={(e) => setDirective(e.target.value)}
                placeholder="Describe structural or DNA refinement..."
                className="w-full h-24 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-slate-200 outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            {genesisMode === 'dna' && (
              <div className="space-y-2 p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[10px] uppercase text-indigo-400 font-bold tracking-wider">DNA Rule Binding</span>
                <input
                  type="text"
                  placeholder="Trigger (e.g. All Portals)..."
                  value={dnaTrigger}
                  onChange={(e) => setDnaTrigger(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  placeholder="Constraint / Rule directive..."
                  value={dnaConstraint}
                  onChange={(e) => setDnaConstraint(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <button
              disabled={isProposing || !directive.trim()}
              onClick={async () => {
                setIsProposing(true);
                try {
                  const currentHtml = typeof payload === 'string' ? payload : (payload?.output || payload?.output || payload?.assistantHtml || '');
                  const res = await engine.proposeGenesisLightgate(currentHtml, directive, genesisMode);
                  setProposal(res);
                } catch (err) {
                  console.error(err);
                } finally {
                  setIsProposing(false);
                }
              }}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg shadow-indigo-600/20"
            >
              {isProposing ? 'Synthesizing Proposal...' : 'Stage Blueprint'}
            </button>

            {proposal && (
              <div className="p-3.5 bg-slate-950 rounded-xl border border-indigo-500/40 space-y-3">
                <div className="text-[10px] uppercase text-indigo-300 font-bold tracking-wider">Lightgate Review</div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase">Explanation</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">{proposal.explanation}</p>
                </div>
                {proposal.securityAudit && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-500 uppercase">Security Audit</span>
                    <p className="text-amber-300/90 text-[11px] leading-relaxed">{proposal.securityAudit}</p>
                  </div>
                )}
                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={() => {
                      const dnaRule = genesisMode === 'dna' && dnaTrigger && dnaConstraint ? { trigger: dnaTrigger, constraint: dnaConstraint } : undefined;
                      window.dispatchEvent(new CustomEvent('genesis-lightgate-apply', {
                        detail: { proposedHtml: proposal.proposedHtml, summaryLabel: directive, dnaRule }
                      }));
                      setProposal(null);
                      setDirective('');
                      setActiveTab('resolution');
                    }}
                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold uppercase tracking-wider transition-colors"
                  >
                    Authorize & Apply
                  </button>
                  <button
                    onClick={() => setProposal(null)}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-bold uppercase tracking-wider transition-colors"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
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
          </>
        )}
      </div>
    </div>
  );
};
