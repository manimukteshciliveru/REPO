import { useState, useRef, useEffect } from 'react';
import { Send, MessageCircle, X, Loader2, Mic, MicOff, Sparkles, Bot } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../utils/api';
import { ecosyncToast } from '../../utils/ecosyncToast';

/**
 * DoubtsChat — Live doubts panel for instant faculty-level clarification.
 * Interrupts the lesson, sends doubt to server, and renders the AI's response.
 */
function DoubtsChat({ sessionId, currentStageIndex = 0, stageTitle = '', onDoubtResolved, className = '' }) {
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState(() => {
        try {
            const saved = sessionStorage.getItem(`ecosync_doubts_${sessionId || 'default'}`);
            return saved ? JSON.parse(saved) : [];
        } catch (_) {
            return [];
        }
    });
    const [loading, setLoading] = useState(false);
    const [isListening, setIsListening] = useState(false);

    const inputRef = useRef(null);
    const messagesEndRef = useRef(null);
    const recognitionRef = useRef(null);

    useEffect(() => {
        if (sessionId && messages.length > 0) {
            try {
                sessionStorage.setItem(`ecosync_doubts_${sessionId}`, JSON.stringify(messages));
            } catch (_) {}
        }
    }, [sessionId, messages]);

    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const sendDoubt = async (text) => {
        const trimmed = (text || input).trim();
        if (!trimmed || !sessionId || loading) return;

        const userMsg = { role: 'user', text: trimmed, ts: Date.now() };
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setLoading(true);

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId,
                doubt: trimmed,
                currentStageIndex
            });

            const resolution = res.data?.resolution;
            const aiMsg = {
                role: 'ai',
                text: resolution?.answer || 'Let me clarify that shortly!',
                stageTitle: resolution?.stageTitle,
                ts: Date.now()
            };
            setMessages(prev => [...prev, aiMsg]);
            ecosyncToast.doubtResolved();
            if (onDoubtResolved) onDoubtResolved(resolution);
        } catch (err) {
            setMessages(prev => [...prev, {
                role: 'ai',
                text: 'Connection issue — please try rephrasing your doubt.',
                ts: Date.now()
            }]);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendDoubt();
        }
    };

    const startVoice = () => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) return;

        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.onstart = () => setIsListening(true);
        rec.onend = () => setIsListening(false);
        rec.onresult = (event) => {
            const t = event.results[0][0].transcript;
            setInput(t);
            setTimeout(() => sendDoubt(t), 300);
        };
        recognitionRef.current = rec;
        rec.start();
    };

    const stopVoice = () => {
        recognitionRef.current?.stop();
        setIsListening(false);
    };

    // Suggested quick doubts
    const QUICK_DOUBTS = [
        'Can you give a simpler analogy?',
        'Why does this invariant work?',
        'What is the worst-case edge case?',
        'How does this differ from standard arrays?',
    ];

    return (
        <>
            {/* Floating Trigger Button — Kahoot 3D Chunky */}
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 px-6 py-4 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider border-b-4 border-[#9a3412] active:translate-y-1 active:border-b-0 shadow-lg shadow-orange-500/30 transition-all hover:scale-105 cursor-pointer"
                style={{ color: '#ffffff' }}
                title="Ask a live doubt"
            >
                <MessageCircle size={18} className="text-white" />
                <span>Ask Doubt</span>
            </button>

            {/* Drawer */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, x: 400 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 400 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                        className="fixed right-0 top-0 h-full w-full max-w-md z-50 flex flex-col bg-white border-l-2 border-slate-200 shadow-2xl"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-slate-100 bg-slate-50/80">
                            <div>
                                <h3 className="text-[#0f172a] font-black text-sm flex items-center gap-2">
                                    <Sparkles size={16} className="text-[#ea580c]" />
                                    <span>Live AI Doubt Resolution</span>
                                </h3>
                                <p className="text-xs text-slate-500 font-semibold mt-0.5 truncate max-w-[240px]">
                                    Stage: {stageTitle || `Stage ${currentStageIndex + 1}`}
                                </p>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Messages Area */}
                        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                            {messages.length === 0 && (
                                <div className="text-center py-8 space-y-3">
                                    <div className="w-14 h-14 rounded-3xl bg-orange-100 text-[#ea580c] flex items-center justify-center mx-auto shadow-xs"><Sparkles size={26} className="text-[#ea580c]" /></div>
                                    <h4 className="text-[#0f172a] font-black text-sm">Ask Any Question!</h4>
                                    <p className="text-xs text-slate-500 font-semibold max-w-xs mx-auto">
                                        Your AI instructor interrupts the lesson to clarify doubts with alternate mental models.
                                    </p>

                                    <div className="pt-3 space-y-2 text-left">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-[#334155] px-1">Quick Prompts:</p>
                                        {QUICK_DOUBTS.map((q, i) => (
                                            <button
                                                key={i}
                                                onClick={() => { setInput(q); setTimeout(() => sendDoubt(q), 50); }}
                                                className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-orange-50/60 text-xs text-slate-700 font-bold transition-all border border-slate-200 hover:border-orange-300 cursor-pointer"
                                            >
                                                {q}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {messages.map((msg, i) => (
                                <motion.div
                                    key={i}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    <div
                                        className={`max-w-[85%] rounded-2xl p-4 text-xs leading-relaxed ${
                                            msg.role === 'user'
                                                ? 'bg-[#ea580c] text-white rounded-tr-xs shadow-2xs font-semibold'
                                                : 'bg-slate-50 text-slate-800 rounded-tl-xs border-2 border-slate-200 font-medium'
                                        }`}
                                    >
                                        {msg.role === 'ai' && (
                                            <div className="flex items-center gap-1.5 mb-1.5 text-xs font-black text-[#ea580c]">
                                                <Bot size={13} className="text-[#ea580c]" />
                                                <span>AI Faculty</span>
                                            </div>
                                        )}
                                        <p className="whitespace-pre-wrap">{msg.text}</p>
                                    </div>
                                </motion.div>
                            ))}

                            {loading && (
                                <div className="flex justify-start">
                                    <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3.5 flex items-center gap-2 text-xs font-bold text-[#ea580c]">
                                        <Loader2 size={14} className="animate-spin" />
                                        <span>Synthesizing pedagogical clarification...</span>
                                    </div>
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input Footer */}
                        <div className="p-4 border-t-2 border-slate-100 bg-white">
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={isListening ? stopVoice : startVoice}
                                    className={`p-3 rounded-2xl transition-all cursor-pointer ${
                                        isListening
                                            ? 'bg-red-500 text-white animate-pulse border-b-4 border-red-700'
                                            : 'bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-600 border-2 border-slate-200 border-b-4 border-b-slate-300 active:translate-y-1 active:border-b-2'
                                    }`}
                                    title="Voice Doubt"
                                >
                                    {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                                </button>

                                <input
                                    ref={inputRef}
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="Type your doubt here..."
                                    className="flex-1 px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs font-semibold text-[#0f172a] placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all shadow-inner"
                                />

                                <button
                                    onClick={() => sendDoubt()}
                                    disabled={!input.trim() || loading}
                                    className="p-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white border-b-4 border-[#9a3412] active:translate-y-1 active:border-b-0 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    <Send size={16} />
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}

export default DoubtsChat;
