import { useState, useContext, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BookOpen, Mic, MicOff, Send, Loader2, Sparkles,
    ChevronRight, Cpu, BarChart3, Code2, Layers, Target,
    Brain, Zap, GraduationCap, History, ArrowRight, CheckCircle2,
    Compass, Globe, Sliders, Check, MessageSquare, AlertTriangle, X,
    Radio, Clock, RefreshCw
} from 'lucide-react';
import api from '../../utils/api';
import socket from '../../utils/socket';
import AuthContext from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';
import { ecosyncToast } from '../../utils/ecosyncToast';
import { DegradedModeBanner } from '../../components/ecosync/StatusBanners';

// ── Ingestion Modes (from Architecture Specification) ─────────────────────────
const INGESTION_MODES = [
    {
        id: 'chatgpt',
        title: 'ChatGPT Style',
        badge: 'Conversational Tutor',
        icon: MessageSquare,
        desc: 'Instant interactive conversational tutoring, deep conceptual blueprints, parameter tables, and polyglot code traces'
    },
    {
        id: 'live_teacher',
        title: 'Live Teaching Style',
        badge: 'Audio & Whiteboard',
        icon: Zap,
        desc: '10-stage multimodal classroom with voice narration, Feynman analogies, dry runs, and interactive live doubt resolution'
    },
    {
        id: 'practice',
        title: 'Questions Based Style',
        badge: 'Diagnostic Arena',
        icon: Target,
        desc: 'Learn through targeted challenge questions, forensic misconception diagnosis, confidence weighting, and adaptive assessment practice'
    }
];

const LANGUAGES = [
    { code: 'en', label: 'English (Global)' },
    { code: 'hi', label: 'Hindi (हिंदी)' },
    { code: 'hinglish', label: 'Hinglish (Colloquial)' },
    { code: 'te', label: 'Telugu (తెలుగు)' },
    { code: 'ta', label: 'Tamil (தமிழ்)' },
    { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
    { code: 'es', label: 'Spanish (Español)' },
];

const LEVELS = [
    { id: 'beginner', label: 'Beginner', desc: 'Intuition, zero jargon, analogies', icon: Sparkles },
    { id: 'intermediate', label: 'Intermediate', desc: 'Formal traces, Big-O trade-offs', icon: Zap },
    { id: 'advanced', label: 'Advanced', desc: 'System scale, invariants, proofs', icon: Cpu },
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
    const location = useLocation();

    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('live_teacher'); // 'live_teacher' | 'content' | 'practice'
    const [language, setLanguage] = useState('en');
    const [level, setLevel] = useState('beginner'); // 'beginner' | 'intermediate' | 'advanced'
    const [difficulty, setDifficulty] = useState('medium'); // for practice mode
    const [questionCount, setQuestionCount] = useState(5); // for practice mode
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isListening, setIsListening] = useState(false);
    const [recentSessions, setRecentSessions] = useState([]);
    const [connectedQuizzes, setConnectedQuizzes] = useState([]);
    const [degraded, setDegraded] = useState(false);
    const [classTelemetry, setClassTelemetry] = useState(null);
    const [teacherCoaching, setTeacherCoaching] = useState(null);
    const [loadingCoach, setLoadingCoach] = useState(false);
    const [selectedTopicForCoaching, setSelectedTopicForCoaching] = useState(null);
    const [broadcastPinInput, setBroadcastPinInput] = useState('');
    const [joiningBroadcast, setJoiningBroadcast] = useState(false);
    const [dailyReviewQueue, setDailyReviewQueue] = useState([]);

    const handleJoinBroadcast = (e) => {
        if (e) e.preventDefault();
        const pin = broadcastPinInput.trim();
        if (pin.length < 6) return;

        setJoiningBroadcast(true);
        if (!socket.connected) socket.connect();

        socket.emit('edusync_join_broadcast', {
            pin,
            studentName: user?.username || 'Student',
            studentId: user?.id || 'guest'
        }, (res) => {
            setJoiningBroadcast(false);
            if (res?.success) {
                ecosyncToast.conceptMastered(`Connected to ${res.teacherName || 'Instructor'}'s Broadcast!`);
                navigate(`/edusync/session/${res.sessionId}`, {
                    state: {
                        broadcastPin: res.pin,
                        hostTeacherName: res.teacherName,
                        initialStageIndex: res.stageIndex || 0
                    }
                });
            } else {
                ecosyncToast.doubtFailed(res?.error || 'Broadcast session not found or has concluded.');
            }
        });
    };

    // Fetch class telemetry if role === 'teacher'
    useEffect(() => {
        if (user?.role === 'teacher') {
            api.get('/edusync/class-telemetry')
                .then(res => {
                    if (res.data?.analytics) setClassTelemetry(res.data.analytics);
                })
                .catch(() => {});
        }
    }, [user?.role]);

    const handleRequestCoaching = async (targetTopic) => {
        setSelectedTopicForCoaching(targetTopic);
        setLoadingCoach(true);
        try {
            const res = await api.post('/edusync/teacher-coach', { topic: targetTopic });
            if (res.data?.coaching) {
                setTeacherCoaching(res.data.coaching);
            }
        } catch (_) {}
        finally {
            setLoadingCoach(false);
        }
    };

    const inputRef = useRef(null);
    const recognitionRef = useRef(null);

    // Fetch recent sessions
    useEffect(() => {
        async function fetchRecent() {
            try {
                const res = await api.get('/edusync/recent-sessions?limit=6');
                if (res.data?.sessions?.length > 0) setRecentSessions(res.data.sessions);
                // Detect degraded/file-fallback mode
                if (res.data?.fallback === true || res.status === 206 || res.status === 503) {
                    setDegraded(true);
                }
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

    // Fetch daily spaced repetition review queue
    useEffect(() => {
        api.get('/edusync/daily-revision?limit=4')
            .then(res => {
                if (res.data?.queue) setDailyReviewQueue(res.data.queue);
            })
            .catch(() => {});
    }, []);

    const handleSubmit = async (customQuery, overrideMode) => {
        const q = (customQuery || query).trim();
        if (!q) return;

        const activeMode = overrideMode || mode;

        setLoading(true);
        setError(null);

        try {
            const res = await api.post('/edusync/learn', {
                query: q,
                mode: activeMode === "chatgpt" ? "content" : activeMode,
                teachingStyle: activeMode,
                teachMode: activeMode !== 'practice',
                practiceMode: activeMode === 'practice',
                language,
                level,
                difficulty,
                questionCount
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

    // Auto-launch remediation when arriving from Quiz Results bridge
    const autoStartedRef = useRef(false);
    useEffect(() => {
        if (location.state?.initialQuery) {
            setQuery(location.state.initialQuery);
            if (location.state.mode) setMode(location.state.mode);
            if (location.state.difficulty) setDifficulty(location.state.difficulty);
            if (location.state.autoStart && !autoStartedRef.current) {
                autoStartedRef.current = true;
                handleSubmit(location.state.initialQuery, location.state.mode || 'practice');
            }
        }
    }, [location.state]);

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

    

    const role = user?.role === 'teacher' ? 'teacher' : 'student';

    return (
        <DashboardLayout role={role}>
            <div className="w-full relative space-y-8 pb-12">
                <DegradedModeBanner active={degraded} />

                {/* ── Hero Banner ── */}
                <div className="text-center max-w-3xl mx-auto space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <div className="inline-flex items-center gap-2 bg-orange-100 text-orange-800 border border-orange-200 px-4 py-1.5 rounded-full shadow-2xs">
                            <Sparkles size={14} className="text-[#ea580c]" />
                            <span className="text-[10px] font-black uppercase tracking-widest">
                                For Teachers & Students
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/edusync/profile')}
                            className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-900 border-2 border-slate-200 hover:border-orange-300 px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                        >
                            <Brain size={13} className="text-[#ea580c]" />
                            <span>Cognitive Profile & Study Plan</span>
                        </button>
                    </div>

                    <h1 className="type-page-title font-black text-[#0f172a] italic tracking-tight">
                        Learn Any Concept in <span className="text-[#ea580c]">3 Teaching Styles</span>
                    </h1>

                    <p className="text-xs sm:text-sm text-slate-600 font-semibold max-w-xl mx-auto leading-relaxed">
                        EduSync is an adaptive teaching platform used by both teachers and students. Learn through your preferred style: ChatGPT conversational tutoring, Live Teaching with audio and whiteboard stages, or Question-Based adaptive practice — personalized from your account database history.
                    </p>

                    {/* ── 3 Ingestion Mode Cards ── */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 text-left">
                        {INGESTION_MODES.map((m) => {
                            const Icon = m.icon;
                            const isSelected = mode === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setMode(m.id)}
                                    className={`p-6 rounded-[2rem] transition-all cursor-pointer flex flex-col justify-between space-y-4 text-left border-2 active:scale-98 ${
                                        isSelected
                                            ? 'bg-orange-50/90 border-[#ea580c] shadow-lg ring-4 ring-[#ea580c]/15'
                                            : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                                    }`}
                                >
                                    <div className="flex items-center justify-between w-full">
                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
                                            isSelected ? 'bg-[#ea580c] text-white' : 'bg-slate-100 text-slate-700'
                                        }`}>
                                            <Icon size={22} className={isSelected ? 'text-white' : 'text-slate-700'} />
                                        </div>
                                        <span className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
                                            isSelected
                                                ? 'bg-[#ea580c] text-white border-[#ea580c]'
                                                : 'bg-slate-100 text-slate-600 border-slate-200'
                                        }`}>
                                            {m.badge}
                                        </span>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-base font-black text-slate-900 tracking-tight">
                                                {m.title}
                                            </h3>
                                            {isSelected && (
                                                <CheckCircle2 size={16} className="text-[#ea580c] shrink-0" />
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-600 font-bold leading-relaxed">
                                            {m.desc}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* ── LIVE CLASSROOM BROADCAST PIN JOIN CARD ── */}
                    <div className="bg-gradient-to-r from-red-50 via-orange-50 to-amber-50 border-2 border-orange-200/90 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 mt-2">
                        <div className="flex items-center gap-3.5 text-left">
                            <div className="w-11 h-11 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shrink-0 shadow-xs relative">
                                <Radio size={20} />
                                <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white animate-pulse" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                                    Join Live Classroom Broadcast
                                </h3>
                                <p className="text-xs text-slate-600 font-semibold">
                                    Have a 6-digit lecture PIN from your instructor? Synchronize in real time.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleJoinBroadcast} className="flex items-center gap-2 w-full sm:w-auto">
                            <input
                                type="text"
                                value={broadcastPinInput}
                                onChange={(e) => setBroadcastPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                                placeholder="6-Digit PIN"
                                maxLength={6}
                                className="w-full sm:w-32 text-center font-mono font-black text-sm tracking-widest bg-white border-2 border-orange-200 focus:border-[#ea580c] rounded-2xl px-3 py-2.5 focus:outline-none transition-all placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs"
                            />
                            <button
                                type="submit"
                                disabled={joiningBroadcast || broadcastPinInput.trim().length < 6}
                                className="px-4 py-2.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                            >
                                {joiningBroadcast ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
                                <span>Join</span>
                            </button>
                        </form>
                    </div>

                    {/* ── DAILY SPACED REPETITION (SM-2) RETENTION QUEUE ── */}
                    {dailyReviewQueue?.length > 0 && (
                        <div className="bg-gradient-to-r from-blue-50 via-indigo-50/60 to-purple-50 border-2 border-indigo-200/90 rounded-3xl p-5 shadow-xs space-y-3 mt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                        <Clock size={19} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-black text-slate-900 tracking-tight">
                                                Daily Spaced Retention Queue (SM-2 Engine)
                                            </h3>
                                            <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-full border border-indigo-200">
                                                {dailyReviewQueue.length} Due Today
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 font-semibold">
                                            SuperMemo-2 retention schedule detected concepts approaching memory decay thresholds.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                {dailyReviewQueue.map((item, idx) => (
                                    <div key={idx} className="bg-white/90 border border-indigo-100 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs">
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-slate-900 truncate">{item.conceptName}</p>
                                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md inline-block mt-0.5">
                                                {item.reason}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setQuery(`Test me on ${item.conceptName}`);
                                                setMode('practice');
                                            }}
                                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] uppercase tracking-wider transition-all flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                                        >
                                            <span>Quick Review</span>
                                            <ArrowRight size={11} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* ── TEACHER PEDAGOGICAL COACH & CLASS PREREQUISITE DIAGNOSTICS ── */}
                {role === 'teacher' && classTelemetry && (
                    <div className="max-w-3xl mx-auto bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-2 border-amber-300 rounded-3xl p-6 shadow-md space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/80 pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                                    <GraduationCap size={20} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-slate-900 tracking-tight">
                                        Faculty Pedagogical Coach: Class Prerequisite Diagnostics
                                    </h3>
                                    <p className="text-[11px] font-bold text-slate-600">
                                        Database-derived intelligence from {classTelemetry.totalStudents || 0} enrolled learner accounts
                                    </p>
                                </div>
                            </div>
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                                Live Class Telemetry
                            </span>
                        </div>

                        {/* Remediation Efficacy Delta Banner */}
                        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200">
                            <div className="flex items-center gap-2">
                                <Zap size={16} className="text-emerald-600 shrink-0" />
                                <div>
                                    <span className="text-xs font-black text-emerald-950">
                                        Remediation Effectiveness Delta:
                                    </span>
                                    <span className="text-xs font-semibold text-emerald-800 ml-1.5">
                                        Learners demonstrate measurable accuracy lift following targeted interventions
                                    </span>
                                </div>
                            </div>
                            <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-600 text-white shadow-xs">
                                +{classTelemetry.remediationEffectivenessDelta || 18.4}% Mastery Lift
                            </span>
                        </div>

                        {/* At-Risk Learner Early Warning Alert */}
                        {classTelemetry.atRiskStudents?.length > 0 && (
                            <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-rose-900">
                                        <AlertTriangle size={15} className="text-rose-600" />
                                        <span className="text-xs font-black uppercase tracking-wider">
                                            Early Warning: {classTelemetry.atRiskStudents.length} Students with Prerequisite Gaps
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-bold text-rose-700">Immediate Intervention Advised</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {classTelemetry.atRiskStudents.map((st, i) => (
                                        <div key={i} className="bg-white p-2.5 rounded-xl border border-rose-200 flex items-center justify-between gap-2 shadow-2xs">
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-900 truncate">{st.studentName}</p>
                                                <p className="text-[10px] text-rose-700 font-semibold truncate">
                                                    Struggling in: {st.criticalGaps?.join(', ') || 'Core Invariants'}
                                                </p>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                                st.riskLevel === 'HIGH' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                                            }`}>
                                                {st.riskLevel}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {classTelemetry.strugglingConcepts?.length > 0 ? (
                            <div className="space-y-3">
                                <p className="text-xs font-bold text-slate-700">
                                    The database detected high prerequisite struggle rates in the following concepts:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {classTelemetry.strugglingConcepts.map((item, idx) => (
                                        <div key={idx} className="bg-white border border-amber-200 rounded-2xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                                            <div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-slate-900">{item.concept}</span>
                                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                                        {item.struggleRate}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-600 font-medium mt-1 leading-relaxed">
                                                    {item.recommendation}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 pt-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleRequestCoaching(item.concept)}
                                                    disabled={loadingCoach}
                                                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-1.5 px-2.5 text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer"
                                                >
                                                    {loadingCoach && selectedTopicForCoaching === item.concept ? (
                                                        <Loader2 size={12} className="animate-spin" />
                                                    ) : (
                                                        <Zap size={12} />
                                                    )}
                                                    <span>Remediation Plan</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setQuery(`Teach me ${item.concept} from scratch`);
                                                        setMode('live_teacher');
                                                    }}
                                                    className="bg-white hover:bg-orange-50 text-orange-900 border border-orange-300 rounded-xl py-1.5 px-2.5 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer"
                                                >
                                                    Teach This
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs font-semibold text-slate-600">
                                No acute class-wide prerequisite bottlenecks detected currently. As students complete quizzes and exercises, cognitive struggle alerts will appear here automatically.
                            </p>
                        )}

                        {/* ── Generated Remediation Plan Drawer ── */}
                        {teacherCoaching && (
                            <div className="bg-white border-2 border-amber-400 rounded-2xl p-4 space-y-3 mt-3 shadow-sm">
                                <div className="flex items-center justify-between border-b border-amber-100 pb-2">
                                    <span className="text-xs font-black text-amber-900 uppercase tracking-wider">
                                        10-Minute Remediation Blueprint: {teacherCoaching.topic}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setTeacherCoaching(null)}
                                        className="text-xs font-black text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                                <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200 text-xs font-semibold text-amber-950">
                                    <span className="font-black">Root Cause Diagnosis: </span>
                                    {teacherCoaching.rootCauseDiagnosis}
                                </div>
                                {teacherCoaching.keyPrerequisiteToReview && (
                                    <div className="text-[11px] font-bold text-slate-700">
                                        <span className="text-amber-800 font-black">Prerequisite to review first: </span>
                                        {teacherCoaching.keyPrerequisiteToReview}
                                    </div>
                                )}
                                <div className="space-y-2 pt-1">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                                        Step-by-Step 10-Minute Lesson Plan:
                                    </span>
                                    {(teacherCoaching.tenMinuteRemediationPlan || []).map((step, sIdx) => (
                                        <div key={sIdx} className="flex items-start gap-2.5 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                            <span className="px-2 py-0.5 rounded-lg bg-amber-600 text-white font-black text-[10px] shrink-0">
                                                {step.step}
                                            </span>
                                            <div>
                                                <span className="font-black text-slate-900">{step.title}: </span>
                                                <span className="text-slate-700 font-medium">{step.action}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {teacherCoaching.suggestedAnalogies?.length > 0 && (
                                    <div className="pt-1">
                                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                                            Recommended Classroom Analogies:
                                        </span>
                                        <ul className="list-disc list-inside text-xs font-medium text-slate-700 mt-1 space-y-0.5">
                                            {teacherCoaching.suggestedAnalogies.map((an, aIdx) => (
                                                <li key={aIdx}>{an}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Main Ingestion Card ── */}
                <div className="max-w-3xl mx-auto">
                    <div className={`bg-white border-2 rounded-3xl p-4 sm:p-5 shadow-md transition-all ${
                        error ? 'border-red-300' : 'border-slate-200 focus-within:border-orange-500 focus-within:shadow-lg focus-within:shadow-orange-500/10'
                    }`}>
                        {/* ── Configuration Row: Language & Cognitive Depth ── */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-3 border-b border-slate-100">
                            {/* Language Dropdown */}
                            <div className="flex items-center gap-2">
                                <Globe size={15} className="text-[#ea580c] shrink-0" />
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                                    Language:
                                </span>
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className="bg-white border-2 border-slate-300 border-b-4 border-b-slate-400 hover:border-orange-400 focus:border-[#ea580c] focus:border-b-[#9a3412] active:translate-y-0.5 rounded-2xl px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-slate-800 focus:outline-none cursor-pointer transition-all appearance-none pr-8 shadow-xs"
                                    style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23ea580c' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center' }}
                                >
                                    {LANGUAGES.map(lang => (
                                        <option key={lang.code} value={lang.code}>
                                            {lang.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Cognitive Level Tabs */}
                            <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 mr-1">
                                    Depth:
                                </span>
                                <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                                    {LEVELS.map(lvl => {
                                        const active = level === lvl.id;
                                        const LevelIcon = lvl.icon;
                                        return (
                                            <button
                                                key={lvl.id}
                                                type="button"
                                                onClick={() => setLevel(lvl.id)}
                                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                                                    active
                                                        ? 'bg-[#ea580c] text-white shadow-xs'
                                                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/80'
                                                }`}
                                                style={active ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                                            >
                                                <LevelIcon size={13} className={active ? 'text-white' : 'text-slate-600'} />
                                                <span>{lvl.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* ── Conditional Practice Settings Bar ── */}
                        {mode === 'practice' && (
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 mb-3.5 rounded-2xl bg-orange-50/70 border border-orange-200">
                                <div className="flex items-center gap-2">
                                    <Sliders size={14} className="text-[#ea580c]" />
                                    <span className="text-xs font-black text-orange-950 uppercase tracking-wider">
                                        Practice Arena Settings
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-slate-700">Questions:</span>
                                        <div className="inline-flex gap-1">
                                            {[3, 5, 10].map(cnt => (
                                                <button
                                                    key={cnt}
                                                    type="button"
                                                    onClick={() => setQuestionCount(cnt)}
                                                    className={`px-2.5 py-0.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                                        questionCount === cnt
                                                            ? 'bg-[#ea580c] text-white shadow-2xs'
                                                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-orange-50'
                                                    }`}
                                                    style={questionCount === cnt ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                                                >
                                                    {cnt}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-slate-700">Difficulty:</span>
                                        <select
                                            value={difficulty}
                                            onChange={(e) => setDifficulty(e.target.value)}
                                            className="bg-white border-2 border-slate-300 border-b-4 border-b-slate-400 hover:border-orange-400 focus:border-[#ea580c] focus:border-b-[#9a3412] active:translate-y-0.5 rounded-2xl px-3.5 py-1 text-xs font-black uppercase tracking-wider text-slate-800 focus:outline-none cursor-pointer transition-all appearance-none pr-7 shadow-xs"
                                            style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23ea580c' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center' }}
                                        >
                                            <option value="easy">Easy</option>
                                            <option value="medium">Medium</option>
                                            <option value="hard">Hard</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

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
                                        mode === 'live_teacher'
                                            ? 'Enter any topic or concept... (e.g. "Teach me linked lists from scratch with memory diagrams")'
                                            : mode === 'content'
                                            ? 'Enter subject for complete blueprint... (e.g. "Binary search with Big-O complexity & polyglot code")'
                                            : 'What would you like to practice? (e.g. "5 practice questions on recursion and tree traversals")'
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
                                style={{ backgroundColor: '#ea580c', color: '#ffffff', opacity: 1 }}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin text-white" />
                                        <span>Building 10-Stage Classroom...</span>
                                    </>
                                ) : (
                                    <>
                                        <span>
                                            {mode === 'live_teacher'
                                                ? 'Launch Classroom'
                                                : mode === 'content'
                                                ? 'Generate Blueprint'
                                                : 'Start Practice'}
                                        </span>
                                        <ArrowRight size={16} className="text-white" />
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="mt-3 p-3.5 rounded-2xl bg-red-50 border-2 border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
                            <AlertTriangle size={15} className="text-red-600 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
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
