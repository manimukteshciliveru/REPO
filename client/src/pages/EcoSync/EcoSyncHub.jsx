import { useState, useContext, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BookOpen, Mic, MicOff, Send, Loader2, Sparkles,
    ChevronRight, Cpu, BarChart3, Code2, Layers, Target,
    Brain, Zap, GraduationCap, History, ArrowRight, CheckCircle2,
    Compass
} from 'lucide-react';
import api from '../../utils/api';
import AuthContext from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';
import { ecosyncToast } from '../../utils/ecosyncToast';

// ── Smart Prompt Pills ─────────────────────────────────────────────────────────
const SMART_PROMPTS = [
    { label: 'Linked Lists 🔗', query: 'Teach me linked lists from scratch', mode: 'teach' },
    { label: 'Binary Search 🔍', query: 'Teach me binary search with dry run', mode: 'teach' },
    { label: 'Virtual Functions ⚙️', query: 'Why do we need virtual functions in OOP?', mode: 'teach' },
    { label: 'Dynamic Programming 🧩', query: 'Teach me dynamic programming from scratch', mode: 'teach' },
    { label: 'Pointers 🎯', query: "I don't understand pointers", mode: 'teach' },
    { label: 'Recursion 🔄', query: 'Teach me recursion with real examples', mode: 'teach' },
    { label: 'Binary Trees 🌲', query: 'Teach me binary trees and BST', mode: 'teach' },
    { label: 'Graph Algorithms 🕸️', query: 'Explain BFS and DFS on graphs', mode: 'teach' },
];

const FEATURE_CARDS = [
    {
        icon: <Brain size={22} className="text-[#ea580c]" />,
        title: 'W3Schools Blueprints',
        desc: 'Crystal-clear syntax parameter tables, assertions, and line-by-line breakdowns',
        badge: 'Syntax'
    },
    {
        icon: <BarChart3 size={22} className="text-blue-600" />,
        title: 'GeeksforGeeks Traces',
        desc: 'Formal state dry-run trace tables, Big-O complexity matrices, and invariant proofs',
        badge: 'Algorithms'
    },
    {
        icon: <Layers size={22} className="text-amber-600" />,
        title: 'Feynman Analogies',
        desc: 'Physical real-world analogies backed by 1-to-1 concept mapping tables',
        badge: 'Mental Models'
    },
    {
        icon: <Code2 size={22} className="text-emerald-600" />,
        title: 'Polyglot Code',
        desc: 'Production-ready code in C++, Java, Python, JavaScript, and MATLAB',
        badge: '5 Languages'
    },
    {
        icon: <Target size={22} className="text-rose-600" />,
        title: 'Misconception AI',
        desc: 'Forensic diagnosis of exact cognitive misunderstandings with adaptive re-teaching',
        badge: 'Diagnostics'
    },
    {
        icon: <Mic size={22} className="text-purple-600" />,
        title: 'Zero-Latency Voice',
        desc: 'Browser-native Web Speech narration with instant voice query recognition',
        badge: 'Live Audio'
    },
];

export default function EcoSyncHub() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    const [query, setQuery] = useState('');
    const [teachMode, setTeachMode] = useState(true);
    const [practiceMode, setPracticeMode] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isListening, setIsListening] = useState(false);
    const [recentSessions, setRecentSessions] = useState([]);
    const [connectedQuizzes, setConnectedQuizzes] = useState([]);

    const inputRef = useRef(null);
    const recognitionRef = useRef(null);

    // Fetch recent sessions
    useEffect(() => {
        async function fetchRecent() {
            try {
                const res = await api.get('/edusync/recent-sessions?limit=6');
                if (res.data?.sessions?.length > 0) setRecentSessions(res.data.sessions);
            } catch (_) {}
        }
        fetchRecent();
    }, []);

    // Fetch connected quizzes matching student topics
    useEffect(() => {
        async function fetchQuizzes() {
            try {
                const res = await api.get('/edusync/connected-quizzes' + (query.trim() ? '?topic=' + encodeURIComponent(query.trim()) : ''));
                if (res.data?.quizzes) setConnectedQuizzes(res.data.quizzes);
            } catch (_) {}
        }
        fetchQuizzes();
    }, [query]);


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
                await new Promise(r => setTimeout(r, 1200));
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

    const role = user?.role === 'teacher' ? 'teacher' : 'student';

    return (
        <DashboardLayout role={role}>
            <div className="w-full relative space-y-8 pb-12">

                {/* ── Hero Banner ── */}
                <div className="text-center max-w-3xl mx-auto space-y-4 pt-2">
                    <div className="inline-flex items-center gap-2 bg-orange-100 text-orange-800 border border-orange-200 px-4 py-1.5 rounded-full shadow-2xs">
                        <Sparkles size={14} className="text-[#ea580c]" />
                        <span className="text-[10px] font-black uppercase tracking-widest">
                            Universal AI Virtual Classroom
                        </span>
                    </div>

                    <h1 className="type-page-title font-black text-[#0f172a] italic tracking-tight">
                        What would you like to <span className="text-[#ea580c]">learn today?</span>
                    </h1>

                    <p className="text-xs sm:text-sm text-slate-600 font-semibold max-w-xl mx-auto leading-relaxed">
                        An elite multimodal AI learning companion — W3Schools parameter blueprints, GeeksforGeeks traces, Feynman analogies, and interactive whiteboard narration.
                    </p>

                    {/* Mode Toggles */}
                    <div className="flex items-center justify-center gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => handleModeToggle('teach')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all border cursor-pointer ${
                                teachMode
                                    ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-md shadow-orange-500/20'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                            }`}
                        >
                            <Zap size={14} />
                            <span>🎙️ Teach Me (Full Classroom)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleModeToggle('practice')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all border cursor-pointer ${
                                practiceMode
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                        >
                            <Target size={14} />
                            <span>📝 Check Understanding</span>
                        </button>
                    </div>
                </div>

                {/* ── Main Ingestion Card ── */}
                <div className="max-w-3xl mx-auto">
                    <div className={`bg-white border-2 rounded-3xl p-4 sm:p-5 shadow-md transition-all ${
                        error ? 'border-red-300' : 'border-slate-200 focus-within:border-orange-500 focus-within:shadow-lg focus-within:shadow-orange-500/10'
                    }`}>
                        <div className="flex items-start gap-3">
                            <div className="p-3 rounded-2xl bg-orange-100 text-[#ea580c] mt-0.5 shrink-0">
                                <BookOpen size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <textarea
                                    ref={inputRef}
                                    value={query}
                                    onChange={e => setQuery(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder={
                                        teachMode
                                            ? 'Enter any topic, concept, or question... (e.g. "Teach me linked lists from scratch")'
                                            : 'What would you like to practice? (e.g. "5 practice questions on recursion")'
                                    }
                                    rows={3}
                                    className="w-full resize-none bg-transparent text-[#0f172a] placeholder-slate-400 font-semibold text-sm sm:text-base focus:outline-none leading-relaxed"
                                />
                            </div>
                        </div>

                        {/* Bottom Bar: Voice Mic + Submit Button */}
                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
                            <button
                                type="button"
                                onClick={isListening ? stopVoice : startVoice}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                    isListening
                                        ? 'bg-red-500 text-white animate-pulse'
                                        : 'bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border border-slate-200'
                                }`}
                            >
                                {isListening ? (
                                    <><MicOff size={14} /> Listening...</>
                                ) : (
                                    <><Mic size={14} className="text-[#ea580c]" /> Voice Query</>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => handleSubmit()}
                                disabled={loading || !query.trim()}
                                className="bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider px-6 py-3 rounded-2xl shadow-md hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-2 cursor-pointer border-none disabled:opacity-40 disabled:cursor-not-allowed"
                                style={{ color: '#ffffff' }}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin text-white" />
                                        <span>Building 10-Stage Classroom...</span>
                                    </>
                                ) : (
                                    <>
                                        <span>Launch Classroom</span>
                                        <ArrowRight size={16} className="text-white" />
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="mt-3 p-3.5 rounded-2xl bg-red-50 border-2 border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
                            <span>⚠️</span>
                            <span>{error}</span>
                        </div>
                    )}
                </div>

                {/* ── Smart Prompt Pills ── */}
                <div className="max-w-4xl mx-auto space-y-3">
                    <div className="flex items-center gap-2 px-1">
                        <Sparkles size={14} className="text-[#ea580c]" />
                        <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                            Recommended Curated Blueprints
                        </h2>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                        {SMART_PROMPTS.map((prompt, i) => (
                            <button
                                key={i}
                                onClick={() => handlePillClick(prompt)}
                                className="px-4 py-2.5 rounded-2xl bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-900 border-2 border-slate-200 hover:border-orange-300 font-black text-xs transition-all shadow-2xs hover:shadow-sm cursor-pointer flex items-center gap-2"
                            >
                                <span>{prompt.label}</span>
                                <ChevronRight size={12} className="text-slate-400" />
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── Feature Cards Grid ── */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                        <Cpu size={14} className="text-[#ea580c]" />
                        <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                            Pedagogical Engineering Architecture
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {FEATURE_CARDS.map((card, i) => (
                            <div
                                key={i}
                                className="bg-white border-2 border-slate-200 rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-orange-200 transition-all flex flex-col justify-between space-y-4 group"
                            >
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center group-hover:scale-110 transition-transform">
                                            {card.icon}
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full border border-slate-200">
                                            {card.badge}
                                        </span>
                                    </div>
                                    <h3 className="text-base font-black text-[#0f172a] tracking-tight">
                                        {card.title}
                                    </h3>
                                    <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                                        {card.desc}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                
                {/* ── Connected Class Quizzes & Assignments ── */}
                {connectedQuizzes.length > 0 && (
                    <div className="space-y-4 pt-2">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                                <BookOpen size={16} className="text-[#ea580c]" />
                                <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                    Class Quizzes & Assignments for Your Topics
                                </h2>
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200 px-2.5 py-0.5 rounded-full">
                                Tested by Faculty
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {connectedQuizzes.map((q, i) => (
                                <div
                                    key={q.id || i}
                                    className="bg-white border-2 border-slate-200 hover:border-orange-300 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs font-black bg-slate-900 text-white px-2.5 py-0.5 rounded-lg border border-slate-800 shadow-2xs">
                                                PIN: {q.joinCode}
                                            </span>
                                            <span className="text-[10px] font-black uppercase tracking-wider bg-orange-50 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-full">
                                                {q.difficulty || 'Medium'}
                                            </span>
                                        </div>
                                        <h3 className="text-sm font-black text-[#0f172a] line-clamp-2 group-hover:text-orange-600 transition-colors">
                                            {q.title}
                                        </h3>
                                        {q.description && (
                                            <p className="text-xs text-slate-500 font-semibold line-clamp-2">
                                                {q.description}
                                            </p>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                        <span className="text-[11px] text-slate-500 font-bold">
                                            {q.questionCount || 5} Questions
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => navigate('/live-room-student/' + q.joinCode)}
                                            className="px-4 py-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5 cursor-pointer border-none"
                                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                        >
                                            <span>Attempt</span>
                                            <ArrowRight size={12} className="text-white" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Recent Sessions (if available) ── */}
                {recentSessions.length > 0 && (
                    <div className="space-y-4 pt-2">
                        <div className="flex items-center gap-2 px-1">
                            <History size={14} className="text-[#ea580c]" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                Jump Back Into Recent Sessions
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {recentSessions.map((s, i) => (
                                <div
                                    key={i}
                                    onClick={() => navigate(`/edusync/session/${s.sessionId || s.id}`)}
                                    className="bg-white border-2 border-slate-200 hover:border-orange-300 rounded-3xl p-5 shadow-2xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
                                >
                                    <div className="space-y-1 min-w-0 pr-3">
                                        <p className="text-xs font-black text-[#0f172a] truncate group-hover:text-orange-600 transition-colors">
                                            {s.topic || 'Computer Science'}
                                        </p>
                                        <p className="text-[11px] text-slate-500 font-bold">
                                            Stage {(s.currentStageIndex || 0) + 1} • {s.date || 'Recent'}
                                        </p>
                                    </div>
                                    <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 group-hover:translate-x-1 transition-transform">
                                        <ArrowRight size={14} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </DashboardLayout>
    );
}
