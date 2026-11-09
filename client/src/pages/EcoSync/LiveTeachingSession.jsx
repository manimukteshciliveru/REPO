import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, ArrowRight, Loader2, Trophy, RefreshCw, BookOpen, Sparkles,
    CheckCircle2, AlertTriangle, MessageSquare, Zap, Target, Send, Bot
} from 'lucide-react';
import api from '../../utils/api';
import { useAiVoice } from '../../hooks/useAiVoice';
import { ecosyncToast } from '../../utils/ecosyncToast';

import TeachingBoard from '../../components/ecosync/TeachingBoard';
import StudentControls from '../../components/ecosync/StudentControls';
import ConceptRadar from '../../components/ecosync/ConceptRadar';
import DoubtsChat from '../../components/ecosync/DoubtsChat';
import StudentAnalyticsModal from '../../components/ecosync/StudentAnalyticsModal';

/**
 * LiveTeachingSession — The live 10-stage virtual classroom orchestrator.
 * Handles stage progression, TTS narration, MCQ diagnostics, and session persistence.
 */
function LiveTeachingSession() {
    const { id: sessionId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    // ── Session State ──
    const [session, setSession] = useState(location.state?.session || null);
    const [curriculum, setCurriculum] = useState(location.state?.curriculum || null);
    const initialMode = location.state?.session?.mode === 'practice' ? 'practice' :
        (location.state?.session?.mode === 'chatgpt' || location.state?.session?.mode === 'content') ? 'chatgpt' :
        'live_teacher';
    const [activeViewMode, setActiveViewMode] = useState(initialMode);
    const [currentStageIndex, setCurrentStageIndex] = useState(0);
    const [loading, setLoading] = useState(!location.state?.session);
    const [error, setError] = useState(null);

    // ── ChatGPT Conversational Tutor State (Persisted in sessionStorage) ──
    const [tutorMessages, setTutorMessages] = useState(() => {
        try {
            const saved = sessionStorage.getItem(`ecosync_tutor_${sessionId || 'default'}`);
            return saved ? JSON.parse(saved) : [];
        } catch (_) {
            return [];
        }
    });
    const [tutorInput, setTutorInput] = useState('');
    const [tutorLoading, setTutorLoading] = useState(false);
    const tutorEndRef = useRef(null);

    useEffect(() => {
        if (sessionId && tutorMessages.length > 0) {
            try {
                sessionStorage.setItem(`ecosync_tutor_${sessionId}`, JSON.stringify(tutorMessages));
            } catch (_) {}
        }
    }, [sessionId, tutorMessages]);

    // ── Auto-Advance State ──
    const [autoAdvance, setAutoAdvance] = useState(false);
    const autoAdvanceRef = useRef(false);
    autoAdvanceRef.current = autoAdvance;
    const goToStageRef = useRef(null);

    // ── Analytics ──
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [mcqResults, setMcqResults] = useState({});
    const [stageStartTime, setStageStartTime] = useState(Date.now());
    const [isMuted, setIsMuted] = useState(false);
    const [isReExplaining, setIsReExplaining] = useState(false);
    const [adaptiveReExplanation, setAdaptiveReExplanation] = useState(null);

    // ── Voice ──
    const { isSpeaking, isPaused, speechRate, setSpeechRate, speak, pause, resume, stop, setLanguage } = useAiVoice(session?.language || 'en');

    useEffect(() => {
        if (session?.language && setLanguage) {
            setLanguage(session.language);
        }
    }, [session?.language, setLanguage]);

    const stageTimerRef = useRef(null);

    const stages = curriculum?.stages || [];
    const currentStage = stages[currentStageIndex] || null;
    const topic = session?.topic || 'Computer Science';

    // ── Load session if navigated directly ──
    useEffect(() => {
        if (!session && sessionId) {
            setLoading(true);
            api.get(`/edusync/session/${sessionId}`)
                .then(res => {
                    const s = res.data?.session;
                    if (!s) throw new Error('Session not found');
                    setSession(s);
                    setCurriculum(s.curriculum);
                    if (s.mode === 'practice') {
                        setActiveViewMode('practice');
                        const pIdx = (s.curriculum?.stages || []).findIndex(st => st.id === 'practice');
                        setCurrentStageIndex(pIdx !== -1 ? pIdx : 0);
                    } else if (s.mode === 'chatgpt' || s.mode === 'content') {
                        setActiveViewMode('chatgpt');
                        setCurrentStageIndex(0);
                    } else {
                        setActiveViewMode('live_teacher');
                        setCurrentStageIndex(s.currentStageIndex || 0);
                    }
                })
                .catch(err => setError(err.message || 'Failed to load session'))
                .finally(() => setLoading(false));
        }
    }, [sessionId]);

    // ── Auto-narrate on stage change (Only in Live Teaching mode) ──
    useEffect(() => {
        if (!currentStage || isMuted || activeViewMode !== 'live_teacher') return;

        // Small delay to let render settle
        const t = setTimeout(() => {
            const narration = currentStage.voiceNarration;
            if (narration) {
                speak(narration, () => {
                    if (autoAdvanceRef.current && currentStageIndex < (stages.length - 1)) {
                        setTimeout(() => {
                            if (autoAdvanceRef.current) {
                                goToStageRef.current?.(currentStageIndex + 1);
                            }
                        }, 1200);
                    }
                });
            }
        }, 500);

        return () => {
            clearTimeout(t);
            stop();
        };
    }, [currentStageIndex, curriculum, isMuted, activeViewMode, stages.length]);

    // ── Send Doubt / Q&A to Conversational Tutor ──
    const sendTutorQuestion = async (customPrompt) => {
        const text = (customPrompt || tutorInput).trim();
        if (!text || tutorLoading) return;

        const userMsg = { role: 'user', text, ts: Date.now() };
        setTutorMessages(prev => [...prev, userMsg]);
        setTutorInput('');
        setTutorLoading(true);

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId,
                doubt: text,
                currentStageIndex
            });
            const answer = res.data?.resolution?.answer || 'Let us examine this step by step.';
            setTutorMessages(prev => [...prev, { role: 'ai', text: answer, ts: Date.now() }]);
        } catch (_) {
            setTutorMessages(prev => [...prev, { role: 'ai', text: 'Connection issue — please rephrase or ask again in a moment.', ts: Date.now() }]);
        } finally {
            setTutorLoading(false);
            setTimeout(() => tutorEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
        }
    };

    // ── Track time on stage for analytics ──
    useEffect(() => {
        setStageStartTime(Date.now());
        return () => {
            if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
        };
    }, [currentStageIndex]);

    // ── Persist stage progress ──
    const persistStageProgress = useCallback(async (stageIndex, extra = {}) => {
        const timeSpentSeconds = Math.round((Date.now() - stageStartTime) / 1000);
        try {
            await api.post(`/edusync/session/${sessionId}/progress`, {
                stageIndex,
                completed: true,
                timeSpentSeconds,
                ...extra
            });
        } catch (_) {}
    }, [sessionId, stageStartTime]);

    // ── Stage Navigation ──
    const goToStage = useCallback(async (targetIndex) => {
        if (targetIndex < 0 || targetIndex >= stages.length) return;

        stop(); // Stop current narration

        // Persist current stage as completed
        await persistStageProgress(currentStageIndex);

        setCurrentStageIndex(targetIndex);
        setAdaptiveReExplanation(null);

        // If moving to summary, trigger mastery
        if (targetIndex === stages.length - 1) {
            setTimeout(() => ecosyncToast.conceptMastered(topic), 800);
        }
    }, [currentStageIndex, stages.length, topic, stop, persistStageProgress]);

    goToStageRef.current = goToStage;

    const handleNextStage = () => goToStage(currentStageIndex + 1);
    const handlePrevStage = () => goToStage(currentStageIndex - 1);


    const handleReExplainMethod = async (method = 'simple') => {
        stop();

        if (method === 'same') {
            setAdaptiveReExplanation(null);
            setTimeout(() => {
                if (currentStage?.voiceNarration && !isMuted) {
                    speak(currentStage.voiceNarration);
                }
            }, 200);
            return;
        }

        setIsReExplaining(true);
        try {
            const res = await api.post('/edusync/re-explain', {
                sessionId,
                stageIndex: currentStageIndex,
                stageId: currentStage?.id,
                topic,
                method,
                language: session?.language || 'en'
            });

            if (res.data?.success && res.data?.reExplanation) {
                const re = res.data.reExplanation;
                setAdaptiveReExplanation(re);
                ecosyncToast.stageUnlocked(re.methodLabel || 'Adaptive Explanation');

                setTimeout(() => {
                    if (re.voiceNarration && !isMuted) {
                        speak(re.voiceNarration);
                    }
                }, 300);
            }
        } catch (err) {
            console.warn('Re-explain error:', err);
            if (currentStage?.voiceNarration && !isMuted) {
                speak(currentStage.voiceNarration);
            }
        } finally {
            setIsReExplaining(false);
        }
    };

    const handleReExplain = () => {
        stop();
        setTimeout(() => {
            if (currentStage?.voiceNarration && !isMuted) {
                speak(currentStage.voiceNarration);
            }
        }, 200);
    };

    const handleMCQComplete = useCallback(async (results) => {
        setMcqResults(results);
        await persistStageProgress(currentStageIndex, { score: results.score });

        if (results.score >= 60) {
            setTimeout(() => {
                if (currentStageIndex < stages.length - 1) {
                    goToStage(currentStageIndex + 1);
                } else {
                    setShowAnalytics(true);
                }
            }, 1500);
        }
    }, [currentStageIndex, stages.length, persistStageProgress, goToStage]);

    const handleFinishSession = () => {
        stop();
        setShowAnalytics(true);
    };

    // ── Loading / Error States ──
    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-center bg-white border-2 border-slate-200 rounded-3xl p-8 shadow-sm max-w-sm">
                    <Loader2 size={36} className="animate-spin text-[#ea580c] mx-auto mb-4" />
                    <h2 className="text-[#0f172a] font-black text-base">Initializing AI Classroom...</h2>
                    <p className="text-slate-500 font-semibold text-xs mt-1">Retrieving 10-stage blueprints and knowledge radar</p>
                </div>
            </div>
        );
    }

    if (error || !curriculum) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="text-center bg-white border-2 border-slate-200 rounded-3xl p-8 shadow-md max-w-sm">
                    <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
                        <AlertTriangle size={28} />
                    </div>
                    <h2 className="text-[#0f172a] font-black text-lg mb-1">Classroom Unavailable</h2>
                    <p className="text-slate-500 text-xs font-semibold mb-6">{error || 'Session data could not be loaded.'}</p>
                    <button
                        onClick={() => navigate('/edusync')}
                        className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                        style={{ color: '#ffffff' }}
                    >
                        <ArrowLeft size={16} className="text-white" /> Back to EduSync Hub
                    </button>
                </div>
            </div>
        );
    }

    const isFinalStage = currentStageIndex === stages.length - 1;

    return (
        <div className="min-h-screen bg-slate-50 text-[#0f172a]">

            {/* ── Top Bar ── */}
            <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-slate-200 shadow-2xs">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-4 h-16">
                    <button
                        onClick={() => { stop(); navigate('/edusync'); }}
                        className="p-2.5 rounded-2xl text-slate-500 hover:text-orange-600 hover:bg-orange-50 border border-transparent hover:border-orange-200 transition-all cursor-pointer"
                        title="Back to EduSync Hub"
                    >
                        <ArrowLeft size={18} />
                    </button>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                                <BookOpen size={14} />
                            </div>
                            <h1 className="text-base font-black text-[#0f172a] truncate">{topic}</h1>
                            <span className="hidden sm:inline text-xs text-slate-400">•</span>
                            <span className="hidden sm:inline text-[11px] font-black uppercase tracking-wider text-[#ea580c] bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full">
                                {activeViewMode === 'practice' ? 'Diagnostic Arena' : activeViewMode === 'chatgpt' ? 'Conversational Tutor' : `Stage ${currentStageIndex + 1} of ${stages.length}`}
                            </span>
                        </div>
                    </div>

                    {/* ── 3 Mode Switcher Tabs (Kahoot Style) ── */}
                    <div className="flex items-center p-1 bg-slate-100 border-2 border-slate-200 rounded-2xl gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => { setActiveViewMode('chatgpt'); stop(); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                activeViewMode === 'chatgpt' || activeViewMode === 'content'
                                    ? 'bg-[#ea580c] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                            }`}
                            style={activeViewMode === 'chatgpt' || activeViewMode === 'content' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                        >
                            <MessageSquare size={13} />
                            <span className="hidden md:inline">ChatGPT Style</span>
                            <span className="md:hidden">Tutor</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveViewMode('live_teacher'); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                activeViewMode === 'live_teacher'
                                    ? 'bg-[#ea580c] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                            }`}
                            style={activeViewMode === 'live_teacher' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                        >
                            <Zap size={13} />
                            <span className="hidden md:inline">Live Teaching</span>
                            <span className="md:hidden">Class</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveViewMode('practice');
                                const practiceIdx = stages.findIndex(s => s.id === 'practice');
                                if (practiceIdx !== -1) goToStage(practiceIdx);
                                stop();
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                activeViewMode === 'practice'
                                    ? 'bg-[#ea580c] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                            }`}
                            style={activeViewMode === 'practice' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                        >
                            <Target size={13} />
                            <span className="hidden md:inline">Questions Style</span>
                            <span className="md:hidden">Quiz</span>
                        </button>
                    </div>

                    <button
                        onClick={handleFinishSession}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-200 text-amber-900 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                    >
                        <Trophy size={14} className="text-amber-700" />
                        <span>Finish</span>
                    </button>
                </div>
            </div>

            {/* ── Main Layout ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
                <div className="flex gap-6 items-start">

                    {/* ── Left: Concept Radar (hidden on mobile) ── */}
                    <div className="hidden lg:block w-72 shrink-0 sticky top-20">
                        <ConceptRadar radar={session?.prerequisites} />
                    </div>

                    {/* ── Center: Mode-Aware Content Renderer ── */}
                    <div className="flex-1 min-w-0 space-y-5">

                        {/* ── MODE 1: CHATGPT STYLE (CONVERSATIONAL TUTOR & BLUEPRINTS) ── */}
                        {(activeViewMode === 'chatgpt' || activeViewMode === 'content') && (
                            <div className="space-y-5">
                                {/* Mode Banner */}
                                <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                            <MessageSquare size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">ChatGPT Style: Conversational Tutor & Blueprints</h3>
                                            <p className="text-xs text-slate-600 font-semibold">Instant blueprints, polyglot code traces, and interactive real-time Q&A</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveViewMode('live_teacher')}
                                        className="text-xs font-black uppercase tracking-wider text-[#ea580c] hover:underline cursor-pointer flex items-center gap-1"
                                    >
                                        <span>Switch to 10-Stage Lecture</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>

                                {/* Full Architecture & Code Blueprint */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm">
                                    <TeachingBoard
                                        stage={stages[0] || currentStage}
                                        sessionId={sessionId}
                                        topic={topic}
                                        adaptiveReExplanation={adaptiveReExplanation}
                                        onMCQComplete={handleMCQComplete}
                                    />
                                </div>

                                {/* Interactive Conversational Tutor Chat Panel */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-4">
                                    <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                                        <Bot size={18} className="text-[#ea580c]" />
                                        <h3 className="text-sm font-black text-slate-900">Ask Your Personal AI Tutor Anything</h3>
                                    </div>

                                    {/* Quick Socratic Prompt Chips */}
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            "Explain this to me like I'm 5",
                                            "Show a line-by-line dry run with numbers",
                                            "What are the top 3 interview gotchas?",
                                            "Give me an intuitive physical analogy"
                                        ].map((chip, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => sendTutorQuestion(chip)}
                                                disabled={tutorLoading}
                                                className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-900 border border-slate-200 hover:border-orange-300 transition-all cursor-pointer"
                                            >
                                                <span className="inline-flex items-center gap-1.5"><Sparkles size={12} className="text-amber-500" /> {chip}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* Q&A Chat History */}
                                    {tutorMessages.length > 0 && (
                                        <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-slate-50 rounded-2xl border border-slate-200">
                                            {tutorMessages.map((m, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`p-3.5 rounded-2xl text-xs ${
                                                        m.role === 'user'
                                                            ? 'bg-[#ea580c] text-white ml-8 font-bold'
                                                            : 'bg-white text-slate-800 mr-8 font-medium border border-slate-200 shadow-2xs leading-relaxed whitespace-pre-line'
                                                    }`}
                                                >
                                                    {m.role === 'ai' && (
                                                        <span className="font-black text-[#ea580c] block mb-1">EduSync Tutor:</span>
                                                    )}
                                                    {m.text}
                                                </div>
                                            ))}
                                            {tutorLoading && (
                                                <div className="flex items-center gap-2 p-3 text-xs font-bold text-[#ea580c]">
                                                    <Loader2 size={14} className="animate-spin" />
                                                    <span>Tutor is formulating pedagogical answer...</span>
                                                </div>
                                            )}
                                            <div ref={tutorEndRef} />
                                        </div>
                                    )}

                                    {/* Chat Input Bar */}
                                    <div className="flex items-center gap-2 pt-2">
                                        <input
                                            type="text"
                                            value={tutorInput}
                                            onChange={e => setTutorInput(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendTutorQuestion()}
                                            placeholder={`Ask anything about ${topic}... (e.g. "Why is this better than an array?")`}
                                            className="flex-1 bg-slate-50 border-2 border-slate-200 focus:border-[#ea580c] focus:bg-white rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => sendTutorQuestion()}
                                            disabled={tutorLoading || !tutorInput.trim()}
                                            className="px-5 py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                        >
                                            {tutorLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                                            <span className="hidden sm:inline">Ask</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── MODE 2: QUESTIONS BASED STYLE (SOCRATIC DIAGNOSTIC ARENA) ── */}
                        {activeViewMode === 'practice' && (
                            <div className="space-y-5">
                                {/* Mode Banner */}
                                <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                            <Target size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">Questions Based Style: Socratic Diagnostic Arena</h3>
                                            <p className="text-xs text-slate-600 font-semibold">Targeted challenge questions with forensic misconception diagnosis</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveViewMode('live_teacher')}
                                        className="text-xs font-black uppercase tracking-wider text-[#ea580c] hover:underline cursor-pointer flex items-center gap-1"
                                    >
                                        <span>Switch to 10-Stage Lecture</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>

                                {/* Diagnostic Question Arena Card */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm">
                                    <TeachingBoard
                                        stage={stages.find(s => s.id === 'practice') || currentStage}
                                        sessionId={sessionId}
                                        topic={topic}
                                        adaptiveReExplanation={adaptiveReExplanation}
                                        onMCQComplete={handleMCQComplete}
                                    />
                                </div>
                            </div>
                        )}

                        {/* ── MODE 3: LIVE TEACHING STYLE (10-STAGE MULTIMODAL CLASSROOM) ── */}
                        {activeViewMode === 'live_teacher' && (
                            <>
                                {/* Stage Transition Animation */}
                                <AnimatePresence mode="wait">
                                    <motion.div
                                        key={currentStageIndex}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -15 }}
                                        transition={{ duration: 0.25, ease: 'easeOut' }}
                                        className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm"
                                    >
                                        <TeachingBoard
                                            stage={currentStage}
                                            sessionId={sessionId}
                                            topic={topic}
                                            adaptiveReExplanation={adaptiveReExplanation}
                                            onMCQComplete={handleMCQComplete}
                                        />
                                    </motion.div>
                                </AnimatePresence>

                                {/* ── Navigation Footer ── */}
                                <div className="flex items-center justify-between gap-3 pt-2">
                                    <button
                                        onClick={handlePrevStage}
                                        disabled={currentStageIndex === 0}
                                        className="flex items-center gap-2 px-5 py-3 rounded-2xl border-2 border-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                                    >
                                        <ArrowLeft size={15} /> Previous Stage
                                    </button>

                                    {isFinalStage ? (
                                        <button
                                            onClick={handleFinishSession}
                                            className="flex items-center gap-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                                            style={{ color: '#ffffff' }}
                                        >
                                            <Trophy size={16} className="text-white" /> Complete Session
                                        </button>
                                    ) : (
                                        <button
                                            onClick={handleNextStage}
                                            className="flex items-center gap-2 px-7 py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                                            style={{ color: '#ffffff' }}
                                        >
                                            <span>Next Stage</span>
                                            <ArrowRight size={15} className="text-white" />
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* ── Right: Student Controls (Desktop) ── */}
                    <div className="hidden xl:block w-72 shrink-0 sticky top-20">
                        <StudentControls
                            stages={stages}
                            currentStageIndex={currentStageIndex}
                            onGoToStage={goToStage}
                            isSpeaking={isSpeaking}
                            isPaused={isPaused}
                            isMuted={isMuted}
                            speechRate={speechRate}
                            autoAdvance={autoAdvance}
                            onToggleAutoAdvance={setAutoAdvance}
                            onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                            onPause={pause}
                            onResume={resume}
                            onStop={stop}
                            onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                            onSpeedChange={setSpeechRate}
                            onReExplain={handleReExplain}
                            onReExplainMethod={handleReExplainMethod}
                            isReExplaining={isReExplaining}
                        />
                    </div>
                </div>
            </div>

            {/* ── Mobile Controls Bar ── */}
            <div className="xl:hidden fixed bottom-6 left-4 right-4 z-30">
                <StudentControls
                    stages={stages}
                    currentStageIndex={currentStageIndex}
                    onGoToStage={goToStage}
                    isSpeaking={isSpeaking}
                    isPaused={isPaused}
                    isMuted={isMuted}
                    speechRate={speechRate}
                    autoAdvance={autoAdvance}
                    onToggleAutoAdvance={setAutoAdvance}
                    onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                    onPause={pause}
                    onResume={resume}
                    onStop={stop}
                    onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                    onSpeedChange={setSpeechRate}
                    onReExplain={handleReExplain}
                            onReExplainMethod={handleReExplainMethod}
                            isReExplaining={isReExplaining}
                />
            </div>

            {/* ── Live Doubts Panel ── */}
            <DoubtsChat
                sessionId={sessionId}
                currentStageIndex={currentStageIndex}
                stageTitle={currentStage?.title}
            />

            {/* ── Analytics Modal ── */}
            <StudentAnalyticsModal
                isOpen={showAnalytics}
                onClose={() => { setShowAnalytics(false); navigate('/edusync'); }}
                session={session}
                mcqResults={mcqResults}
                topic={topic}
            />
        </div>
    );
}

export default LiveTeachingSession;
