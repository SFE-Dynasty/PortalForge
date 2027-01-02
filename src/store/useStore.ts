import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AppState {
  openRouterKey: string;
  googleAiKey: string;
  routingMode: 'auto' | 'manual';
  speechToSpeech: boolean;
  activeChamber: string;
  chambersList: string[];
  setOpenRouterKey: (key: string) => void;
  setGoogleAiKey: (key: string) => void;
  setRoutingMode: (mode: 'auto' | 'manual') => void;
  toggleSpeechToSpeech: () => void;
  setActiveChamber: (chamber: string) => void;
  addChamber: (chamber: string) => void;
  removeChamber: (chamber: string) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      openRouterKey: '',
      googleAiKey: '',
      routingMode: 'auto',
      speechToSpeech: false,
      activeChamber: 'Systems Architecture',
      chambersList: ['Systems Architecture', 'Primary Chamber'],
      setOpenRouterKey: (key) => set({ openRouterKey: key }),
      setGoogleAiKey: (key) => set({ googleAiKey: key }),
      setRoutingMode: (mode) => set({ routingMode: mode }),
      toggleSpeechToSpeech: () => set((state) => ({ speechToSpeech: !state.speechToSpeech })),
      setActiveChamber: (chamber) => set({ activeChamber: chamber }),
      addChamber: (chamber) => {
        const trimmed = chamber.trim();
        if (!trimmed || get().chambersList.includes(trimmed)) return;
        set({ chambersList: [...get().chambersList, trimmed], activeChamber: trimmed });
      },
      removeChamber: (chamber) => {
        const list = get().chambersList.filter(c => c !== chamber);
        if (list.length === 0) return;
        const newActive = get().activeChamber === chamber ? list[0] : get().activeChamber;
        set({ chambersList: list, activeChamber: newActive });
      },
    }),
    {
      name: 'ai-engine-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
