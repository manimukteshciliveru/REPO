import { useState, useContext, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BookOpen, Mic, MicOff, Send, Loader2, Sparkles,
    ChevronRight, Cpu, BarChart3, Code2, Layers, Target,
    Brain, Zap, GraduationCap, History, User
} from 'lucide-react';
import api from '../../utils/api';
import AuthContext from '../../context/AuthContext';
import { ecosyncToast } from '../../utils/ecosyncToast';

// ── Smart Prompt Pills ──────────────────────────────────────────────────
const SMART_PROMPTS = [
    { label: 'Linked Lists 🔗', query: 'Teach me linked lists from scratch', mode: 'teach' },
    { label: 'Binary Search 🔍', query: 'Teach me binary search with dry run', mode: 'teach' },
    { label: 'Virtual Functions 🔌', query: 'Why do we need virtual functions in OOP?', mode: 'teach' },
    { label: 'Dynamic Programming 🧮', query: 'Teach me dynamic programming from scratch', mode: 'teach' },
    { label: 'Pointers 📍', query: "I don't understand pointers", mode: 'teach' },
    { label: 'Recursion 🔄', query: 'Teach me recursion with real examples', mode: 'teach' },
    { label: 'Binary Trees 🌳', query: 'Teach me binary trees and BST', mode: 'teach' },
    { label: 'Graph Algorithms 🗺️', query: 'Explain BFS and DFS on graphs', mode: 'teach' },
];

const FEATURE_CARDS = [
    {
        icon: <Brain size={20} className="text-violet-400" />,
        title: 'W3Schools Blueprints',
        desc: 'Crystal-clear syntax docs with parameter tables and line-by-line breakdowns',
        color: 'from-violet-900/30 to-indigo-900/20 border-violet-800/30'
    },
    {
        icon: <BarChart3 size={20} className="text-blue-400" />,
        title: 'GeeksforGeeks Traces',
        desc: 'Formal state dry-run trace tables, Big-O matrices, and invariant proofs',
        color: 'from-blue-900/30 to-cyan-900/20 border-blue-800/30'
    },
    {
        icon: <Layers size={20} className="text-amber-400" />,
        title: 'Feynman Analogies',
        desc: 'Physical real-world analogies backed by 1-to-1 Concept Mapping Tables',
        color: 'from-amber-900/30 to-orange-900/20 border-amber-800/30'
    },
    {
        icon: <Code2 size={20} className="text-emerald-400" />,
        title: 'Polyglot Code',
        desc: 'Production-grade implementations in C++, Java, Python, JavaScript, MATLAB',
        color: 'from-emerald-900/30 to-teal-900/20 border-emerald-800/30'
    },
    {
        icon: <Target size={20} className="text-red-400" />,
        title: 'Misconception AI',
        desc: 'Forensic diagnosis of exact cognitive traps with adaptive re-teaching',
        color: 'from-red-900/30 to-pink-900/20 border-red-800/30'
    },
    {
        icon: <Mic size={20} className="text-orange-400" />,
        title: 'Zero-Latency TTS',
        desc: 'Browser-native Web Speech narration with mic input for voice queries',
        color: 'from-orange-900/30 to-amber-900/20 border-orange-800/30'
    },
];

function EcoSyncHub() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    const [query, setQuery] = useState('');
    const [teachMode, setTeachMode] = useState(true);
    const [practiceMode, setPracticeMode] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isListening, setIsListening] = useState(false);
    const [recentSessions, setRecentSessions] = useState([]);
    const [showRecent, setShowRecent] = useState(false);

    const inputRef = useRef(null);
    const recognitionRef = useRef(null);

    // Fetch recent sessions
    useEffect(() => {
        async function fetchRecent() {
            try {
                const res = await api.get('/edusync/recent-sessions?limit=5');
                if (res.data?.sessions?.length > 0) setRecentSessions(res.data.sessions);
            } catch (_) {}
        }
        fetchRecent();
    }, []);

    const handleModeToggle = (mode) => {
        if (mode === 'teach') {
            setTeachMode(true);
            setPracticeMode(false);
        } else {
            setPracticeMode(true);
            setTeachMode(false);
        }
    };

    const handleSubmit = async (customQuery) => {
        const q = (customQuery || query).trim();
        if (!q) return;

        setLoading(true);
        setError(null);

        try {
            const res = await api.post('/edusync/learn', {
                query: q,
                teachMode,
                practiceMode
            });

            if (!res.data?.success) throw new Error(res.data?.error || 'Server error');

            const { sessionId, prerequisites } = res.data;

            // Show prerequisite warnings before navigating
            if (prerequisites?.warnings?.length > 0) {
                prerequisites.warnings.forEach(w => ecosyncToast.prerequisiteWarning(w));
                await new Promise(r => setTimeout(r, 1500));
            }

            navigate(`/edusync/session/${sessionId}`, {
                state: { session: res.data.session, curriculum: res.data.curriculum }
            });
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Failed to start session');
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
        }
    };

    const startVoice = useCallback(() => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            alert('Voice input not supported in this browser. Please use Chrome.');
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.abort(); } catch (_) {}
        }

        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.onstart = () => setIsListening(true);
        rec.onend = () => setIsListening(false);
        rec.onerror = () => setIsListening(false);
        rec.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            setQuery(transcript);
            setTimeout(() => handleSubmit(transcript), 400);
        };

        recognitionRef.current = rec;
        rec.start();
    }, []);

    const stopVoice = () => {
        recognitionRef.current?.stop();
        setIsListening(false);
    };

    const handlePillClick = (prompt) => {
        setQuery(prompt.query);
        setTimeout(() => handleSubmit(prompt.query), 50);
    };

    return (
        <div className="min-h-screen bg-[#050b14] text-white">
            {/* Ambient glow */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-orange-500/8 rounded-full blur-[120px]" />
                <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-blue-600/5 rounded-full blur-[100px]" />
            </div>

            <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">

                {/* ── Header ── */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center mb-12"
                >
                    <div className="flex items-center justify-center gap-3 mb-4">
                        <div className="p-3 rounded-2xl bg-gradient-to-br from-orange-500/20 to-amber-500/10 border border-orange-500/20">
                            <GraduationCap size={28} className="text-orange-400" />
                        </div>
                        <div className="text-left">
                            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                Edu<span className="text-orange-400">Sync</span>
                            </h1>
                            <p className="text-xs text-slate-500 font-medium">Powered by EcoSync AI Faculty</p>
                        </div>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-200 mb-2">
                        What would you like to learn today?
                    </h2>
                    <p className="text-slate-500 text-sm max-w-xl mx-auto">
                        An elite multimodal AI learning companion — W3Schools blueprints, GeeksforGeeks traces, Feynman analogies, and live misconception forensics.
                    </p>
                </motion.div>

                {/* ── Mode Toggles ── */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="flex items-center justify-center gap-3 mb-6"
                >
                    <button
                        onClick={() => handleModeToggle('teach')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all border ${
                            teachMode
                                ? 'bg-orange-500 border-orange-500 text-white shadow-lg shadow-orange-500/25'
                                : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                        }`}
                    >
                        <Zap size={15} />
                        🎙️ Teach Me
                    </button>
                    <button
                        onClick={() => handleModeToggle('practice')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all border ${
                            practiceMode
                                ? 'bg-indigo-500 border-indigo-500 text-white shadow-lg shadow-indigo-500/25'
                                : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                        }`}
                    >
                        <Target size={15} />
                        📝 Practice
                    </button>
                </motion.div>

                {/* ── Main Input ── */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 }}
                    className="relative mb-6"
                >
                    <div className={`relative rounded-2xl border transition-all duration-200 ${
                        error ? 'border-red-500/50' : 'border-slate-700 focus-within:border-orange-500/60 focus-within:shadow-lg focus-within:shadow-orange-500/10'
                    } bg-slate-900/60 backdrop-blur-sm`}>
                        <div className="flex items-start gap-3 p-4">
                            <div className="p-2 rounded-xl bg-orange-500/10 mt-0.5 shrink-0">
                                <BookOpen size={16} className="text-orange-400" />
                            </div>
                            <textarea
                                ref={inputRef}
                                value={query}
                                onChange={e => { setQuery(e.target.value); setError(null); }}
                                onKeyDown={handleKeyDown}
                                placeholder={
                                    teachMode
                                        ? 'e.g. "Teach me linked lists from scratch"  or  "Why do we need virtual functions?"'
                                        : 'e.g. "Give me 5 practice questions on binary search"'
                                }
                                rows={3}
                                className="flex-1 bg-transparent text-slate-200 placeholder-slate-600 text-sm resize-none focus:outline-none leading-relaxed"
                            />
                        </div>

                        <div className="flex items-center justify-between px-4 pb-4 gap-3">
                            <div className="flex items-center gap-2">
                                {/* Mic Button */}
                                <button
                                    onClick={isListening ? stopVoice : startVoice}
                                    disabled={loading}
                                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
                                        isListening
                                            ? 'bg-red-500/20 border-red-500/40 text-red-400 animate-pulse'
                                            : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                                    }`}
                                >
                                    {isListening ? <MicOff size={13} /> : <Mic size={13} />}
                                    {isListening ? 'Stop' : 'Voice'}
                                </button>

                                {/* Recent Sessions */}
                                {recentSessions.length > 0 && (
                                    <button
                                        onClick={() => setShowRecent(v => !v)}
                                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs bg-slate-800 border border-slate-700 text-slate-400 hover:text-white transition-colors"
                                    >
                                        <History size={13} />
                                        Recent
                                    </button>
                                )}
                            </div>

                            <button
                                onClick={() => handleSubmit()}
                                disabled={loading || !query.trim()}
                                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm transition-all shadow-lg shadow-orange-500/25 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                            >
                                {loading ? (
                                    <><Loader2 size={15} className="animate-spin" /> Starting…</>
                                ) : (
                                    <><Send size={15} /> {teachMode ? 'Teach Me' : 'Practice'}</>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Error */}
                    {error && (
                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="text-red-400 text-xs mt-2 ml-1"
                        >
                            ⚠️ {error}
                        </motion.p>
                    )}

                    {/* Recent Sessions Dropdown */}
                    <AnimatePresence>
                        {showRecent && (
                            <motion.div
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 8 }}
                                className="absolute left-0 right-0 top-full mt-2 z-20 rounded-2xl border border-slate-700 bg-[#0f172a] shadow-2xl overflow-hidden"
                            >
                                <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-400">Recent Sessions</span>
                                    <button onClick={() => setShowRecent(false)} className="text-slate-500 hover:text-white text-xs">✕</button>
                                </div>
                                {recentSessions.map((s, i) => (
                                    <button
                                        key={i}
                                        onClick={() => {
                                            navigate(`/edusync/session/${s.id}`);
                                            setShowRecent(false);
                                        }}
                                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-800/60 transition-colors text-left border-b border-slate-800/50 last:border-0"
                                    >
                                        <div className="p-1.5 rounded-lg bg-orange-500/10 shrink-0">
                                            <BookOpen size={13} className="text-orange-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-slate-200 font-medium truncate">{s.topic || s.query}</p>
                                            <p className="text-xs text-slate-600 truncate">{new Date(s.createdAt).toLocaleDateString()}</p>
                                        </div>
                                        <ChevronRight size={13} className="text-slate-500 shrink-0" />
                                    </button>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </motion.div>

                {/* ── Smart Prompt Pills ── */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="mb-12"
                >
                    <p className="text-xs text-slate-600 mb-3 text-center font-medium uppercase tracking-wider">Quick Start</p>
                    <div className="flex flex-wrap gap-2 justify-center">
                        {SMART_PROMPTS.map((prompt, i) => (
                            <motion.button
                                key={i}
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.2 + i * 0.04 }}
                                onClick={() => handlePillClick(prompt)}
                                disabled={loading}
                                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium bg-slate-800/70 border border-slate-700 text-slate-300 hover:border-orange-500/60 hover:bg-orange-500/8 hover:text-orange-300 transition-all disabled:opacity-50 active:scale-95"
                            >
                                {prompt.label}
                            </motion.button>
                        ))}
                    </div>
                </motion.div>

                {/* ── Feature Cards ── */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                >
                    <p className="text-xs text-slate-600 mb-4 text-center font-medium uppercase tracking-wider">What Makes EduSync Different</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {FEATURE_CARDS.map((card, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.35 + i * 0.06 }}
                                className={`rounded-2xl p-4 bg-gradient-to-br border ${card.color}`}
                            >
                                <div className="mb-2">{card.icon}</div>
                                <h3 className="text-white font-bold text-xs mb-1">{card.title}</h3>
                                <p className="text-slate-500 text-xs leading-relaxed">{card.desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </motion.div>

                {/* User Greeting */}
                {user && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                        className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-600"
                    >
                        <User size={12} />
                        <span>Learning as <span className="text-slate-400 font-medium">{user.name || user.email || 'Learner'}</span></span>
                    </motion.div>
                )}
            </div>
        </div>
    );
}

export default EcoSyncHub;

