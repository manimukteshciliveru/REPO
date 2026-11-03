import { useState, useRef, useEffect } from 'react';
import { Send, MessageCircle, X, Loader2, Mic, MicOff } from 'lucide-react';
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
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isListening, setIsListening] = useState(false);

    const inputRef = useRef(null);
    const messagesEndRef = useRef(null);
    const recognitionRef = useRef(null);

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
        'Why does this work?',
        'What is the edge case here?',
        'How does this differ from arrays?',
    ];

    return (
        <>
            {/* Floating Trigger Button */}
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 z-40 flex items-center gap-2 px-4 py-3 rounded-full bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm shadow-lg shadow-orange-500/30 transition-all hover:scale-105 active:scale-95"
                title="Ask a live doubt"
            >
                <MessageCircle size={18} />
                <span>Live Doubt</span>
            </button>

            {/* Drawer */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, x: 400 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 400 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        className="fixed right-0 top-0 h-full w-full max-w-sm z-50 flex flex-col bg-[#0f172a] border-l border-slate-700 shadow-2xl"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
                            <div>
                                <h3 className="text-white font-bold text-sm flex items-center gap-2">
                                    <span>🎙️</span> Live Doubt Channel
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[200px]">
                                    Stage: {stageTitle || `Step ${currentStageIndex + 1}`}
                                </p>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Messages */}
                        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                            {messages.length === 0 && (
                                <div className="text-center py-8">
                                    <div className="text-4xl mb-3">💬</div>
                                    <p className="text-slate-400 text-sm font-medium">Ask anything!</p>
                                    <p className="text-slate-600 text-xs mt-1">Your AI faculty answers instantly.</p>

                                    <div className="mt-5 space-y-2">
                                        {QUICK_DOUBTS.map((q, i) => (
                                            <button
                                                key={i}
                                                onClick={() => { setInput(q); setTimeout(() => sendDoubt(q), 50); }}
                                                className="w-full text-left px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition-colors border border-slate-700 hover:border-orange-500/40"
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
                                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                                            msg.role === 'user'
                                                ? 'bg-orange-500 text-white rounded-tr-sm'
                                                : 'bg-slate-800 text-slate-200 rounded-tl-sm border border-slate-700'
                                        }`}
                                    >
                                        {msg.role === 'ai' && (
                                            <div className="flex items-center gap-1.5 mb-1.5">
                                                <span className="text-orange-400 text-xs">🤖</span>
                                                <span className="text-orange-400 font-semibold text-xs">EduSync Faculty</span>
                                            </div>
                                        )}
                                        <p className="whitespace-pre-wrap">{msg.text}</p>
                                    </div>
                                </motion.div>
                            ))}

                            {loading && (
                                <div className="flex justify-start">
                                    <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
                                        <Loader2 size={14} className="animate-spin text-orange-400" />
                                        <span className="text-xs text-slate-400">Faculty thinking…</span>
                                    </div>
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input */}
                        <div className="px-4 py-4 border-t border-slate-800 bg-slate-900/60">
                            <div className="flex items-end gap-2">
                                <textarea
                                    ref={inputRef}
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="Type your doubt… (Enter to send)"
                                    rows={2}
                                    className="flex-1 resize-none bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-orange-500 transition-colors"
                                />
                                <div className="flex flex-col gap-2">
                                    <button
                                        onClick={isListening ? stopVoice : startVoice}
                                        className={`p-2.5 rounded-xl transition-all ${
                                            isListening
                                                ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                                                : 'bg-slate-700 text-slate-400 hover:text-white border border-slate-600'
                                        }`}
                                        title="Voice input"
                                    >
                                        {isListening ? <MicOff size={14} /> : <Mic size={14} />}
                                    </button>
                                    <button
                                        onClick={() => sendDoubt()}
                                        disabled={!input.trim() || loading}
                                        className="p-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                        title="Send doubt"
                                    >
                                        <Send size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}

export default DoubtsChat;

