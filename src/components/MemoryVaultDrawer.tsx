import React, { useState, useEffect } from "react";
import { X, FileText, Trash2, Play, MessageSquare, ShieldCheck, Download, Upload, Plus, Layers } from "lucide-react";
import { vault, DNARule, VaultFile } from "../services/Vault";
import { engine, MemoryTurn } from "../services/Engine";
import { useStore } from "../store/useStore";

export const MemoryVaultDrawer: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [rules, setRules] = useState<DNARule[]>([]);
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [turns, setTurns] = useState<MemoryTurn[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newRule, setNewRule] = useState({ trigger: "", constraint: "" });
  const [newWorkspaceName, setNewWorkspaceName] = useState("");

  const { activeChamber, chambersList, setActiveChamber, addChamber, removeChamber } = useStore();

  const refreshAll = async () => {
    try { setRules(await vault.getDNARules()); } catch {}
    try { setFiles(await vault.getFiles()); } catch {}
    try {
      const db = await engine.dbPromise;
      let all: MemoryTurn[] = await db.getAll("chambers");
      if (all.length === 0) {
        const old = await db.getAll("skills");
        const vFiles = await vault.getFiles();
        for (const vf of vFiles) {
          const htmlStr = (vf as any).content || (vf as any).text || (vf as any).data || ""; 
          if (vf.name.endsWith(".html")) {
            await db.put("chambers", { id: vf.id, chamberId: activeChamber, timestamp: Date.now(), userPrompt: "PortalForge Trust & Asset Waterfall Simulator", assistantHtml: htmlStr });
          }
        }
        for (const sk of old) {
          const item: MemoryTurn = { id: sk.id, chamberId: activeChamber, timestamp: sk.timestamp || Date.now(), userPrompt: sk.promptTemplate, assistantHtml: sk.logicChain?.[0] || "" };
          await db.put("chambers", item);
        }
        all = await db.getAll("chambers");
      }
      setTurns(all.filter(t => t.chamberId === activeChamber).sort((a, b) => b.timestamp - a.timestamp));
    } catch {}
  };

  useEffect(() => {
    if (isOpen) refreshAll();
  }, [isOpen, activeChamber]);

  const addRule = async () => {
    if (!newRule.trigger || !newRule.constraint) return;
    await vault.saveDNARule({
      id: `rule_${Date.now()}`,
      trigger: newRule.trigger,
      constraint: newRule.constraint,
      priority: 1,
    });
    setNewRule({ trigger: "", constraint: "" });
    refreshAll();
  };

  const deleteRule = async (id: string) => {
    try {
      const db = await (vault as any).dbPromise;
      await db.delete("dna", id);
      refreshAll();
    } catch {}
  };

  const deleteFile = async (id: string) => {
    try {
      const db = await (vault as any).dbPromise;
      await db.delete("files", id);
      refreshAll();
    } catch {}
  };

  const deleteTurn = async (id: string) => {
    const db = await engine.dbPromise;
    await db.delete("chambers", id);
    refreshAll();
  };

  const clearAllChambers = async () => {
    const db = await engine.dbPromise;
    const all = await db.getAll("chambers");
    for (const t of all) {
      if (t.chamberId === activeChamber) {
        await db.delete("chambers", t.id);
      }
    }
    refreshAll();
  };

  const restoreBuild = async (turn: MemoryTurn) => {
    if (turn.assistantHtml && turn.assistantHtml.trim().length > 20) {
      window.dispatchEvent(new CustomEvent("restore-portal", { detail: turn }));
      onClose();
    } else {
      onClose();
      const html = await engine.execute(turn.userPrompt);
      window.dispatchEvent(new CustomEvent("restore-portal", { detail: { ...turn, assistantHtml: html } }));
    }
  };

  const exportBackup = async () => {
    try {
      const db = await engine.dbPromise;
      const chambers = await db.getAll("chambers");
      const dnaRules = await vault.getDNARules();
      const apiKeys = {
        openRouterKey: localStorage.getItem("openRouterKey"),
        googleAiKey: localStorage.getItem("googleAiKey"),
      };

      const backup = JSON.stringify({ chambers, dnaRules, apiKeys }, null, 2);
      const blob = new Blob([backup], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `portalforge-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export failed", err);
      alert("Failed to export backup.");
    }
  };

  const importBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        const db = await engine.dbPromise;
        if (data.chambers && Array.isArray(data.chambers)) {
          for (const chamber of data.chambers) {
            await db.put("chambers", chamber);
          }
        }
        if (data.dnaRules && Array.isArray(data.dnaRules)) {
          for (const rule of data.dnaRules) {
            await vault.saveDNARule(rule);
          }
        }
        if (data.apiKeys) {
          if (data.apiKeys.openRouterKey) localStorage.setItem("openRouterKey", data.apiKeys.openRouterKey);
          if (data.apiKeys.googleAiKey) localStorage.setItem("googleAiKey", data.apiKeys.googleAiKey);
        }
        alert("Backup imported successfully!");
        refreshAll();
      } catch (err) {
        console.error("Import failed", err);
        alert("Failed to import backup: Invalid file format.");
      }
    };
    reader.readAsText(file);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg h-full bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col">
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-indigo-400" />
            <h2 className="font-bold text-slate-200">Permanent Memory Chambers</h2>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={exportBackup} 
              className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded transition-colors"
            >
              <Download size={12} /> Export
            </button>
            <label className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded transition-colors cursor-pointer">
              <Upload size={12} /> Import
              <input type="file" accept=".json" onChange={importBackup} className="hidden" />
            </label>
            <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 ml-2">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Workspace Switcher Bar */}
        <div className="p-3 bg-slate-950 border-b border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-indigo-400 tracking-wider flex items-center gap-1">
              <Layers size={12} /> Active Workspace
            </span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                placeholder="New workspace..."
                value={newWorkspaceName}
                onChange={e => setNewWorkspaceName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && newWorkspaceName.trim()) {
                    addChamber(newWorkspaceName.trim());
                    setNewWorkspaceName('');
                  }
                }}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500 w-32"
              />
              <button
                onClick={() => {
                  if (newWorkspaceName.trim()) {
                    addChamber(newWorkspaceName.trim());
                    setNewWorkspaceName('');
                  }
                }}
                className="p-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs"
                title="Create Workspace"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {chambersList.map(ch => (
              <div key={ch} className="flex items-center gap-1">
                <button
                  onClick={() => setActiveChamber(ch)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${activeChamber === ch ? 'bg-indigo-600 text-white shadow' : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}
                >
                  {ch}
                </button>
                {chambersList.length > 1 && (
                  <button
                    onClick={() => removeChamber(ch)}
                    className="text-slate-600 hover:text-red-400 text-xs px-0.5"
                    title="Remove Workspace"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-6">
          {/* Verbatim Memory Chambers */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase text-indigo-400 tracking-widest flex items-center gap-1.5">
                <MessageSquare size={13} /> {activeChamber} Chambers ({turns.length})
              </h3>
              {turns.length > 0 && (
                <button onClick={clearAllChambers} className="text-[11px] text-red-400 hover:text-red-300 underline">
                  Purge Active Chamber
                </button>
              )}
            </div>
            {turns.length === 0 ? (
              <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500 italic">
                No saved portal turns in "{activeChamber}". Generated portals will be archived here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {turns.map((turn) => (
                  <div key={turn.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 hover:border-indigo-500/40 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => setExpandedId(expandedId === turn.id ? null : turn.id)}
                        className="text-left flex-1"
                      >
                        <div className="text-[10px] font-mono text-slate-500 mb-1">
                          {new Date(turn.timestamp).toLocaleString()} • {(turn.assistantHtml.length / 1024).toFixed(1)} KB
                        </div>
                        <div className={`text-xs text-slate-200 ${expandedId === turn.id ? "whitespace-pre-wrap" : "line-clamp-2"}`}>
                          {turn.userPrompt}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => restoreBuild(turn)}
                          title="Restore This Portal Build"
                          className="p-1.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg transition-colors"
                        >
                          <Play size={13} />
                        </button>
                        <button
                          onClick={() => deleteTurn(turn.id)}
                          title="Delete Memory Entry"
                          className="p-1.5 hover:bg-red-950 text-slate-500 hover:text-red-400 rounded-lg transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* DNA Rules Section */}
          <section>
            <h3 className="text-xs font-bold uppercase text-slate-500 tracking-widest mb-3">Pinned Core DNA Rules</h3>
            <div className="space-y-2 mb-3">
              {rules.map((rule) => (
                <div key={rule.id} className="p-3 bg-slate-800/70 rounded-lg border border-slate-700 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-indigo-400 mb-0.5">{rule.trigger}</div>
                    <div className="text-slate-300">{rule.constraint}</div>
                  </div>
                  <button onClick={() => deleteRule(rule.id)} className="p-1 text-slate-500 hover:text-red-400">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Trigger (e.g. All Portals)..."
                className="bg-slate-950 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                value={newRule.trigger}
                onChange={(e) => setNewRule({ ...newRule, trigger: e.target.value })}
              />
              <input
                placeholder="Permanent Constraint..."
                className="bg-slate-950 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                value={newRule.constraint}
                onChange={(e) => setNewRule({ ...newRule, constraint: e.target.value })}
              />
              <button onClick={addRule} className="col-span-2 py-2 bg-indigo-600 rounded text-xs font-bold hover:bg-indigo-500 transition-colors">
                Inject DNA Rule
              </button>
            </div>
          </section>

          {/* Files Section */}
          <section>
            <h3 className="text-xs font-bold uppercase text-slate-500 tracking-widest mb-3">Knowledge Base Files</h3>
            <div className="grid grid-cols-1 gap-2">
              {files.map((file) => (
                <div key={file.id} className="flex items-center justify-between p-3 bg-slate-800/70 rounded-lg border border-slate-700">
                  <div className="flex items-center gap-3 overflow-hidden">
                    <FileText size={16} className="text-indigo-400 shrink-0" />
                    <span className="text-xs truncate text-slate-200">{file.name}</span>
                  </div>
                  <button onClick={() => deleteFile(file.id)} className="p-1 text-slate-500 hover:text-red-400">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
