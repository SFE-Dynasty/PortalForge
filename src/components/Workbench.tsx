import React, { useState, useEffect } from 'react';
import { Terminal, ChevronDown, ChevronUp, Layers, CheckCircle2, AlertCircle, Sparkles, ShieldCheck, Cpu, Wrench, Dna, RefreshCw } from 'lucide-react';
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

  const [suggestionKey, setSuggestionKey] = useState(0);

  const getSuggestions = () => {
    const html = typeof payload === 'string' ? payload : (payload?.output || payload?.assistantHtml || '');
    const hasStatusExpr = html.includes('data-pf-status-expr');
    const hasFormula = html.includes('data-pf-formula');
    const hasExpand = html.includes('data-pf-expand');

    const rot = (arr: string[]) => [arr[suggestionKey % arr.length], arr[(suggestionKey + 1) % arr.length]];
    if (genesisMode === 'blueprint') {
      return rot([
        hasExpand ? "Upgrade layout responsiveness with fluid container queries" : "Add collapsible workspace drawer for advanced telemetry",
        hasFormula ? "Incorporate real-time mathematical calculation triggers" : "Integrate dynamic data binding attributes"
      ]);
    } else if (genesisMode === 'security') {
      return rot([
        "Sanitize all active DOM bindings and prevent XSS injection vectors",
        "Enforce strict Content Security Policy headers and input restrictions"
      ]);
    } else if (genesisMode === 'subroutine') {
      return rot([
        hasStatusExpr ? "Optimize reactive state update subroutines" : "Attach comprehensive status expression triggers",
        "Bind asynchronous background worker polling loop"
      ]);
    } else if (genesisMode === 'healing') {
      return rot([
        hasStatusExpr ? "Repair broken event listener bindings" : "Heal malformed DOM attributes and missing status hooks",
        "Reconstruct unclosed script tags and syntax errors"
      ]);
    } else {
      return rot([
        "Bind global DNA constraint rules for all interactive portals",
        "Enforce strict state persistence and vault synchronization"
      ]);
    }
  };

  const currentSuggestions = getSuggestions();

  return (
    <div className="w-[380px] shrink-0 h-full flex flex-col bg-slate-900 border-r border-slate-800">
      <div className="h-11 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-950 text-slate-400 text-xs font-mono">
        <div className="flex items-center bg-slate-900/90 p-0.5 rounded-lg border border-slate-800">
          <button
            onClick={() => setActiveTab('resolution')}
            className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-all ${activeTab === 'resolution' ? 'bg-gradient-to-r from-indigo-600/40 to-purple-600/30 text-white border border-indigo-400/40 shadow-sm font-bold' : 'hover:text-white text-slate-400'}`}
          >
            Resolution
          </button>
          <button
            onClick={() => setActiveTab('genesis')}
            className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-all ${activeTab === 'genesis' ? 'bg-gradient-to-r from-indigo-600/40 to-purple-600/30 text-white border border-indigo-400/40 shadow-sm font-bold' : 'hover:text-white text-slate-400'}`}
          >
            Genesis LightGate
          </button>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-950/80 border border-indigo-500/30 text-indigo-300 text-[10px] truncate max-w-[110px]" title={activeChamber}>
          <Layers size={11} className="shrink-0" /> <span className="truncate">{activeChamber}</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 font-mono text-xs">
        {activeTab === 'genesis' ? (
          <div className="space-y-4">
            {/* Hero Banner */}
            <div className="bg-gradient-to-br from-indigo-950/60 via-slate-950 to-purple-950/30 border border-indigo-500/30 rounded-2xl p-3.5 shadow-lg space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-600/10 rounded-full blur-xl pointer-events-none"></div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-indigo-600/20 border border-indigo-500/40 rounded-lg text-indigo-400 shadow-sm">
                    <Sparkles size={14} />
                  </div>
                  <span className="text-white font-bold tracking-wide text-xs">Genesis LightGate</span>
                </div>
                <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-full text-[9px] tracking-wider uppercase font-medium">
                  Permission Gate Active
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Covenant Blueprint & DNA Staging Chamber
              </p>
            </div>

            {/* Mode Selector Cards */}
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Lightgate Mode</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'blueprint', label: 'Blueprint', sub: 'Modular UI & Tools', icon: Layers },
                  { id: 'security', label: 'Security', sub: 'Privacy & Hardening', icon: ShieldCheck },
                  { id: 'subroutine', label: 'Subroutine', sub: 'Event Subroutines', icon: Cpu },
                  { id: 'healing', label: 'Healing', sub: 'DOM & State Repair', icon: Wrench },
                  { id: 'dna', label: 'DNA Rule', sub: 'Root Chamber Rules', icon: Dna },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = genesisMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setGenesisMode(m.id as any)}
                      className={`flex flex-col text-left p-2.5 rounded-xl border transition-all ${
                        isSelected 
                          ? 'bg-gradient-to-br from-indigo-950/80 to-slate-900 border-indigo-500/60 shadow-md shadow-indigo-600/10 text-white ring-1 ring-indigo-500/40' 
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${isSelected ? 'text-indigo-300' : 'text-slate-300'}`}>
                          {m.label}
                        </span>
                        <Icon size={13} className={isSelected ? 'text-indigo-400' : 'text-slate-500'} />
                      </div>
                      <span className="text-[9px] text-slate-500 leading-tight">{m.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Context-Aware Suggested Intents */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                <span>Suggested Intents</span>
                <button 
                  onClick={() => setSuggestionKey(k => k + 1)}
                  className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 transition-colors"
                  title="Shuffle Suggestions"
                >
                  <RefreshCw size={11} /> Shuffle
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {currentSuggestions.map((sug, idx) => (
                  <button
                    key={idx}
                    onClick={() => setDirective(sug)}
                    className="text-left p-2 bg-slate-950/80 hover:bg-slate-900 border border-slate-800/80 hover:border-indigo-500/40 rounded-lg text-[11px] text-slate-300 transition-all truncate"
                  >
                    ✨ {sug}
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
                className="w-full h-24 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-slate-200 outline-none focus:border-indigo-500 resize-none shadow-inner"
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
                  className="w-full bg-slate-900 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500 text-slate-200"
                />
                <input
                  type="text"
                  placeholder="Constraint / Rule directive..."
                  value={dnaConstraint}
                  onChange={(e) => setDnaConstraint(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500 text-slate-200"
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
              className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white rounded-xl font-bold uppercase tracking-wider transition-all shadow-lg shadow-indigo-600/25 border border-indigo-400/30"
            >
              {isProposing ? 'Synthesizing Proposal...' : 'Stage Blueprint'}
            </button>

            {proposal && (
              <div className="p-4 bg-gradient-to-b from-slate-950 via-slate-950 to-indigo-950/40 rounded-2xl border border-indigo-500/50 space-y-3.5 shadow-xl relative">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded bg-indigo-500/20 text-indigo-400">
                      <Sparkles size={12} />
                    </span>
                    <span className="text-xs uppercase text-indigo-300 font-bold tracking-wider">Lightgate Review</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 text-[9px] uppercase tracking-wider border border-indigo-500/20">Staged</span>
                </div>
                
                <div className="space-y-1 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80">
                  <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">Blueprint Changes</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">{proposal.explanation}</p>
                </div>

                {proposal.securityAudit && (
                  <div className="space-y-1 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center gap-1.5 text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                      <ShieldCheck size={13} /> Sentinel Security Audit
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed">{proposal.securityAudit}</p>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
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
                    className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold uppercase tracking-wider transition-all shadow-md shadow-emerald-600/20 border border-emerald-400/30 text-[11px]"
                  >
                    Authorize & Apply
                  </button>
                  <button
                    onClick={() => setProposal(null)}
                    className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold uppercase tracking-wider transition-colors text-[11px]"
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
