import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AppState {
  openRouterKey: string;
  googleAiKey: string;
  routingMode: 'auto' | 'manual';
  speechToSpeech: boolean;
  setOpenRouterKey: (key: string) => void;
  setGoogleAiKey: (key: string) => void;
  setRoutingMode: (mode: 'auto' | 'manual') => void;
  toggleSpeechToSpeech: () => void;
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      openRouterKey: '',
      googleAiKey: '',
      routingMode: 'auto',
      speechToSpeech: false,
      setOpenRouterKey: (key) => set({ openRouterKey: key }),
      setGoogleAiKey: (key) => set({ googleAiKey: key }),
      setRoutingMode: (mode) => set({ routingMode: mode }),
      toggleSpeechToSpeech: () => set((state) => ({ speechToSpeech: !state.speechToSpeech })),
    }),
    {
      name: 'ai-engine-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
