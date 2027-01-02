import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X, MessageSquare, Send, Wrench, ChevronUp, ChevronDown, Maximize2, Minimize2, Trash2, Pin, Download, FileUp, Zap, Search } from 'lucide-react';
import { engine } from '../services/Engine';
import { useStore } from '../store/useStore';

interface PortalSandboxProps {
  content: string;
  onRuntimeError: (error: string) => void;
}

interface ChatMessage {
  sender: 'user' | 'copilot';
  text: string;
}

const CommsFormattedBody: React.FC<{ text: string }> = ({ text }) => {
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          return (
            <div key={i} className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 pt-2 pb-1 border-b border-indigo-500/20">
              {trimmed.replace(/^#{2,3}\s+/, '')}
            </div>
          );
        }
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const cleanLine = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
          part.startsWith('**') && part.endsWith('**')
            ? <strong key={idx} className="font-semibold text-white">{part.slice(2, -2)}</strong>
            : <span key={idx}>{part}</span>
        );
        return isBullet ? (
          <div key={i} className="flex items-start gap-2 pl-1">
            <span className="text-indigo-400">•</span>
            <div className="flex-1 leading-relaxed">{parts}</div>
          </div>
        ) : (
          <p key={i} className="leading-relaxed">{parts}</p>
        );
      })}
    </div>
  );
};

export const PortalSandbox: React.FC<PortalSandboxProps> = ({ content, onRuntimeError }) => {
  const repairCountRef = useRef(0);
  const [currentHtml, setCurrentHtml] = useState(content);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isChatExpanded, setIsChatExpanded] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [forgingChars, setForgingChars] = useState<number | null>(null);
  const [renderKey, setRenderKey] = useState(0);
  const activeChamber = useStore(state => state.activeChamber);
  const [pins, setPins] = useState<{ id: string; name: string; html: string }[]>([]);
  const [droppedFileContent, setDroppedFileContent] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [useDeepSearch, setUseDeepSearch] = useState(false);
  const [liveAppState, setLiveAppState] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const addMessage = (sender: 'user' | 'copilot', text: string) => {
    setMessages(prev => [...prev, { sender, text }]);
  };

  const extractComms = (html: string) => {
    const match = html.match(/<div[^>]*id=["']copilot-voice-summary["'][^>]*>([\s\S]*?)<\/div>/i);
    if (match && match[1]?.trim()) {
      const summary = match[1].replace(/<[^>]+>/g, '').trim();
      addMessage('copilot', summary);
    }
  };

  useEffect(() => {
    repairCountRef.current = 0;
    setForgingChars(null);
    if (content.startsWith('<!-- CHAT_REPLY -->')) {
      const summary = content.replace('<!-- CHAT_REPLY -->', '').replace(/<[^>]+>/g, '').trim();
      addMessage('copilot', summary);
    } else {
      setCurrentHtml(content);
      extractComms(content);
    }
  }, [content]);

  useEffect(() => {
    engine.getCommsHistory().then((saved) => {
      if (saved && saved.length > 0) setMessages(saved);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isChatOpen]);

  useEffect(() => {
    const handleStreamChunk = (e: any) => {
      const chunk = e.detail;
      if (typeof chunk === 'string') {
        setForgingChars(chunk === "" ? null :