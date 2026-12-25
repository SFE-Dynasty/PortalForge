import React, { useState, useEffect } from 'react';
import { X, FileText, Trash2, Plus } from 'lucide-react';
import { vault, DNARule, VaultFile } from '../services/Vault';

export const MemoryVaultDrawer: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [rules, setRules] = useState<DNARule[]>([]);
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [newRule, setNewRule] = useState({ trigger: '', constraint: '' });

  useEffect(() => {
    if (isOpen) {
      vault.getDNARules().then(setRules);
      vault.getFiles().then(setFiles);
    }
  }, [isOpen]);

  const addRule = async () => {
    if (!newRule.trigger || !newRule.constraint) return;
    await vault.saveDNARule({
      id: `rule_${Date.now()}`,
      trigger: newRule.trigger,
      constraint: newRule.constraint,
      priority: 1,
    });
    setNewRule({ trigger: '', constraint: '' });
    const updated = await vault.getDNARules();
    setRules(updated);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md h-full bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-800">
          <h2 className="font-bold text-slate-200">Memory Vault</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-6">
          {/* DNA Rules Section */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase text-slate-500 tracking-widest">DNA Rules</h3>
              <Plus size={14} className="text-slate-500" />
            </div>
            <div className="space-y-2 mb-4">
              {rules.map(rule => (
                <div key={rule.id} className="p-3 bg-slate-800 rounded-lg border border-slate-700 text-sm">
                  <div className="font-bold text-indigo-400 mb-1">{rule.trigger}</div>
                  <div className="text-slate-400">{rule.constraint}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input 
                placeholder="Trigger..." 
                className="bg-slate-950 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                value={newRule.trigger}
                onChange={e => setNewRule({...newRule, trigger: e.target.value})}
              />
              <input 
                placeholder="Constraint..." 
                className="bg-slate-950 border border-slate-700 p-2 rounded text-xs outline-none focus:border-indigo-500"
                value={newRule.constraint}
                onChange={e => setNewRule({...newRule, constraint: e.target.value})}
              />
              <button onClick={addRule} className="col-span-2 py-2 bg-indigo-600 rounded text-xs font-bold hover:bg-indigo-500 transition-colors">
                Inject DNA Rule
              </button>
            </div>
          </section>

          {/* Files Section */}
          <section>
            <h3 className="text-xs font-bold uppercase text-slate-500 tracking-widest mb-3">Knowledge Base</h3>
            <div className="grid grid-cols-1 gap-2">
              {files.map(file => (
                <div key={file.id} className="flex items-center justify-between p-3 bg-slate-800 rounded-lg border border-slate-700 group">
                  <div className="flex items-center gap-3 overflow-hidden">
                    <FileText size={16} className="text-slate-500 shrink-0" />
                    <span className="text-sm truncate text-slate-300">{file.name}</span>
                  </div>
                  <button className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-red-400 transition-all">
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
