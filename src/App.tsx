import React, { useState, useCallback, useEffect } from 'react';
import { Layout } from './components/Layout';
import { Workbench } from './components/Workbench';
import { PortalSandbox } from './components/PortalSandbox';
import { SettingsModal } from './components/SettingsModal';
import { MemoryVaultDrawer } from './components/MemoryVaultDrawer';
import { VoiceSuite } from './components/VoiceSuite';
import { engine } from './services/Engine';
import { vault } from './services/Vault';
import { Exporter } from './services/Exporter';

export default function App() {
  const [pipelineStatus, setPipelineStatus] = useState<('idle' | 'intent' | 'ux' | 'sentinel' | 'render')[]>([]);
  const [payload, setPayload] = useState<any>(null);
  React.useEffect(() => {
    const onHtml = (e: any) => setPayload((prev: any) => ({ ...(prev || {}), output: e.detail, timestamp: Date.now() }));
    window.addEventListener('portal-html-updated', onHtml);
    return () => window.removeEventListener('portal-html-updated', onHtml);
  }, []);
  const [output, setOutput] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);

  useEffect(() => {
    const handleStatusUpdate = (event: any) => {
      const status = event.detail;
      const stages: ('idle' | 'intent' | 'ux' | 'sentinel' | 'render')[] = ['intent', 'ux', 'sentinel', 'render'];
      
      if (status === 'idle') {
        setPipelineStatus([]);
        return;
      }

      const index = stages.indexOf(status);
      if (index !== -1) {
        setPipelineStatus(stages.slice(0, index + 1));
      }
    };

    window.addEventListener('engine-status', handleStatusUpdate);
    return () => window.removeEventListener('engine-status', handleStatusUpdate);
  }, []);

  const runPipeline = useCallback(async (prompt: string) => {
    // Handle @filename tagging
    let processedPrompt = prompt;
    const fileMatches = prompt.match(/@(\w+)/g);
    if (fileMatches) {
      for (const match of fileMatches) {
        const fileName = match.substring(1);
        const files = await vault.getFiles();
        const found = files.find(f => f.name.includes(fileName));
        if (found) {
          processedPrompt += `\n\n[File: ${found.name}]\n${found.content}`;
        }
      }
    }

    try {
      const result = await engine.execute(processedPrompt);
      setOutput(result);
      setPayload({
        input: processedPrompt,
        output: result,
        timestamp: Date.now(),
        engineVersion: '1.0.0-stable'
      });
    } catch (e: any) {
      console.error(e);
    }
  }, []);

  const handleFileUpload = async (file: File) => {
    await vault.uploadFile(file);
    setIsVaultOpen(true);
  };

  const handleRuntimeError = async (error: string) => {
    console.warn('Sandbox Error Detected:', error);
    // Auto-patching is now handled inside PortalSandbox.tsx for hot-swapping,
    // but we can still log it or trigger a global pipeline run if needed.
  };

  return (
    <Layout 
      pipelineStatus={pipelineStatus}
      onPromptSubmit={runPipeline}
      onFileUpload={handleFileUpload}
      onOpenSettings={() => setIsSettingsOpen(true)}
      onOpenVault={() => setIsVaultOpen(true)}
    >
      <div className="flex h-full">
        <Workbench payload={payload} />
        <PortalSandbox content={output} onRuntimeError={handleRuntimeError} />
      </div>

      <VoiceSuite 
        onTranscript={(text) => runPipeline(text)} 
        onSpeak={(text) => {
          if ((window as any).voiceSpeak) {
            (window as any).voiceSpeak(text);
          } else {
            const utterance = new SpeechSynthesisUtterance(text);
            window.speechSynthesis.speak(utterance);
          }
        }}
      />

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <MemoryVaultDrawer isOpen={isVaultOpen} onClose={() => setIsVaultOpen(false)} />
      
      {output && (
        <button 
          onClick={() => Exporter.downloadAsHtml(output)}
          className="fixed bottom-24 left-8 p-3 bg-slate-800 text-slate-400 rounded-lg hover:text-white transition-colors text-xs font-bold border border-slate-700"
        >
          EXPORT HTML
        </button>
      )}
    </Layout>
  );
}
