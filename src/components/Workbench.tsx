import React from 'react';
import { Terminal } from 'lucide-react';

interface WorkbenchProps {
  payload: any;
}

export const Workbench: React.FC<WorkbenchProps> = ({ payload }) => {
  return (
    <div className="w-[380px] shrink-0 h-full flex flex-col bg-slate-900 border-r border-slate-800">
      <div className="h-10 flex items-center px-3 border-b border-slate-800 bg-slate-950 text-slate-400 text-xs font-mono uppercase tracking-widest">
        <Terminal size={14} className="mr-2" />
        Payload Inspector
      </div>
      <div className="flex-1 overflow-auto p-4 font-mono text-sm">
        {payload ? (
          <pre className="text-indigo-300 whitespace-pre-wrap">
            {JSON.stringify(payload, null, 2)}
          </pre>
        ) : (
          <div className="h-full flex items-center justify-center text-slate-600 italic">
            Waiting for pipeline execution...
          </div>
        )}
      </div>
    </div>
  );
};
