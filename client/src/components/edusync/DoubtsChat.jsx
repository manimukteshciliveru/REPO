import { useState, useRef, useEffect } from 'react';
import { Send, MessageCircle, X, Loader2, Mic, MicOff, Sparkles, Bot } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../utils/api';
import { edusyncToast } from '../../utils/edusyncToast';

/**
 * DoubtsChat — Live doubts panel for instant tutor clarification & mid-lesson barge-in.
 */
function DoubtsChat({
    sessionId,
    currentStageIndex = 0,
    stageTitle = '',
    mode = 'live_teacher',
    onBeforeAsk = null,
    onDoubtResolved,
    className = ''
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState(() => {
        try {
            const saved = sessionStorage.getItem(`edusync_doubts_${sessionId || 'default'}`);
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
                sessionStorage.setItem(`edusync_doubts_${sessionId}`, JSON.stringify(messages));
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

        if (onBeforeAsk) onBeforeAsk();

        const userMsg = { role: 'user', text: trimmed, ts: Date.now() };
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setLoading(true);

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId,
                doubt: trimmed,
                stageIndex: currentStageIndex,
                mode,
                interrupted: true
            });

            const resolution = res.data?.resolution || res.data;
            const aiMsg = {
                role: 'ai',
                text: resolution?.answer || 'Let me clarify that step by step!',
                spokenAnswer: resolution?.spokenAnswer,
                stageTitle: resolution?.stageTitle,
                ts: Date.now()
            };
            setMessages(prev => [...prev, aiMsg]);
            edusyncToast.doubtResolved();
            if (onDoubtResolved) onDoubtResolved(resolution);
        } catch (_) {
            setMessages(prev => [...prev, {
                role: 'ai',
                text: 'Connection issue — please try rephrasing your question.',
                ts: Date.now()
            }]);
            edusyncToast.doubtFailed();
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

        if (onBeforeAsk) onBeforeAsk();

        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.onstart = () => setIsListening(true);
        rec.onend = () => setIsListening(false);
        rec.onresult = (event) => {
            const t = event.results[0][0].transcript;
            setInput(t);
            setTimeout(() => sendDoubt(t), 250);
        };
        recognitionRef.current = rec;
        rec.start();
    };

    const stopVoice = () => {
        recognitionRef.current?.stop();
        setIsListening(false);
    };

    return (
        <div className={`fixed bottom-6 right-6 z-40 ${className}`}>
            {!isOpen && (
                <button
                    onClick={() => {
                        if (onBeforeAsk) onBeforeAsk();
                        setIsOpen(true);
                    }}
                    className="btn-edusync-gradient flex items-center gap-2.5 text-white px-5 py-3.5 rounded-full cursor-pointer shadow-xl"
                >
                    <MessageCircle size={18} className="text-white" />
                    <span className="text-xs font-black uppercase tracking-wider">Interrupt / Ask Tutor</span>
                    {messages.length > 0 && (
                        <span className="w-5 h-5 rounded-full bg-white text-[#ea580c] text-[10px] font-black flex items-center justify-center shadow-2xs">
                            {messages.length}
                        </span>
                    )}
                </button>
            )}

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="w-80 sm:w-96 bg-white border-2 border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
                        style={{ height: '470px' }}
                    >
                        <div className="px-4 py-3.5 bg-gradient-to-r from-[#ea580c] to-amber-600 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                                    <Sparkles size={16} className="text-white" />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black text-white leading-tight">Ask AI Tutor Anytime</h4>
                                    {stageTitle && (
                                        <p className="text-[10px] text-orange-100 font-semibold truncate max-w-[180px]">{stageTitle}</p>
                                    )}
                                </div>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
                            {messages.length === 0 ? (
                                <div className="text-center py-8 px-4 space-y-2.5">
                                    <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#ea580c] flex items-center justify-center mx-auto">
                                        <Bot size={24} />
                                    </div>
                                    <p className="text-xs font-bold text-[#0f172a]">Paused lesson cleanly!</p>
                                    <p className="text-[11px] text-slate-500 font-semibold leading-relaxed">
                                        Ask by typing or using your mic — I will clarify directly and help you pick right back up.
                                    </p>
                                </div>
                            ) : (
                                messages.map((msg, i) => (
                                    <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                        <div
                                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                                                msg.role === 'user'
                                                    ? 'bg-[#ea580c] text-white font-semibold rounded-tr-sm'
                                                    : 'bg-white border-2 border-slate-200 text-slate-800 font-medium rounded-tl-sm whitespace-pre-wrap'
                                            }`}
                                        >
                                            {msg.text}
                                        </div>
                                        {msg.stageTitle && msg.role === 'ai' && (
                                            <span className="text-[9px] text-slate-400 font-bold mt-1 px-1">
                                                Section: {msg.stageTitle}
                                            </span>
                                        )}
                                    </div>
                                ))
                            )}

                            {loading && (
                                <div className="flex items-start">
                                    <div className="bg-white border-2 border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs text-slate-600 flex items-center gap-2 font-semibold">
                                        <Loader2 size={14} className="animate-spin text-[#ea580c]" /> Thinking...
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        <div className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
                            <button
                                onClick={isListening ? stopVoice : startVoice}
                                className={`p-2 rounded-xl transition-all cursor-pointer ${
                                    isListening
                                        ? 'bg-red-500 text-white animate-pulse'
                                        : 'bg-slate-100 text-slate-600 hover:text-orange-600 hover:bg-orange-50'
                                }`}
                                title="Ask by Voice"
                            >
                                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                            </button>

                            <input
                                ref={inputRef}
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Ask anything right here..."
                                className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-[#0f172a] placeholder-slate-400 focus:outline-none focus:border-orange-400 focus:bg-white transition-all"
                            />

                            <button
                                onClick={() => sendDoubt()}
                                disabled={loading || !input.trim()}
                                className="btn-edusync-gradient p-2 rounded-xl text-white disabled:opacity-40 cursor-pointer"
                            >
                                <Send size={15} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default DoubtsChat;
