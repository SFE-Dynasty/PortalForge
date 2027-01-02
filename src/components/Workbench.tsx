import React, { useState, useEffect } from 'react';
import { Terminal, ChevronDown, ChevronUp, Layers, CheckCircle2, AlertCircle, Sparkles, Shield } from 'lucide-react';
import { useStore } from '../store/useStore';
import { engine } from '../services/Engine';

interface WorkbenchProps {
  payload: any;
}

export const Workbench: React.FC<WorkbenchProps> = ({ payload }) => {
  const { activeChamber } = useStore();
  const [activeTab, setActiveTab] = useState<'resolution' | 'genesis'>('resolution');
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

  // Genesis Lightgate state
  const [genesisMode, setGenesisMode] = useState<'blueprint' | 'security' | 'subroutine' | 'healing' | 'dna'>('blueprint');
  const [directive, setDirective] = useState('');
  const [isStaging, setIsStaging] = useState(false);
  const [stagedProposal, setStagedProposal] = useState<{
    proposedHtml: string;
    explanation: string;
    securityAudit: string;
  } | null>(null);
  const [dnaTrigger, setDnaTrigger] = useState('');
  const [dnaConstraint, setDnaConstraint] = useState('');

  useEffect(() => {
    let htmlContent = '';
    if (typeof payload === 'string') {
      htmlContent = payload;
    } else if (payload?.assistantHtml) {
      htmlContent = payload.assistantHtml;
    } else if (payload?.output) {
      htmlContent = payload.output;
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

  const handleStageBlueprint = async () => {
    if (!directive.trim()) return;
    setIsStaging(true);
    try {
      let currentHtml = '';
      if (typeof payload === 'string') currentHtml = payload;
      else if (payload?.assistantHtml) currentHtml = payload.assistantHtml;
      else if (payload?.output) currentHtml = payload.output;

      const res = await engine.proposeGenesisLightgate(currentHtml, directive, genesisMode);
      setStagedProposal(res);
    } catch (err) {
      console.error(err);
    } finally {
      setIsStaging(false);
    }
  };

  const handleAuthorizeApply = () => {
    if (!stagedProposal) return;
    const dnaRule = genesisMode === 'dna' && dnaTrigger && dnaConstraint ? { trigger: dnaTrigger, constraint: dnaConstraint } : undefined;
    const event = new CustomEvent('genesis-lightgate-apply', {
      detail: {
        proposedHtml: stagedProposal.proposedHtml,
        summaryLabel: directive,
        dnaRule,
      },
    });
    window.dispatchEvent(event);
    setStagedProposal(null);
    setDirective('');
  };

  return (
    <div className="w-[380px] shrink-0 h-full flex flex-col bg-slate-900 border-r border-slate-800">
      {/* Header with 2-tab switcher */}
      <div className="h-10 flex items-center justify-between px-3 border-b border-slate-800 bg-slate-950 text-slate-400 text-xs font-mono">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('resolution')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'resolution' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal size={13} /> Resolution
          </button>
          <button
            onClick={() => setActiveTab('genesis')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'genesis' ? 'bg-indigo-900/50 text-indigo-300 border border-indigo-500/30' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles size={13} /> Genesis Lightgate
          </button>
        </div>
        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 text-[10px]">
          <Layers size={10} /> {activeChamber}
        </div>
      </div>

      {activeTab === 'resolution' ? (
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
      ) : (
        <div className="flex-1 overflow-auto p-4 space-y-4 font-mono text-xs">
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase text-slate-400 font-bold tracking-wider">Genesis Mode</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['blueprint', 'security', 'subroutine', 'healing', 'dna'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setGenesisMode(m)}
                  className={`px-2 py-1.5 rounded text-[11px] capitalize transition-colors border ${
                    genesisMode === m
                      ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>