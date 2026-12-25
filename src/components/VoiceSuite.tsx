import React, { useState, useEffect } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useStore } from '../store/useStore';

interface VoiceSuiteProps {
  onTranscript: (text: string) => void;
  onSpeak: (text: string) => void;
}

export const VoiceSuite: React.FC<VoiceSuiteProps> = ({ onTranscript, onSpeak }) => {
  const { speechToSpeech } = useStore();
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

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

    window.voiceRecognition = recognition;
  }, [onTranscript]);

  const toggleListen = () => {
    if (isListening) {
      (window as any).voiceRecognition?.stop();
    } else {
      setIsListening(true);
      (window as any).voiceRecognition?.start();
    }
  };

  const speak = (text: string) => {
    if (isMuted) return;
    const utterance = new SpeechSynthesisUtterance(text);
    // Warm feminine persona simulation
    utterance.pitch = 1.1;
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="fixed bottom-24 right-8 flex flex-col gap-2">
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
