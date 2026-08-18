import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Send, 
  Users, 
  Bot, 
  X, 
  Plus, 
  StickyNote, 
  MessageSquare,
  Zap,
  Check
} from 'lucide-react';
import { CanvasItem, StickyNoteItem } from '../types';

export interface ChatMessage {
  id: string;
  sender: string;
  role: 'user' | 'assistant' | 'collaborator';
  text: string;
  time: number;
  color?: string;
  suggestedItems?: any[];
}

interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CanvasItem[];
  userName: string;
  userColor: string;
  roomId: string;
  onAddItem: (item: CanvasItem) => void;
  onSendRoomMessage?: (text: string) => void;
  roomMessages: ChatMessage[];
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  isOpen,
  onClose,
  items,
  userName,
  userColor,
  roomId,
  onAddItem,
  onSendRoomMessage,
  roomMessages,
}) => {
  const [activeTab, setActiveTab] = useState<'ai' | 'room'>('ai');
  const [inputMessage, setInputMessage] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'Gemini Co-Pilot',
      role: 'assistant',
      text: 'Hello! I am your SketchMind AI Co-Pilot. You can ask me to brainstorm ideas, summarize this whiteboard, suggest software architectures, or generate new sticky notes.',
      time: Date.now(),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, activeTab, aiMessages, roomMessages]);

  const generateWhiteboardContext = () => {
    if (items.length === 0) return 'The whiteboard is currently empty.';
    const counts = { shapes: 0, stickyNotes: 0, strokes: 0, texts: 0 };
    const notesText: string[] = [];

    items.forEach((item) => {
      if (item.type === 'shape') counts.shapes++;
      if (item.type === 'sticky') {
        counts.stickyNotes++;
        if (item.text) notesText.push(`"${item.text}"`);
      }
      if (item.type === 'stroke') counts.strokes++;
      if (item.type === 'text') counts.texts++;
    });

    let summary = `Total Items: ${items.length} (${counts.shapes} shapes, ${counts.stickyNotes} sticky notes, ${counts.texts} text nodes, ${counts.strokes} drawing strokes).`;
    if (notesText.length > 0) {
      summary += ` Sticky note contents: [${notesText.slice(0, 8).join(', ')}]`;
    }
    return summary;
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputMessage.trim();
    if (!text) return;

    if (activeTab === 'room') {
      if (onSendRoomMessage) {
        onSendRoomMessage(text);
      }
      setInputMessage('');
      return;
    }

    // AI Tab
    const userMsg: ChatMessage = {
      id: 'msg_' + Math.random().toString(36).substring(2, 9),
      sender: userName,
      role: 'user',
      text,
      time: Date.now(),
      color: userColor,
    };

    setAiMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setIsAiLoading(true);

    try {
      const whiteboardContext = generateWhiteboardContext();
      const messagesPayload = [...aiMessages, userMsg].map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        content: m.text,
      }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messagesPayload,
          whiteboardContext,
        }),
      });

      const data = await res.json();
      const aiReply: ChatMessage = {
        id: 'reply_' + Math.random().toString(36).substring(2, 9),
        sender: 'Gemini Co-Pilot',
        role: 'assistant',
        text: data.reply || 'I am ready to help you build out your ideas.',
        time: Date.now(),
      };

      setAiMessages((prev) => [...prev, aiReply]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          sender: 'Gemini Co-Pilot',
          role: 'assistant',
          text: 'I had trouble connecting right now. Please try again!',
          time: Date.now(),
        },
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleInsertStickyFromChat = (text: string) => {
    const newNote: StickyNoteItem = {
      id: 'sticky_' + Math.random().toString(36).substring(2, 9),
      type: 'sticky',
      x: Math.floor(window.innerWidth / 2 - 90 + (Math.random() * 80 - 40)),
      y: Math.floor(window.innerHeight / 2 - 60 + (Math.random() * 80 - 40)),
      width: 180,
      height: 130,
      color: '#fef08a',
      textColor: '#1e293b',
      text: text.length > 80 ? text.substring(0, 80) + '…' : text,
      timestamp: Date.now(),
    };
    onAddItem(newNote);
  };

  if (!isOpen) return null;

  const currentMessages = activeTab === 'ai' ? aiMessages : roomMessages;

  return (
    <div className="absolute right-0 top-16 bottom-0 w-80 sm:w-96 bg-white border-l border-slate-200 shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-200 select-none">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-xl">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 leading-tight">Co-Pilot & Team Chat</h3>
            <p className="text-[10px] text-slate-500">Gemini 3.7 Flash & Real-Time Sync</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white p-1 gap-1">
        <button
          onClick={() => setActiveTab('ai')}
          className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'ai'
              ? 'bg-indigo-50 text-indigo-600 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Gemini AI Co-Pilot</span>
        </button>

        <button
          onClick={() => setActiveTab('room')}
          className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'room'
              ? 'bg-indigo-50 text-indigo-600 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Room Team ({roomMessages.length})</span>
        </button>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/50">
        {currentMessages.map((msg) => {
          const isUser = msg.role === 'user' || msg.sender === userName;
          const isAi = msg.role === 'assistant';

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1`}
            >
              <div className="flex items-center gap-1.5 px-1">
                <span className="text-[10px] font-semibold text-slate-500">
                  {isAi ? 'Gemini 3.7 Flash' : msg.sender}
                </span>
                <span className="text-[9px] text-slate-400">
                  {new Date(msg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <div
                className={`p-3 rounded-2xl text-xs max-w-[88%] leading-relaxed shadow-xs relative group ${
                  isUser
                    ? 'bg-indigo-600 text-white rounded-br-xs'
                    : isAi
                    ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                    : 'bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-bl-xs'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {/* Quick Add Sticky Note from AI response */}
                {isAi && msg.text.length > 10 && (
                  <button
                    onClick={() => handleInsertStickyFromChat(msg.text)}
                    className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1 text-[10px] text-indigo-600 hover:text-indigo-700 font-semibold cursor-pointer"
                  >
                    <StickyNote className="w-3 h-3 text-amber-500" />
                    <span>Drop as Sticky Note on Canvas</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {isAiLoading && activeTab === 'ai' && (
          <div className="flex items-center gap-2 p-3 bg-white border border-slate-200 rounded-2xl max-w-[80%] shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
            <span className="text-xs text-slate-500">Gemini is thinking...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts for AI */}
      {activeTab === 'ai' && (
        <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto text-[10px]">
          <button
            onClick={() => setInputMessage('Summarize everything on this whiteboard')}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
          >
            Summarize board
          </button>
          <button
            onClick={() => setInputMessage('Suggest 3 next steps to add to this diagram')}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
          >
            Suggest next steps
          </button>
          <button
            onClick={() => setInputMessage('Critique our whiteboard layout')}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md whitespace-nowrap cursor-pointer"
          >
            Critique layout
          </button>
        </div>
      )}

      {/* Input Field */}
      <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
        <input
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          placeholder={activeTab === 'ai' ? 'Ask Gemini Co-Pilot...' : 'Message collaborators...'}
          className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800 font-sans"
        />
        <button
          type="submit"
          disabled={!inputMessage.trim() || isAiLoading}
          className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl transition-colors cursor-pointer shadow-xs"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
