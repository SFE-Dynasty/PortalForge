import React, { useState, useEffect, useCallback } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Settings2 } from 'lucide-react';
import { useStore } from '../store/useStore';

interface VoiceSuiteProps {
  onTranscript: (text: string) => void;
  onSpeak: (text: string) => void;
}

export const VoiceSuite: React.FC<VoiceSuiteProps> = ({ onTranscript, onSpeak }) => {
  const { speechToSpeech } = useStore();
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showPersona, setShowPersona] = useState(false);
  const [pitch, setPitch] = useState(1.06);
  const [rate, setRate] = useState(0.94);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');

  // Helper to select optimal majestic feminine voice
  const findOptimalVoice = (availableVoices: SpeechSynthesisVoice[]): string => {
    const preferredNames = [
      "Ava (Premium)", "Zoe (Premium)", "Nicky (Enhanced)", 
      "Ava", "Zoe", "Serena", "Allison", "Samantha", "Victoria", "Karen"
    ];

    for (const name of preferredNames) {
      const found = availableVoices.find(v => v.name.toLowerCase().includes(name.toLowerCase()));
      if (found) return found.voiceURI;
    }

    const fallbackFemale = availableVoices.find(v => /female|woman|girl|samantha|victoria|karen|serena|ava|zoe/i.test(v.name));
    if (fallbackFemale) return fallbackFemale.voiceURI;

    return availableVoices[0]?.voiceURI || '';
  };

  // useEffect 1: loading speechSynthesis voices with onvoiceschanged and fallback
  useEffect(() => {
    const updateVoices = () => {
      const availableVoices = window.speechSynthesis.getVoices();
      setVoices(availableVoices);
      if (availableVoices.length > 0 && !selectedVoiceUri) {
        setSelectedVoiceUri(findOptimalVoice(availableVoices));
      }
    };

    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;

    const timer = setTimeout(updateVoices, 200);

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
      clearTimeout(timer);
    };
  }, [selectedVoiceUri]);

  // useEffect 2: initializing webkitSpeechRecognition
  useEffect(() => {
    if (!('webkitSpeechRecognition' in window)) {
      console.warn('Speech recognition not supported in this browser.');
      return;
    }

    const recognition = new (window as any).webkitSpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      onTranscript(transcript);
      setIsListening(false);
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    (window as any).voiceRecognition = recognition;
  }, [onTranscript]);

  const toggleListen = () => {
    if (isListening) {
      (window as any).voiceRecognition?.stop();
    } else {
      setIsListening(true);
      (window as any).voiceRecognition?.start();
    }
  };

  // Natural cadence queue speak method with clause-by-clause pauses
  const speak = useCallback((text: string) => {
    if (isMuted || !text) return;
    window.speechSynthesis.cancel();

    // Clean markdown/special formatting for speech
    const cleanText = text.replace(/[*#_`[\]()]/g, '').trim();
    // Split into sentences/clauses for natural cadence and breathing room
    const clauses = cleanText.match(/[^.!?]+[.!?]+|\S+/g) || [cleanText];

    clauses.forEach((clause, index) => {
      const utterance = new SpeechSynthesisUtterance(clause.trim());
      utterance.pitch = pitch;
      utterance.rate = rate;
      if (selectedVoiceUri) {
        const foundVoice = voices.find(v => v.voiceURI === selectedVoiceUri);
        if (foundVoice) {
          utterance.voice = foundVoice;
        }
      }
      // Add brief pause delay simulation or subtle spacing between clauses if needed
      window.speechSynthesis.speak(utterance);
    });

    onSpeak(text);
  }, [isMuted, pitch, rate, selectedVoiceUri, voices, onSpeak]);

  // Expose speak to window so App.tsx / Copilot can call it
  useEffect(() => {
    (window as any).voiceSpeak = speak;
  }, [speak]);

  // Listen for copilot-speak custom event
  useEffect(() => {
    const handleCopilotSpeak = (e: any) => {
      if (speechToSpeech && e.detail) {
        speak(e.detail);
      }
    };
    window.addEventListener("copilot-speak", handleCopilotSpeak);
    return () => window.removeEventListener("copilot-speak", handleCopilotSpeak);
  }, [speechToSpeech, speak]);

  return (
    <div className="fixed bottom-24 right-8 flex flex-col gap-2 items-end">
      {showPersona && (
        <div className="mb-2 p-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-72 animate-in slide-in-from-bottom-4 duration-300">
          <h3 className="text-slate-300 text-xs font-bold uppercase tracking-tighter mb-4 flex items-center gap-2">
            <Settings2 size={14} /> Voice Persona
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                <span>Voice</span>
                <span>{voices.length} available</span>
              </div>
              <select
                value={selectedVoiceUri}
                onChange={(e) => setSelectedVoiceUri(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded p-2 outline-none"
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                <span>Pitch</span>
                <span>{pitch.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="0.1" max="2" step="0.05" 
                value={pitch} onChange={e => setPitch(parseFloat(e.target.value))}
                className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                <span>Rate</span>
                <span>{rate.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="0.1" max="2" step="0.05" 
                value={rate} onChange={e => setRate(parseFloat(e.target.value))}
                className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>
            <button 
              onClick={() => speak("Hello! I am your majestic feminine voice engine, operating with natural cadence and warmth.")}
              className="w-full py-2 bg-indigo-600/20 text-indigo-400 text-xs rounded-lg hover:bg-indigo-600/30 transition-colors"
            >
              Audition Voice
            </button>
          </div>
        </div>
      )}
      
      <button 
        onClick={() => setShowPersona(!showPersona)}
        className="p-4 rounded-full bg-slate-800 text-slate-400 hover:bg-slate-700 transition-colors shadow-xl"
      >
        <Settings2 size={24} />
      </button>

      <button 
        onClick={toggleListen}
        className={`p-4 rounded-full shadow-xl transition-all duration-300 ${
          isListening ? 'bg-red-500 animate-pulse scale-110' : 'bg-indigo-600 hover:bg-indigo-500'
        } text-white`}
      >
        {isListening ? <MicOff size={24} /> : <Mic size={24} />}
      </button>
      <button 
        onClick={() => setIsMuted(!isMuted)}
        className="p-4 rounded-full bg-slate-800 text-slate-400 hover:bg-slate-700 transition-colors shadow-xl"
      >
        {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
      </button>
    </div>
  );
};
