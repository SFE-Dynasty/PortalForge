import React, { useState, useCallback } from 'react';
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
  const [output, setOutput] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);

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

    setPipelineStatus(['intent']);
    try {
      // We simulate the pipeline stages for UI feedback
      // In a real implementation, the Engine would emit events for each stage
      setPipelineStatus(['intent', 'ux']);
      await new Promise(r => setTimeout(r, 800));
      
      setPipelineStatus(['intent', 'ux', 'sentinel']);
      await new Promise(r => setTimeout(r, 600));
      
      setPipelineStatus(['intent', 'ux', 'sentinel', 'render']);
      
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
    } finally {
      setPipelineStatus([]);
    }
  }, []);

  const handleFileUpload = async (file: File) => {
    await vault.uploadFile(file);
    setIsVaultOpen(true);
  };

  const handleRuntimeError = async (error: string) => {
    console.warn('Sandbox Error Detected:', error);
    // Auto-patching: Feed the error back into the engine to get a fix
    const patchPrompt = `The previous output caused a runtime error: ${error}. Please provide a corrected version of the code.`;
    await runPipeline(patchPrompt);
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
          const utterance = new SpeechSynthesisUtterance(text);
          window.speechSynthesis.speak(utterance);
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
