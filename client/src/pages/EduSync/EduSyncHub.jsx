import { useState, useContext, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    BookOpen, Mic, MicOff, Loader2, Sparkles,
    Cpu, Target, Brain, Zap, GraduationCap, History,
    ArrowRight, CheckCircle2, Globe, Sliders, MessageSquare,
    AlertTriangle, X, Radio, Clock, Upload, FileText,
    Image as ImageIcon, Music, Check
} from 'lucide-react';
import api from '../../utils/api';
import socket from '../../utils/socket';
import AuthContext from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';
import { edusyncToast } from '../../utils/edusyncToast';
import { DegradedModeBanner } from '../../components/edusync/StatusBanners';

const INGESTION_MODES = [
    {
        id: 'chatgpt',
        title: 'ChatGPT Tutor',
        badge: 'Interactive Chat',
        icon: MessageSquare,
        desc: 'Clear step-by-step explanations, math formulas, diagrams, graphs, and follow-up Q&A on any subject'
    },
    {
        id: 'live_teacher',
        title: 'AI Teacher',
        badge: 'Spoken Lesson',
        icon: Zap,
        desc: 'Guided spoken walkthrough where the teacher explains aloud and pauses anytime you interrupt with a doubt'
    },
    {
        id: 'practice',
        title: 'Practice Questions',
        badge: 'Quiz + Hints',
        icon: Target,
        desc: 'Test your understanding with topic questions, 3 helpful hints, and instant feedback on mistakes'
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
    { id: 'beginner', label: 'Beginner', desc: 'Intuition, plain everyday language', icon: Sparkles },
    { id: 'intermediate', label: 'Intermediate', desc: 'Deep mechanisms, diagrams & traces', icon: Zap },
    { id: 'advanced', label: 'Advanced', desc: 'Clinical/system edge cases & depth', icon: Cpu },
];

const ACCEPTED_FILE_TYPES = '.pdf,.docx,.pptx,.ppt,.txt,.jpg,.jpeg,.png,.webp,.mp3,.wav,.m4a,.webm,.ogg,.aac,.flac';

export default function EduSyncHub() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    const location = useLocation();

    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('chatgpt'); // 'chatgpt' | 'live_teacher' | 'practice'
    const [language, setLanguage] = useState('en');
    const [level, setLevel] = useState('intermediate');
    const [difficulty, setDifficulty] = useState('medium');
    const [questionCount, setQuestionCount] = useState(5);

    const [attachedFiles, setAttachedFiles] = useState([]);
    const [uploadingMaterial, setUploadingMaterial] = useState(false);
    const [extractedMaterial, setExtractedMaterial] = useState(null); // { materialId, studyPlan, domainProfile, primaryTopic, fileSummaries }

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
    const [completingReviewId, setCompletingReviewId] = useState(null);

    const inputRef = useRef(null);
    const fileInputRef = useRef(null);
    const recognitionRef = useRef(null);
    const submitAbortRef = useRef(null);

    useEffect(() => {
        return () => {
            if (submitAbortRef.current) {
                submitAbortRef.current.abort();
            }
        };
    }, []);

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
                edusyncToast.conceptMastered(`Connected to ${res.teacherName || 'Instructor'}'s Broadcast!`);
                navigate(`/edusync/session/${res.sessionId}`, {
                    state: {
                        broadcastPin: res.pin,
                        hostTeacherName: res.teacherName,
                        initialStageIndex: res.stageIndex || 0
                    }
                });
            } else {
                edusyncToast.doubtFailed(res?.error || 'Broadcast session not found or has concluded.');
            }
        });
    };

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
            if (res.data?.coaching) setTeacherCoaching(res.data.coaching);
        } catch (_) {}
        finally {
            setLoadingCoach(false);
        }
    };

    useEffect(() => {
        api.get('/edusync/recent-sessions?limit=6')
            .then(res => {
                if (res.data?.sessions?.length > 0) setRecentSessions(res.data.sessions);
                if (res.data?.fallback === true || res.status === 206 || res.status === 503) setDegraded(true);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        api.get('/edusync/connected-quizzes' + (query.trim() ? '?topic=' + encodeURIComponent(query.trim()) : ''))
            .then(res => {
                if (res.data?.quizzes) setConnectedQuizzes(res.data.quizzes);
            })
            .catch(() => {});
    }, [query]);

    const fetchDailyQueue = useCallback(() => {
        api.get('/edusync/daily-revision?limit=4')
            .then(res => {
                if (res.data?.queue) setDailyReviewQueue(res.data.queue);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        fetchDailyQueue();
    }, [fetchDailyQueue]);

    const handleCompleteDailyReview = async (conceptId) => {
        setCompletingReviewId(conceptId);
        try {
            await api.post('/edusync/daily-revision/complete', { conceptId, quality: 5 });
            edusyncToast.success('Revision logged! Next interval scheduled by SM-2.');
            setDailyReviewQueue(prev => prev.filter(item => item.conceptId !== conceptId));
        } catch (_) {
            edusyncToast.error('Could not record review.');
        } finally {
            setCompletingReviewId(null);
        }
    };

    const handleFileSelect = (e) => {
        const chosen = Array.from(e.target.files || []);
        if (chosen.length === 0) return;
        setAttachedFiles(prev => [...prev, ...chosen].slice(0, 10));
        setExtractedMaterial(null);
        if (e.target) e.target.value = '';
    };

    const removeFile = (idx) => {
        setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
        setExtractedMaterial(null);
    };

    const uploadAndExtractMaterial = async (silent = false) => {
        if (attachedFiles.length === 0 && !query.trim()) return null;
        setUploadingMaterial(true);
        setError(null);
        try {
            const formData = new FormData();
            attachedFiles.forEach(f => formData.append('files', f));
            if (query.trim()) formData.append('text', query.trim());
            formData.append('language', language);

            const res = await api.post('/edusync/upload-material', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (!res.data?.success) throw new Error(res.data?.error || 'Could not process material');
            setExtractedMaterial(res.data);
            if (!query.trim() && res.data.primaryTopic) {
                setQuery(res.data.primaryTopic);
            }
            if (!silent) {
                edusyncToast.success(`Study plan created with ${res.data.studyPlan?.totalUnits || 1} structured units!`);
            }
            return res.data;
        } catch (err) {
            const msg = err.response?.data?.error || err.message || 'Failed to read uploaded files';
            setError(msg);
            edusyncToast.error(msg);
            return null;
        } finally {
            setUploadingMaterial(false);
        }
    };

    const handleSubmit = async (customQuery, overrideMode, overrideMaterial = null) => {
        if (loading || uploadingMaterial) return;

        let materialData = overrideMaterial || extractedMaterial;

        // Automatically process attached files if student clicks Launch directly
        if (attachedFiles.length > 0 && !materialData) {
            materialData = await uploadAndExtractMaterial(true);
            if (!materialData) return;
        }

        const rawQuery = typeof customQuery === 'string'
            ? customQuery
            : (query || materialData?.primaryTopic || '');
        if (!rawQuery.trim()) return;

        const rawMode = overrideMode || mode;
        const activeMode = (rawMode === 'content' || rawMode === 'gpt') ? 'chatgpt' : rawMode;
        const compactTopicTitle = rawQuery.trim().split('\n')[0].slice(0, 120);

        setError(null);

        // ChatGPT Style launches IMMEDIATELY with live SSE streaming (0ms user prompt visibility)
        if (activeMode === 'chatgpt') {
            navigate('/edusync/session/streaming', {
                state: {
                    initialMode: 'chatgpt',
                    initialQuery: rawQuery,
                    streamRequest: {
                        query: rawQuery,
                        topic: compactTopicTitle,
                        materialId: materialData?.materialId || null,
                        materialText: materialData?.combinedText || null,
                        studyPlan: materialData?.studyPlan || null,
                        mode: 'chatgpt',
                        language,
                        level
                    }
                }
            });
            return;
        }

        // Strict Mode Isolation: execute ONLY the selected non-streaming pipeline ('live_teacher' or 'practice')
        if (submitAbortRef.current) {
            submitAbortRef.current.abort();
        }
        const controller = new AbortController();
        submitAbortRef.current = controller;

        setLoading(true);
        try {
            const payload = {
                query: rawQuery,
                topic: compactTopicTitle,
                materialId: materialData?.materialId || null,
                materialText: materialData?.combinedText || null,
                studyPlan: materialData?.studyPlan || null,
                mode: activeMode,
                language,
                level
            };
            if (activeMode === 'practice') {
                payload.difficulty = difficulty;
                payload.questionCount = questionCount;
            }

            const res = await api.post('/edusync/learn', payload, { signal: controller.signal });

            if (!res.data?.success) throw new Error(res.data?.error || 'Server error');

            const { sessionId, knowledgeRadar } = res.data;

            if (knowledgeRadar?.warnings?.length > 0) {
                knowledgeRadar.warnings.forEach(w => edusyncToast.prerequisiteWarning(w));
            }

            navigate(`/edusync/session/${sessionId}`, {
                state: {
                    initialMode: activeMode,
                    session: {
                        id: sessionId,
                        topic: res.data.topic,
                        mode: res.data.mode || activeMode,
                        selectedMode: res.data.selectedMode || activeMode,
                        language: res.data.language,
                        level: res.data.level,
                        domainAnalysis: res.data.domainAnalysis,
                        domainProfile: res.data.domainProfile,
                        citations: res.data.citations,
                        freePortals: res.data.freePortals,
                        executionAudit: res.data.executionAudit,
                        studyPlan: res.data.studyPlan,
                        prerequisites: res.data.knowledgeRadar,
                        curriculum: res.data.curriculum,
                        modeState: {
                            [activeMode]: activeMode === 'live_teacher'
                                ? { curriculum: res.data.curriculum }
                                : { conceptPrimer: res.data.conceptPrimer, questions: res.data.questions }
                        }
                    },
                    curriculum: res.data.curriculum
                }
            });
        } catch (err) {
            if (err?.name === 'AbortError') return;
            setError(err.response?.data?.error || err.message || 'Failed to start session');
        } finally {
            setLoading(false);
        }
    };

    // Support QuizAnalytics & StudentCognitiveProfile deep-links (`initialMode` or `mode`)
    const autoStartedRef = useRef(false);
    useEffect(() => {
        if (location.state?.initialQuery) {
            setQuery(location.state.initialQuery);
            const resolvedIncomingMode = location.state.initialMode || location.state.mode;
            if (resolvedIncomingMode) {
                setMode(resolvedIncomingMode === 'content' ? 'chatgpt' : resolvedIncomingMode);
            }
            if (location.state.difficulty) setDifficulty(location.state.difficulty);
            if (location.state.autoStart && !autoStartedRef.current) {
                autoStartedRef.current = true;
                const launchMode = resolvedIncomingMode === 'content' ? 'chatgpt' : (resolvedIncomingMode || 'practice');
                handleSubmit(location.state.initialQuery, launchMode);
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
            edusyncToast.error('Voice input not supported in this browser. Please use Chrome.');
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.abort(); } catch (_) {}
        }

        const rec = new SpeechRec();
        const prefix = (language || 'en').toLowerCase().split('-')[0];
        rec.lang = prefix === 'hi' ? 'hi-IN' : prefix === 'te' ? 'te-IN' : 'en-US';
        rec.onstart = () => setIsListening(true);
        rec.onend = () => setIsListening(false);
        rec.onerror = () => setIsListening(false);
        rec.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            setQuery(transcript);
        };

        recognitionRef.current = rec;
        rec.start();
    }, [language]);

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
                                Your Personal AI Tutor & Study Planner
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/edusync/profile')}
                            className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-900 border-2 border-slate-200 hover:border-orange-300 px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                        >
                            <Brain size={13} className="text-[#ea580c]" />
                            <span>My Mastery & Study Plan</span>
                        </button>
                    </div>

                    <h1 className="type-page-title font-black text-[#0f172a] italic tracking-tight">
                        Learn Any Topic With <span className="text-[#ea580c]">EduSync</span>
                    </h1>

                    <p className="text-xs sm:text-sm text-slate-600 font-semibold max-w-xl mx-auto leading-relaxed">
                        Type any question, paste a syllabus, or upload notes, slides, diagrams, or audio, then pick how you want to learn.
                    </p>

                    {/* ── 3 Teaching Mode Cards ── */}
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
                                            ? 'btn-edusync-gradient text-white border-transparent shadow-xl'
                                            : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                                    }`}
                                >
                                    <div className="flex items-center justify-between w-full">
                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
                                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                                        }`}>
                                            <Icon size={22} className={isSelected ? 'text-white' : 'text-slate-700'} />
                                        </div>
                                        <span className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
                                            isSelected ? 'bg-white/25 text-white border-white/30' : 'bg-slate-100 text-slate-600 border-slate-200'
                                        }`}>
                                            {m.badge}
                                        </span>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <h3 className={`text-base font-black tracking-tight ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                                                {m.title}
                                            </h3>
                                            {isSelected && <CheckCircle2 size={16} className="text-white shrink-0" />}
                                        </div>
                                        <p className={`text-xs font-bold leading-relaxed ${isSelected ? 'text-orange-50' : 'text-slate-600'}`}>
                                            {m.desc}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* ── Daily Spaced Repetition Queue (With One-Click Review Complete) ── */}
                    {dailyReviewQueue?.length > 0 && (
                        <div className="bg-gradient-to-r from-blue-50 via-indigo-50/60 to-purple-50 border-2 border-indigo-200/90 rounded-3xl p-5 shadow-xs space-y-3 mt-3 text-left">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                        <Clock size={19} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-black text-slate-900 tracking-tight">
                                                Due Today: Your Quick Revision Queue
                                            </h3>
                                            <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-full border border-indigo-200">
                                                {dailyReviewQueue.length} Due
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 font-semibold">
                                            Review these topics briefly before memory decay hits — or mark done after a quick checkup.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                {dailyReviewQueue.map((item, idx) => (
                                    <div key={idx} className="bg-white/90 border border-indigo-100 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-2xs">
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-slate-900 truncate">{item.conceptName}</p>
                                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md inline-block mt-0.5">
                                                {item.reason}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleSubmit(item.conceptName, 'practice')}
                                                className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                            >
                                                <span>Review</span>
                                                <ArrowRight size={10} />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={completingReviewId === item.conceptId}
                                                onClick={() => handleCompleteDailyReview(item.conceptId)}
                                                className="p-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black cursor-pointer"
                                                title="Mark Reviewed (SM-2)"
                                            >
                                                {completingReviewId === item.conceptId ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* ── Main Topic + Multimodal Input Card ── */}
                <div className="max-w-3xl mx-auto">
                    <div className={`bg-white border-2 rounded-3xl p-4 sm:p-6 shadow-md transition-all space-y-4 ${
                        error ? 'border-red-300' : 'border-slate-200 focus-within:border-orange-500 focus-within:shadow-lg focus-within:shadow-orange-500/10'
                    }`}>
                        {/* Configuration Row */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                                <Globe size={15} className="text-[#ea580c] shrink-0" />
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">Language:</span>
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className="bg-white border-2 border-slate-300 rounded-2xl px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-slate-800 focus:outline-none focus:border-[#ea580c] cursor-pointer"
                                >
                                    {LANGUAGES.map(lang => (
                                        <option key={lang.code} value={lang.code}>{lang.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 mr-1">Depth:</span>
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
                                                    active ? 'bg-[#ea580c] text-white shadow-xs' : 'text-slate-700 hover:bg-white/80'
                                                }`}
                                            >
                                                <LevelIcon size={13} className={active ? 'text-white' : 'text-slate-600'} />
                                                <span>{lvl.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Practice Settings Bar (Shown ONLY in Questions Based mode) */}
                        {mode === 'practice' && (
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-orange-50/70 border border-orange-200">
                                <div className="flex items-center gap-2">
                                    <Sliders size={14} className="text-[#ea580c]" />
                                    <span className="text-xs font-black text-orange-950 uppercase tracking-wider">
                                        Practice Assessment Settings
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
                                                        questionCount === cnt ? 'bg-[#ea580c] text-white' : 'bg-white text-slate-700 border border-slate-200'
                                                    }`}
                                                >
                                                    {cnt}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <select
                                        value={difficulty}
                                        onChange={(e) => setDifficulty(e.target.value)}
                                        className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1 text-xs font-black uppercase text-slate-800 cursor-pointer"
                                    >
                                        <option value="easy">Easy</option>
                                        <option value="medium">Medium</option>
                                        <option value="hard">Hard</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        {/* Text / Syllabus / Topic Input */}
                        <div className="flex items-start gap-3">
                            <div className="p-3 rounded-2xl bg-orange-100 text-[#ea580c] mt-0.5 shrink-0">
                                <BookOpen size={20} />
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                                <textarea
                                    ref={inputRef}
                                    value={query}
                                    onChange={e => setQuery(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder={
                                        mode === 'live_teacher'
                                            ? 'Enter any topic or paste your syllabus to start a spoken lesson...'
                                            : mode === 'chatgpt'
                                            ? 'Ask anything across Math, Science, Coding, History, Economics...'
                                            : 'Enter a topic to generate practice questions with hints...'
                                    }
                                    rows={3}
                                    className="w-full resize-y bg-transparent text-[#0f172a] placeholder-slate-400 font-semibold text-sm sm:text-base focus:outline-none leading-relaxed font-sans"
                                />
                            </div>
                        </div>

                        {/* Multimodal Upload Bar (PDF, DOCX, PPT/PPTX, Images, Audio) */}
                        <div className="p-3.5 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs text-slate-700 font-bold">
                                    <Upload size={15} className="text-[#ea580c]" />
                                    <span>Attach Notes, Slides, Textbook Pages, Diagrams, or Lecture Audio</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        accept={ACCEPTED_FILE_TYPES}
                                        onChange={handleFileSelect}
                                        className="hidden"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-orange-50 text-[#ea580c] border-2 border-orange-200 font-black text-xs uppercase tracking-wider cursor-pointer"
                                    >
                                        + Add Files ({attachedFiles.length}/10)
                                    </button>
                                    {(attachedFiles.length > 0 || query.trim().length > 20) && (
                                        <button
                                            type="button"
                                            disabled={uploadingMaterial}
                                            onClick={() => uploadAndExtractMaterial(false)}
                                            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                        >
                                            {uploadingMaterial ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                                            <span>Build Study Plan</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {attachedFiles.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {attachedFiles.map((file, idx) => {
                                        const isImg = /\.(jpg|jpeg|png|webp)$/i.test(file.name);
                                        const isAud = /\.(mp3|wav|m4a|webm|ogg|aac|flac)$/i.test(file.name);
                                        return (
                                            <span key={idx} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700">
                                                {isImg ? <ImageIcon size={12} className="text-blue-600" /> : isAud ? <Music size={12} className="text-purple-600" /> : <FileText size={12} className="text-[#ea580c]" />}
                                                <span className="max-w-[160px] truncate">{file.name}</span>
                                                <button type="button" onClick={() => removeFile(idx)} className="text-slate-400 hover:text-red-600 cursor-pointer">
                                                    <X size={12} />
                                                </button>
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Extracted Study Plan Preview */}
                        {extractedMaterial?.studyPlan && (
                            <div className="p-4 rounded-2xl bg-emerald-50/70 border-2 border-emerald-200 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                            Study Plan Ready • {extractedMaterial.domainProfile?.label}
                                        </span>
                                        <h3 className="text-sm font-black text-slate-900 mt-1">{extractedMaterial.studyPlan.title}</h3>
                                    </div>
                                    <span className="text-xs font-bold text-emerald-800">{extractedMaterial.studyPlan.totalUnits} Units</span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {extractedMaterial.studyPlan.units?.map((unit, uIdx) => (
                                        <div key={uIdx} className="p-3 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-900 truncate">Unit {unit.unitNumber}: {unit.title}</p>
                                                <p className="text-[10px] text-slate-500 font-medium truncate">{unit.summary}</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleSubmit(unit.title, mode, extractedMaterial)}
                                                className="px-2.5 py-1 rounded-lg bg-[#ea580c] text-white font-black text-[10px] uppercase shrink-0 cursor-pointer"
                                            >
                                                Learn
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Bottom Action Row */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={isListening ? stopVoice : startVoice}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                    isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-100 hover:bg-orange-50 text-slate-700 border border-slate-200'
                                }`}
                            >
                                {isListening ? <><MicOff size={14} /> Listening...</> : <><Mic size={14} className="text-[#ea580c]" /> Speak Topic</>}
                            </button>

                            <button
                                type="button"
                                onClick={() => handleSubmit()}
                                disabled={loading || uploadingMaterial || (!query.trim() && attachedFiles.length === 0)}
                                className="btn-edusync-gradient text-white font-black text-xs uppercase tracking-wider px-6 py-3 rounded-2xl flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                {loading || uploadingMaterial ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin text-white" />
                                        <span>{uploadingMaterial ? 'Reading Material...' : 'Preparing Personal Lesson...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span>
                                            {mode === 'live_teacher'
                                                ? 'Start AI Teacher Lesson'
                                                : mode === 'chatgpt'
                                                ? 'Start ChatGPT Tutor'
                                                : 'Start Questions Mode'}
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

                {/* ── Join a Live Group Session (Compact Row) ── */}
                <div className="max-w-3xl mx-auto bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-left">
                        <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#ea580c] flex items-center justify-center shrink-0">
                            <Radio size={16} />
                        </div>
                        <p className="text-xs font-bold text-slate-700">
                            Have a 6-digit classroom PIN? Join a teacher's live session:
                        </p>
                    </div>
                    <form onSubmit={handleJoinBroadcast} className="flex items-center gap-2 w-full sm:w-auto">
                        <input
                            type="text"
                            value={broadcastPinInput}
                            onChange={(e) => setBroadcastPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                            placeholder="6-Digit PIN"
                            maxLength={6}
                            className="w-full sm:w-28 text-center font-mono font-black text-xs tracking-widest bg-slate-50 border-2 border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#ea580c]"
                        />
                        <button
                            type="submit"
                            disabled={joiningBroadcast || broadcastPinInput.trim().length < 6}
                            className="btn-edusync-gradient px-3.5 py-1.5 rounded-xl disabled:opacity-40 text-white font-black text-xs uppercase flex items-center gap-1 cursor-pointer"
                        >
                            {joiningBroadcast ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                            <span>Join</span>
                        </button>
                    </form>
                </div>

                {/* ── Teacher Class Diagnostics (Shown for instructors) ── */}
                {role === 'teacher' && classTelemetry && (
                    <div className="max-w-3xl mx-auto bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-2 border-amber-300 rounded-3xl p-6 shadow-md space-y-4">
                        <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
                            <div className="flex items-center gap-2.5">
                                <GraduationCap size={20} className="text-amber-700" />
                                <div>
                                    <h3 className="text-sm font-black text-slate-900">Class Prerequisite Diagnostics</h3>
                                    <p className="text-[11px] font-bold text-slate-600">{classTelemetry.totalStudents || 0} tracked learners</p>
                                </div>
                            </div>
                        </div>

                        {classTelemetry.strugglingConcepts?.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {classTelemetry.strugglingConcepts.map((item, idx) => (
                                    <div key={idx} className="p-3 rounded-2xl bg-white border border-amber-200 flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-black text-slate-900">{item.concept}</p>
                                            <p className="text-[10px] text-rose-600 font-bold">{item.struggleRate}</p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={loadingCoach}
                                            onClick={() => handleRequestCoaching(item.concept)}
                                            className="px-2.5 py-1 rounded-xl bg-amber-600 text-white font-black text-[10px] uppercase cursor-pointer"
                                        >
                                            {loadingCoach && selectedTopicForCoaching === item.concept ? '...' : 'Coach Plan'}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {teacherCoaching && (
                            <div className="bg-white rounded-2xl border-2 border-amber-300 p-4 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-black text-slate-900">10-Minute Plan: {teacherCoaching.topic}</span>
                                    <button onClick={() => setTeacherCoaching(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={15} /></button>
                                </div>
                                <p className="text-xs text-slate-700 font-medium">{teacherCoaching.rootCauseDiagnosis}</p>
                            </div>
                        )}
                    </div>
                )}

                {/* ── Related Class Quizzes ── */}
                {connectedQuizzes.length > 0 && (
                    <div className="space-y-4 pt-2">
                        <div className="flex items-center gap-2 px-1">
                            <BookOpen size={16} className="text-[#ea580c]" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">Related Practice Quizzes</h2>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {connectedQuizzes.map((q, i) => (
                                <div key={q.id || i} className="bg-white border-2 border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col justify-between space-y-3">
                                    <div>
                                        <span className="font-mono text-xs font-black bg-slate-900 text-white px-2.5 py-0.5 rounded-lg">PIN: {q.code || q.joinCode}</span>
                                        <h3 className="text-sm font-black text-[#0f172a] mt-2">{q.title}</h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/live-room-student/' + (q.code || q.joinCode))}
                                        className="btn-edusync-gradient px-4 py-2 rounded-xl text-white font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>Attempt Quiz</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Recent Sessions ── */}
                {recentSessions.length > 0 && (
                    <div className="space-y-4 pt-2">
                        <div className="flex items-center gap-2 px-1">
                            <History size={14} className="text-[#ea580c]" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">Continue Recent Sessions</h2>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {recentSessions.map((s, i) => (
                                <div
                                    key={i}
                                    onClick={() => navigate(`/edusync/session/${s.sessionId || s.id}`)}
                                    className="bg-white border-2 border-slate-200 hover:border-orange-300 rounded-3xl p-5 shadow-2xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                                >
                                    <div className="space-y-1 min-w-0 pr-3">
                                        <p className="text-xs font-black text-[#0f172a] truncate">{s.topic || 'Study Session'}</p>
                                        <p className="text-[11px] text-slate-500 font-bold">
                                            {s.mode === 'chatgpt'
                                                ? 'ChatGPT Tutor'
                                                : s.mode === 'practice'
                                                ? 'Questions Practice'
                                                : `Stage ${(s.currentStageIndex || 0) + 1} • AI Teacher`}
                                        </p>
                                    </div>
                                    <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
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
