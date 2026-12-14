import { useState, useEffect, useRef, useCallback, useContext, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, ArrowRight, Loader2, Trophy, BookOpen, Sparkles,
    AlertTriangle, MessageSquare, Zap, Target, Send, Bot,
    Radio, Users, Copy, Check, Download, Keyboard, HelpCircle, X,
    Lightbulb, CheckCircle, XCircle, Triangle, Diamond, Circle, Square,
    PenTool, Mic, MicOff, Hand, Play, ChevronDown, ExternalLink,
    BookMarked, StopCircle
} from 'lucide-react';
import api from '../../utils/api';
import { streamEduSyncSse } from '../../utils/edusyncStream';
import socket from '../../utils/socket';
import AuthContext from '../../context/AuthContext';
import { useAiVoice } from '../../hooks/useAiVoice';
import { edusyncToast } from '../../utils/edusyncToast';

import TeachingBoard from '../../components/edusync/TeachingBoard';
import StudentControls from '../../components/edusync/StudentControls';
import ConceptRadar from '../../components/edusync/ConceptRadar';
import DoubtsChat from '../../components/edusync/DoubtsChat';
import StudentAnalyticsModal from '../../components/edusync/StudentAnalyticsModal';
import EduMarkdownRenderer from '../../components/edusync/EduMarkdownRenderer';

const MODE_META = {
    chatgpt: {
        id: 'chatgpt',
        label: 'ChatGPT Tutor',
        shortLabel: 'ChatGPT Style',
        badge: 'Adaptive Streaming Tutor',
        icon: MessageSquare,
        desc: 'Interactive explanations, math, plots, visual traces & verified citations'
    },
    live_teacher: {
        id: 'live_teacher',
        label: 'AI Teacher',
        shortLabel: 'AI Teacher',
        badge: 'Spoken Lesson & Barge-In',
        icon: Zap,
        desc: 'Step-by-step voice classroom walkthrough with live mid-speech interruption'
    },
    practice: {
        id: 'practice',
        label: 'Questions Mode',
        shortLabel: 'Questions',
        badge: 'Concept Primer + MCQs',
        icon: Target,
        desc: 'Targeted checkup questions with 3 hints, Socratic Q&A & misconception forensics'
    }
};

function normalizeClientMode(rawMode = 'chatgpt') {
    const m = String(rawMode || 'chatgpt').trim().toLowerCase();
    if (m === 'content' || m === 'gpt' || m === 'chatgpt') return 'chatgpt';
    if (m === 'questions' || m === 'questions_based' || m === 'practice') return 'practice';
    if (m === 'live_teacher' || m === 'teacher' || m === 'ai_teacher') return 'live_teacher';
    return 'chatgpt';
}

const KAHOOT_OPTION_THEMES = [
    { icon: Triangle, bg: 'bg-[#e21b3c]' },
    { icon: Diamond,  bg: 'bg-[#1368ce]' },
    { icon: Circle,   bg: 'bg-[#d89e00]' },
    { icon: Square,   bg: 'bg-[#26890c]' }
];

function LiveTeachingSession() {
    const { id: routeParamId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);

    const initialStreamReq = location.state?.streamRequest || null;
    const initialSessionObj = location.state?.session || null;

    const [activeSessionId, setActiveSessionId] = useState(
        routeParamId && routeParamId !== 'streaming' ? routeParamId : (initialSessionObj?.id || null)
    );
    const [session, setSession] = useState(initialSessionObj);
    const [curriculum, setCurriculum] = useState(
        location.state?.curriculum || initialSessionObj?.modeState?.live_teacher?.curriculum || initialSessionObj?.curriculum || null
    );

    const initialMode = normalizeClientMode(
        location.state?.initialMode ||
        initialStreamReq?.mode ||
        initialSessionObj?.selectedMode ||
        initialSessionObj?.mode ||
        'chatgpt'
    );
    const [activeViewMode, setActiveViewMode] = useState(initialMode);
    const [switchingMode, setSwitchingMode] = useState(false);
    const [modeMenuOpen, setModeMenuOpen] = useState(false);

    const [currentStageIndex, setCurrentStageIndex] = useState(location.state?.initialStageIndex || 0);
    const [loading, setLoading] = useState(Boolean(!initialSessionObj && !initialStreamReq && routeParamId !== 'streaming'));
    const [error, setError] = useState(null);

    // Optional group broadcast state
    const searchParams = new URLSearchParams(location.search);
    const initialPinParam = searchParams.get('broadcastPin') || location.state?.broadcastPin || null;
    const [broadcastPin, setBroadcastPin] = useState(initialPinParam);
    const [isBroadcasting, setIsBroadcasting] = useState(false);
    const [isStudentSynced, setIsStudentSynced] = useState(!!initialPinParam);
    const [hostTeacherName, setHostTeacherName] = useState(location.state?.hostTeacherName || 'Instructor');
    const [connectedStudentsCount, setConnectedStudentsCount] = useState(0);
    const [copiedPin, setCopiedPin] = useState(false);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);

    // Isolated ChatGPT Thread State
    const [tutorMessages, setTutorMessages] = useState(() => {
        if (initialSessionObj?.modeState?.chatgpt?.messages?.length > 0) {
            return initialSessionObj.modeState.chatgpt.messages;
        }
        if (routeParamId && routeParamId !== 'streaming') {
            try {
                const saved = sessionStorage.getItem(`edusync_tutor_${routeParamId}`);
                if (saved) return JSON.parse(saved);
            } catch (_) {}
        }
        return [];
    });
    const [tutorInput, setTutorInput] = useState('');
    const [tutorLoading, setTutorLoading] = useState(false);
    const [isStreamingActive, setIsStreamingActive] = useState(false);
    const tutorEndRef = useRef(null);
    const streamAbortRef = useRef(null);
    const completedInitialStreamRef = useRef(false);

    // Isolated Practice State
    const [practiceData, setPracticeData] = useState(() => {
        if (initialSessionObj?.modeState?.practice?.questions?.length > 0) {
            return initialSessionObj.modeState.practice;
        }
        return null;
    });
    const [activePracticeQIdx, setActivePracticeQIdx] = useState(0);
    const [practiceAnswers, setPracticeAnswers] = useState({});
    const [practiceHints, setPracticeHints] = useState({});
    const [socraticChats, setSocraticChats] = useState({});
    const [socraticInput, setSocraticInput] = useState('');
    const [socraticLoading, setSocraticLoading] = useState(false);

    // Barge-In ("Interrupt AI Teacher Mid-Speech") State
    const [interruptOpen, setInterruptOpen] = useState(false);
    const [interruptInput, setInterruptInput] = useState('');
    const [interruptLoading, setInterruptLoading] = useState(false);
    const [interruptResponse, setInterruptResponse] = useState(null);

    // Domain Intel, Grounding Citations & Telemetry
    const [domainAnalysis, setDomainAnalysis] = useState(initialSessionObj?.domainAnalysis || null);
    const [citations, setCitations] = useState(initialSessionObj?.citations || []);
    const [freePortals, setFreePortals] = useState(initialSessionObj?.freePortals || []);
    const [executionAudit, setExecutionAudit] = useState(initialSessionObj?.executionAudit || null);

    // Persist ChatGPT thread per resolved sessionId
    useEffect(() => {
        if (activeSessionId && tutorMessages.length > 0) {
            try {
                sessionStorage.setItem(`edusync_tutor_${activeSessionId}`, JSON.stringify(tutorMessages));
            } catch (_) {}
        }
    }, [activeSessionId, tutorMessages]);

    // Clean up any active SSE connection on unmount
    useEffect(() => {
        return () => {
            if (streamAbortRef.current) {
                streamAbortRef.current.abort();
            }
        };
    }, []);

    // Auto-advance & live teacher controls
    const [autoAdvance, setAutoAdvance] = useState(false);
    const autoAdvanceRef = useRef(false);
    autoAdvanceRef.current = autoAdvance;
    const goToStageRef = useRef(null);

    const [showAnalytics, setShowAnalytics] = useState(false);
    const [mcqResults, setMcqResults] = useState({});
    const [stageStartTime, setStageStartTime] = useState(Date.now());
    const [isMuted, setIsMuted] = useState(false);
    const [isReExplaining, setIsReExplaining] = useState(false);
    const [adaptiveReExplanation, setAdaptiveReExplanation] = useState(null);
    const [switchingUnit, setSwitchingUnit] = useState(false);

    const {
        isSpeaking,
        isPaused,
        speechRate,
        setSpeechRate,
        speak,
        pause,
        resume,
        stop,
        interrupt,
        setIsInterrupted,
        isListening,
        startListening,
        stopListening,
        setLanguage
    } = useAiVoice(session?.language || initialStreamReq?.language || 'en');

    useEffect(() => {
        const lang = session?.language || initialStreamReq?.language;
        if (lang && setLanguage) {
            setLanguage(lang);
        }
    }, [session?.language, initialStreamReq?.language, setLanguage]);

    // Hydrate state from an incoming ChatGPT live stream request immediately on mount
    useEffect(() => {
        if (!initialStreamReq || completedInitialStreamRef.current) return undefined;

        const controller = new AbortController();
        streamAbortRef.current = controller;

        const initialQText = location.state?.initialQuery || initialStreamReq.query || initialStreamReq.topic || 'Concept Study';
        const initialMsgId = `stream-${Date.now()}`;

        setError(null);
        setIsStreamingActive(true);
        setTutorLoading(true);
        setTutorMessages([
            { id: `${initialMsgId}-u`, role: 'user', text: initialQText, ts: Date.now() },
            { id: `${initialMsgId}-ai`, role: 'ai', text: '', streaming: true, ts: Date.now() }
        ]);

        streamEduSyncSse({
            endpoint: '/edusync/learn/stream',
            body: { ...initialStreamReq, mode: 'chatgpt' },
            signal: controller.signal,
            onMeta: (meta) => {
                if (meta.sessionId) {
                    setActiveSessionId(meta.sessionId);
                    if (window.location.pathname === '/edusync/session/streaming') {
                        window.history.replaceState(window.history.state, '', `/edusync/session/${meta.sessionId}`);
                    }
                }
                if (meta.domainAnalysis) setDomainAnalysis(meta.domainAnalysis);
                if (meta.citations) setCitations(meta.citations);
                if (meta.freePortals) setFreePortals(meta.freePortals);
                setSession(prev => ({
                    ...(prev || {}),
                    id: meta.sessionId || prev?.id,
                    topic: meta.topic || initialQText,
                    mode: 'chatgpt',
                    selectedMode: 'chatgpt',
                    language: initialStreamReq.language || 'en',
                    level: meta.domainAnalysis?.explanationLevel || initialStreamReq.level || 'intermediate',
                    domainAnalysis: meta.domainAnalysis,
                    domainProfile: meta.domainProfile,
                    studyPlan: initialStreamReq.studyPlan || prev?.studyPlan || null
                }));
            },
            onDelta: (delta) => {
                setTutorMessages(prev =>
                    prev.map(m => m.id === `${initialMsgId}-ai` ? { ...m, text: (m.text || '') + delta } : m)
                );
            },
            onDone: (done) => {
                completedInitialStreamRef.current = true;
                setIsStreamingActive(false);
                setTutorLoading(false);
                if (done?.sessionId) setActiveSessionId(done.sessionId);
                if (done?.domainAnalysis) setDomainAnalysis(done.domainAnalysis);
                if (done?.citations) setCitations(done.citations);
                if (done?.freePortals) setFreePortals(done.freePortals);
                if (done?.executionAudit) setExecutionAudit(done.executionAudit);

                setTutorMessages(prev =>
                    prev.map(m => m.id === `${initialMsgId}-ai`
                        ? {
                            ...m,
                            text: done?.answer || m.text,
                            streaming: false,
                            executionAudit: done?.executionAudit,
                            domainAnalysis: done?.domainAnalysis,
                            citations: done?.citations,
                            freePortals: done?.freePortals
                        }
                        : m
                    )
                );
                setSession(prev => ({
                    ...(prev || {}),
                    id: done?.sessionId || prev?.id,
                    topic: done?.topic || prev?.topic || initialQText,
                    mode: 'chatgpt',
                    selectedMode: 'chatgpt',
                    domainProfile: done?.domainProfile || prev?.domainProfile,
                    domainAnalysis: done?.domainAnalysis || prev?.domainAnalysis,
                    prerequisites: done?.knowledgeRadar || prev?.prerequisites,
                    modeState: {
                        ...(prev?.modeState || {}),
                        chatgpt: { answer: done?.answer, messages: done?.messages }
                    }
                }));
            },
            onError: (err) => {
                if (err?.name === 'AbortError') return;
                setIsStreamingActive(false);
                setTutorLoading(false);
                setTutorMessages(prev =>
                    prev.map(m => m.id === `${initialMsgId}-ai`
                        ? {
                            ...m,
                            streaming: false,
                            failed: true,
                            text: m.text || `Could not complete response: ${err.message}. Try sending again below.`
                        }
                        : m
                    )
                );
            }
        }).catch((err) => {
            if (err?.name === 'AbortError') return;
            setIsStreamingActive(false);
            setTutorLoading(false);
        });

        return () => {
            controller.abort();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Fetch existing session if navigated directly by URL (without location.state)
    useEffect(() => {
        if (!session && !initialStreamReq && routeParamId && routeParamId !== 'streaming') {
            setLoading(true);
            api.get(`/edusync/session/${routeParamId}`)
                .then(res => {
                    const s = res.data?.session;
                    if (!s) throw new Error('Session not found');
                    setSession(s);
                    setActiveSessionId(s.id || routeParamId);
                    const loadedMode = normalizeClientMode(s.selectedMode || s.mode || 'chatgpt');
                    setActiveViewMode(loadedMode);

                    if (s.domainAnalysis) setDomainAnalysis(s.domainAnalysis);
                    if (s.citations) setCitations(s.citations);
                    if (s.freePortals) setFreePortals(s.freePortals);

                    if (loadedMode === 'live_teacher') {
                        const liveCur = s.modeState?.live_teacher?.curriculum || s.curriculum || null;
                        setCurriculum(liveCur);
                        setCurrentStageIndex(s.currentStageIndex || 0);
                    } else if (loadedMode === 'practice') {
                        const pState = s.modeState?.practice || null;
                        if (pState?.questions?.length) {
                            setPracticeData(pState);
                        } else if (s.curriculum) {
                            setCurriculum(s.curriculum);
                        }
                    } else if (loadedMode === 'chatgpt') {
                        const msgs = s.modeState?.chatgpt?.messages;
                        if (Array.isArray(msgs) && msgs.length > 0) {
                            setTutorMessages(msgs);
                        } else if (s.modeState?.chatgpt?.answer) {
                            setTutorMessages([
                                { role: 'user', text: s.topic, ts: Date.now() },
                                { role: 'ai', text: s.modeState.chatgpt.answer, citations: s.citations, freePortals: s.freePortals, ts: Date.now() }
                            ]);
                        }
                    }
                })
                .catch(err => setError(err.response?.data?.error || err.message || 'Failed to load session'))
                .finally(() => setLoading(false));
        }
    }, [routeParamId, session, initialStreamReq]);

    const stages = useMemo(() => curriculum?.stages || [], [curriculum]);
    const liveTeachingStages = stages;
    const currentStage = stages[currentStageIndex] || null;
    const topic = session?.topic || domainAnalysis?.topic || curriculum?.topic || initialStreamReq?.topic || 'Study Concept';
    const domainProfile = session?.domainProfile || curriculum?.domainProfile || {
        includeCode: Boolean(domainAnalysis?.includeCode),
        includeDiagram: Boolean(domainAnalysis?.visualStrategy?.needed),
        label: domainAnalysis ? `${domainAnalysis.domain} • ${domainAnalysis.subject}` : 'Adaptive Domain'
    };
    const isCoding = Boolean(domainProfile?.includeCode || domainAnalysis?.includeCode);
    const studyPlan = session?.studyPlan || curriculum?.studyPlan || null;

    // Practice questions derived strictly from isolated practice mode state (or legacy fallback stage)
    const practiceQuestions = useMemo(() => {
        if (practiceData?.questions?.length > 0) return practiceData.questions;
        return stages.find(s => s.id === 'practice')?.content?.questions || [];
    }, [practiceData, stages]);
    const practicePrimer = practiceData?.conceptPrimer || stages[0]?.content?.definition || stages[0]?.content?.overview || '';
    const currentQ = practiceQuestions[activePracticeQIdx] || practiceQuestions[0] || null;

    // Explicit User-Initiated Mode Switch (ZERO automatic navigation or background preloading)
    const switchModeExplicitly = async (rawTarget) => {
        const targetMode = normalizeClientMode(rawTarget);
        setModeMenuOpen(false);
        if (targetMode === activeViewMode) return;

        // Abort any ongoing stream if switching out of chatgpt
        if (streamAbortRef.current) {
            streamAbortRef.current.abort();
            setIsStreamingActive(false);
            setTutorLoading(false);
        }
        if (activeViewMode === 'live_teacher') {
            stop();
        }

        const cachedInSession = session?.modeState?.[targetMode];
        const hasLoadedTarget = targetMode === 'chatgpt'
            ? (tutorMessages.length > 0 || Boolean(cachedInSession?.answer))
            : targetMode === 'live_teacher'
            ? Boolean(curriculum?.stages?.length > 0 || cachedInSession?.curriculum?.stages?.length > 0)
            : Boolean(practiceData?.questions?.length > 0 || cachedInSession?.questions?.length > 0);

        if (hasLoadedTarget || !activeSessionId) {
            if (targetMode === 'live_teacher' && !curriculum && cachedInSession?.curriculum) {
                setCurriculum(cachedInSession.curriculum);
            }
            if (targetMode === 'practice' && !practiceData && cachedInSession?.questions) {
                setPracticeData(cachedInSession);
            }
            setActiveViewMode(targetMode);
            return;
        }

        setSwitchingMode(true);
        try {
            const res = await api.post('/edusync/mode/switch', {
                sessionId: activeSessionId,
                targetMode
            });
            if (!res.data?.success) throw new Error(res.data?.error || 'Could not switch mode');

            const d = res.data;
            if (d.domainAnalysis) setDomainAnalysis(d.domainAnalysis);
            if (d.citations) setCitations(d.citations);
            if (d.freePortals) setFreePortals(d.freePortals);
            if (d.executionAudit) setExecutionAudit(d.executionAudit);

            if (targetMode === 'live_teacher') {
                setCurriculum(d.curriculum || null);
                setCurrentStageIndex(0);
            } else if (targetMode === 'practice') {
                setPracticeData({
                    conceptPrimer: d.conceptPrimer || '',
                    questions: d.questions || []
                });
                setActivePracticeQIdx(0);
            } else if (targetMode === 'chatgpt') {
                const msgs = Array.isArray(d.messages) && d.messages.length > 0
                    ? d.messages
                    : [
                        { role: 'user', text: topic, ts: Date.now() },
                        { role: 'ai', text: d.answer || '', citations: d.citations, freePortals: d.freePortals, executionAudit: d.executionAudit, ts: Date.now() }
                    ];
                setTutorMessages(msgs);
            }

            setSession(prev => ({
                ...(prev || {}),
                selectedMode: targetMode,
                mode: targetMode,
                modeState: {
                    ...(prev?.modeState || {}),
                    [targetMode]: targetMode === 'live_teacher'
                        ? { curriculum: d.curriculum }
                        : targetMode === 'practice'
                        ? { conceptPrimer: d.conceptPrimer, questions: d.questions }
                        : { answer: d.answer, messages: d.messages }
                }
            }));
            setActiveViewMode(targetMode);
            edusyncToast.success(`Switched strictly to ${MODE_META[targetMode].label}`);
        } catch (err) {
            edusyncToast.error(err.response?.data?.error || err.message || 'Mode switch failed');
        } finally {
            setSwitchingMode(false);
        }
    };

    // Auto-narrate current stage ONLY in AI Teacher mode
    useEffect(() => {
        if (!currentStage || isMuted || activeViewMode !== 'live_teacher' || interruptOpen) return;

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
        }, 450);

        return () => {
            clearTimeout(t);
            stop();
        };
    }, [currentStageIndex, curriculum, isMuted, activeViewMode, stages.length, speak, stop, currentStage, interruptOpen]);

    // Persist progress helper
    const persistStageProgress = useCallback(async (stageIndex, extra = {}) => {
        if (!activeSessionId) return;
        const timeSpentSeconds = Math.round((Date.now() - stageStartTime) / 1000);
        try {
            await api.post(`/edusync/session/${activeSessionId}/progress`, {
                stageIndex,
                completed: true,
                timeSpentSeconds,
                ...extra
            });
        } catch (_) {}
    }, [activeSessionId, stageStartTime]);

    useEffect(() => {
        setStageStartTime(Date.now());
    }, [currentStageIndex]);

    const goToStage = useCallback(async (targetIndex) => {
        if (targetIndex < 0 || targetIndex >= stages.length) return;
        stop();
        setInterruptOpen(false);
        setInterruptResponse(null);

        if (isBroadcasting && broadcastPin && socket.connected) {
            socket.emit('edusync_stage_change', {
                pin: broadcastPin,
                stageIndex: targetIndex
            });
        }

        await persistStageProgress(currentStageIndex);
        setCurrentStageIndex(targetIndex);
        setAdaptiveReExplanation(null);

        if (targetIndex === stages.length - 1) {
            setTimeout(() => edusyncToast.conceptMastered(`Finished stages for ${topic}!`), 700);
        }
    }, [currentStageIndex, stages.length, topic, stop, persistStageProgress, isBroadcasting, broadcastPin]);

    goToStageRef.current = goToStage;
    const handleNextStage = useCallback(() => goToStage(currentStageIndex + 1), [goToStage, currentStageIndex]);
    const handlePrevStage = useCallback(() => goToStage(currentStageIndex - 1), [goToStage, currentStageIndex]);

    // Study plan syllabus unit jump (scoped strictly to current activeViewMode)
    const handleStartStudyUnit = async (unitTitle) => {
        if (!unitTitle || switchingUnit) return;
        if (activeViewMode === 'chatgpt') {
            navigate('/edusync/session/streaming', {
                state: {
                    initialMode: 'chatgpt',
                    initialQuery: unitTitle,
                    streamRequest: {
                        query: unitTitle,
                        topic: unitTitle,
                        materialId: session?.materialId || null,
                        studyPlan,
                        mode: 'chatgpt',
                        language: session?.language || 'en',
                        level: session?.level || 'intermediate'
                    }
                }
            });
            return;
        }
        setSwitchingUnit(true);
        stop();
        try {
            const res = await api.post('/edusync/learn', {
                query: unitTitle,
                topic: unitTitle,
                materialId: session?.materialId || null,
                studyPlan,
                mode: activeViewMode,
                language: session?.language || 'en',
                level: session?.level || 'intermediate'
            });
            if (res.data?.success && res.data?.sessionId) {
                navigate(`/edusync/session/${res.data.sessionId}`, {
                    state: {
                        initialMode: activeViewMode,
                        session: {
                            id: res.data.sessionId,
                            topic: res.data.topic,
                            mode: res.data.mode,
                            selectedMode: res.data.selectedMode || activeViewMode,
                            language: res.data.language,
                            level: res.data.level,
                            domainAnalysis: res.data.domainAnalysis,
                            domainProfile: res.data.domainProfile,
                            studyPlan: res.data.studyPlan,
                            prerequisites: res.data.knowledgeRadar,
                            curriculum: res.data.curriculum
                        },
                        curriculum: res.data.curriculum
                    }
                });
                edusyncToast.stageUnlocked(`Started unit: ${unitTitle}`);
            }
        } catch (_) {
            edusyncToast.error('Could not launch selected unit.');
        } finally {
            setSwitchingUnit(false);
        }
    };

    // Barge-In Handler
    const handleTriggerInterrupt = useCallback(() => {
        interrupt();
        setInterruptOpen(true);
        setInterruptResponse(null);
    }, [interrupt]);

    const submitInterruptQuestion = async (spokenOrTypedText) => {
        const text = (spokenOrTypedText || interruptInput).trim();
        if (!text || interruptLoading) return;
        setInterruptInput('');
        setInterruptLoading(true);
        try {
            const res = await api.post('/edusync/doubt', {
                sessionId: activeSessionId,
                topic,
                doubt: text,
                stageIndex: currentStageIndex,
                mode: 'live_teacher',
                interrupted: true
            });
            const resolution = res.data?.resolution || res.data;
            setInterruptResponse({
                doubt: text,
                answer: resolution?.answer || 'Let me clarify that point directly.',
                spokenAnswer: resolution?.spokenAnswer
            });
            if (resolution?.spokenAnswer && !isMuted) {
                speak(resolution.spokenAnswer);
            }
        } catch (_) {
            setInterruptResponse({
                doubt: text,
                answer: 'Could not reach the tutor service right now — please try asking again.'
            });
        } finally {
            setInterruptLoading(false);
        }
    };

    const handleResumeAfterInterrupt = () => {
        stop();
        setInterruptOpen(false);
        setIsInterrupted(false);
        if (!isMuted && currentStage?.voiceNarration) {
            setTimeout(() => speak(currentStage.voiceNarration), 200);
        }
    };

    const handleCancelStream = () => {
        if (streamAbortRef.current) {
            streamAbortRef.current.abort();
        }
        setIsStreamingActive(false);
        setTutorLoading(false);
        setTutorMessages(prev => prev.map(m => m.streaming ? { ...m, streaming: false } : m));
    };

    // Live Streaming Follow-Up Question in ChatGPT Mode (preserves input on error!)
    const sendTutorQuestion = async (customPrompt) => {
        const rawText = typeof customPrompt === 'string' ? customPrompt : tutorInput;
        if (!rawText.trim() || tutorLoading || isStreamingActive) return;

        if (streamAbortRef.current) {
            streamAbortRef.current.abort();
        }
        const controller = new AbortController();
        streamAbortRef.current = controller;

        const turnId = `turn-${Date.now()}`;
        const draftToPreserve = rawText;

        setTutorMessages(prev => [
            ...prev,
            { id: `${turnId}-u`, role: 'user', text: rawText, ts: Date.now() },
            { id: `${turnId}-ai`, role: 'ai', text: '', streaming: true, ts: Date.now() }
        ]);
        if (typeof customPrompt !== 'string') {
            setTutorInput('');
        }
        setTutorLoading(true);
        setIsStreamingActive(true);

        if (isStudentSynced && broadcastPin && socket.connected) {
            socket.emit('edusync_broadcast_doubt', {
                pin: broadcastPin,
                studentName: user?.username || 'Student',
                doubt: rawText,
                stageIndex: currentStageIndex
            });
        }

        setTimeout(() => tutorEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

        try {
            await streamEduSyncSse({
                endpoint: '/edusync/doubt/stream',
                body: {
                    sessionId: activeSessionId,
                    topic,
                    doubt: rawText,
                    stageIndex: currentStageIndex,
                    mode: 'chatgpt'
                },
                signal: controller.signal,
                onMeta: (meta) => {
                    if (meta?.domainAnalysis) setDomainAnalysis(meta.domainAnalysis);
                    if (meta?.citations?.length) setCitations(meta.citations);
                    if (meta?.freePortals?.length) setFreePortals(meta.freePortals);
                },
                onDelta: (delta) => {
                    setTutorMessages(prev =>
                        prev.map(m => m.id === `${turnId}-ai` ? { ...m, text: (m.text || '') + delta } : m)
                    );
                },
                onDone: (done) => {
                    setIsStreamingActive(false);
                    setTutorLoading(false);
                    if (done?.executionAudit) setExecutionAudit(done.executionAudit);
                    if (done?.citations?.length) setCitations(done.citations);
                    if (done?.freePortals?.length) setFreePortals(done.freePortals);
                    setTutorMessages(prev =>
                        prev.map(m => m.id === `${turnId}-ai`
                            ? {
                                ...m,
                                text: done?.answer || m.text,
                                streaming: false,
                                executionAudit: done?.executionAudit,
                                domainAnalysis: done?.domainAnalysis,
                                citations: done?.citations,
                                freePortals: done?.freePortals
                            }
                            : m
                        )
                    );
                    setTimeout(() => tutorEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
                },
                onError: (err) => {
                    throw err;
                }
            });
        } catch (err) {
            if (err?.name === 'AbortError') return;
            // Preserve user's typed question if request fails!
            if (typeof customPrompt !== 'string') {
                setTutorInput(draftToPreserve);
            }
            setTutorMessages(prev =>
                prev.map(m => m.id === `${turnId}-ai`
                    ? { ...m, streaming: false, failed: true, text: `Request failed (${err.message || 'network issue'}) — your input was restored below so you can resend cleanly.` }
                    : m
                )
            );
        } finally {
            setIsStreamingActive(false);
            setTutorLoading(false);
        }
    };

    // Practice Checkup Handlers (strictly scoped to practice mode)
    const handlePracticeRequestHint = (qIdx) => {
        setPracticeHints(prev => ({
            ...prev,
            [qIdx]: Math.min(3, (prev[qIdx] || 0) + 1)
        }));
    };

    const handlePracticeSelectAnswer = async (qIdx, optIdx, question, totalQuestionsCount) => {
        if (practiceAnswers[qIdx] !== undefined) return;
        const nextAnswers = { ...practiceAnswers, [qIdx]: optIdx };
        setPracticeAnswers(nextAnswers);

        const isCorrect = optIdx === question.correctIndex;
        const selectedText = question.options?.[optIdx] || `Option ${optIdx + 1}`;
        const correctText = question.options?.[question.correctIndex] || `Option ${question.correctIndex + 1}`;

        let initialGuidance = isCorrect
            ? `**Spot on! That is right.**\n\n**Why:** ${question.explanation || `You applied the concept in ${topic} accurately.`}`
            : `**Good attempt!** You selected *"${selectedText}"*, whereas the accurate option is *"${correctText}"*.\n\n**Explanation:** ${question.explanation || ''}`;

        if (!isCorrect) {
            try {
                const diagRes = await api.post('/edusync/diagnose-misconception', {
                    topic,
                    questionObj: question,
                    selectedIndex: optIdx,
                    correctIndex: question.correctIndex,
                    sessionId: activeSessionId
                });
                const diag = diagRes.data?.diagnosis;
                if (diag?.misconception) {
                    initialGuidance += `\n\n**Misconception Detected:** ${diag.misconception}\n**Tutor Tip:** ${diag.reTeachingAdvice}`;
                    edusyncToast.misconceptionDiagnosed(diag.misconception);
                }
            } catch (_) {}
        }

        setSocraticChats(prev => ({
            ...prev,
            [qIdx]: [{ role: 'ai', text: initialGuidance, ts: Date.now() }]
        }));

        const answeredCount = Object.keys(nextAnswers).length;
        if (totalQuestionsCount > 0 && answeredCount >= totalQuestionsCount) {
            const correctTotal = practiceQuestions.filter((pq, i) => nextAnswers[i] === pq.correctIndex).length;
            const pctScore = Math.round((correctTotal / totalQuestionsCount) * 100);
            setMcqResults({ correctCount: correctTotal, total: totalQuestionsCount, score: pctScore });
            await persistStageProgress(Math.max(0, stages.length - 1), { score: pctScore, completed: true });
        }
    };

    const sendSocraticDoubt = async (qIdx, question) => {
        const text = socraticInput;
        if (!text.trim() || socraticLoading) return;
        const preservedDraft = text;
        setSocraticChats(prev => ({
            ...prev,
            [qIdx]: [...(prev[qIdx] || []), { role: 'user', text, ts: Date.now() }]
        }));
        setSocraticInput('');
        setSocraticLoading(true);

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId: activeSessionId,
                topic,
                doubt: `Regarding practice question "${question.question}": ${text}`,
                stageIndex: currentStageIndex,
                mode: 'practice'
            });
            const answer = res.data?.resolution?.answer || res.data?.answer || 'Let us examine that option carefully.';
            setSocraticChats(prev => ({
                ...prev,
                [qIdx]: [...(prev[qIdx] || []), { role: 'ai', text: answer, ts: Date.now() }]
            }));
        } catch (_) {
            setSocraticInput(preservedDraft);
            setSocraticChats(prev => ({
                ...prev,
                [qIdx]: [...(prev[qIdx] || []), { role: 'ai', text: 'Connection issue — your draft was restored so you can resend.', ts: Date.now() }]
            }));
        } finally {
            setSocraticLoading(false);
        }
    };

    // Socket broadcast sync
    useEffect(() => {
        if (!isStudentSynced && !isBroadcasting) return;
        if (!socket.connected) socket.connect();

        const handleStageSync = ({ stageIndex }) => {
            if (isStudentSynced && typeof stageIndex === 'number') {
                setCurrentStageIndex(stageIndex);
                setAdaptiveReExplanation(null);
            }
        };
        const handleStudentJoined = ({ studentName, totalStudents }) => {
            if (isBroadcasting) {
                setConnectedStudentsCount(totalStudents);
                edusyncToast.stageUnlocked(`${studentName} joined your live screen`);
            }
        };
        const handleDoubtAlert = ({ studentName, doubt, stageIndex }) => {
            if (isBroadcasting) {
                edusyncToast.doubtAnswered(`${studentName} asked at Stage ${stageIndex + 1}: "${doubt}"`);
            }
        };

        socket.on('edusync_stage_synced', handleStageSync);
        socket.on('edusync_student_joined', handleStudentJoined);
        socket.on('edusync_student_doubt_alert', handleDoubtAlert);

        return () => {
            socket.off('edusync_stage_synced', handleStageSync);
            socket.off('edusync_student_joined', handleStudentJoined);
            socket.off('edusync_student_doubt_alert', handleDoubtAlert);
        };
    }, [isStudentSynced, isBroadcasting]);

    const handleStartBroadcast = () => {
        if (!activeSessionId) {
            edusyncToast.doubtFailed('Session is still saving — try sharing screen in a moment.');
            return;
        }
        if (!socket.connected) socket.connect();
        socket.emit('edusync_create_broadcast', {
            sessionId: activeSessionId,
            topic,
            stageIndex: currentStageIndex,
            teacherName: user?.username || 'Host'
        }, (res) => {
            if (res?.success) {
                setBroadcastPin(res.pin);
                setIsBroadcasting(true);
                edusyncToast.conceptMastered(`Broadcast Live! PIN: ${res.pin}`);
            } else {
                edusyncToast.doubtFailed(res?.error || 'Could not start broadcast');
            }
        });
    };

    const handleEndBroadcast = () => {
        if (broadcastPin && socket.connected) {
            socket.emit('edusync_end_broadcast', { pin: broadcastPin });
        }
        setIsBroadcasting(false);
        setBroadcastPin(null);
        edusyncToast.success('Broadcast ended.');
    };

    const handleCopyPin = () => {
        if (!broadcastPin) return;
        navigator.clipboard.writeText(broadcastPin);
        setCopiedPin(true);
        setTimeout(() => setCopiedPin(false), 2000);
    };

    // Export Markdown Notes cleanly for ANY active mode
    const handleExportStudyGuide = useCallback(() => {
        let md = `# ${topic} — EduSync Study Notes (${MODE_META[activeViewMode]?.label || activeViewMode})\n\n`;
        if (domainAnalysis) {
            md += `**Domain:** ${domainAnalysis.domain} | **Subject:** ${domainAnalysis.subject} | **Level:** ${domainAnalysis.explanationLevel}\n\n---\n\n`;
        }

        if (activeViewMode === 'chatgpt') {
            tutorMessages.forEach((m) => {
                md += m.role === 'user' ? `## Student Question\n${m.text}\n\n` : `## Tutor Explanation\n${m.text}\n\n---\n\n`;
            });
        } else if (activeViewMode === 'practice') {
            if (practicePrimer) md += `## Concept Primer\n${practicePrimer}\n\n`;
            practiceQuestions.forEach((q, idx) => {
                md += `### Question ${idx + 1}: ${q.question}\n`;
                (q.options || []).forEach((o, oIdx) => {
                    md += `- ${oIdx === q.correctIndex ? '**[Correct]** ' : ''}${o}\n`;
                });
                if (q.explanation) md += `\n*Explanation:* ${q.explanation}\n\n`;
            });
        } else if (stages.length > 0) {
            stages.forEach((st, idx) => {
                md += `## Stage ${idx + 1}: ${st.title}\n\n`;
                if (st.voiceNarration) md += `> ${st.voiceNarration}\n\n`;
                if (Array.isArray(st.content?.notePoints)) {
                    md += `### Key Note Points\n${st.content.notePoints.map(n => `- ${n}`).join('\n')}\n\n`;
                }
                if (st.content?.mermaidCode) {
                    md += `\`\`\`mermaid\n${st.content.mermaidCode}\n\`\`\`\n\n`;
                }
            });
        }

        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${topic.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_study_notes.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        edusyncToast.success('Study Notes exported!');
    }, [activeViewMode, tutorMessages, practicePrimer, practiceQuestions, stages, topic, domainAnalysis]);

    // Safe Keyboard Shortcuts (NEVER silently switch between modes on 1/2/3!)
    useEffect(() => {
        const handleKeyDown = (e) => {
            const tag = e.target.tagName.toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;

            if (activeViewMode === 'live_teacher') {
                if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
                    e.preventDefault();
                    handleNextStage();
                } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'h') {
                    e.preventDefault();
                    handlePrevStage();
                } else if (e.key === ' ') {
                    e.preventDefault();
                    if (isSpeaking && !isPaused) pause();
                    else if (isPaused) resume();
                    else if (currentStage?.voiceNarration && !isMuted) speak(currentStage.voiceNarration);
                } else if (e.key.toLowerCase() === 'i') {
                    e.preventDefault();
                    handleTriggerInterrupt();
                } else if (e.key.toLowerCase() === 'm') {
                    e.preventDefault();
                    setIsMuted(m => !m);
                    if (isSpeaking) stop();
                }
            }

            if (e.key.toLowerCase() === 'e') {
                e.preventDefault();
                handleExportStudyGuide();
            } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
                e.preventDefault();
                setShowShortcutsModal(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleNextStage, handlePrevStage, isSpeaking, isPaused, pause, resume, speak, stop, isMuted, currentStage, handleTriggerInterrupt, activeViewMode, handleExportStudyGuide]);

    const handleReExplainMethod = async (method = 'simple') => {
        stop();
        if (method === 'same') {
            setAdaptiveReExplanation(null);
            if (currentStage?.voiceNarration && !isMuted) {
                setTimeout(() => speak(currentStage.voiceNarration), 200);
            }
            return;
        }
        setIsReExplaining(true);
        try {
            const res = await api.post('/edusync/re-explain', {
                sessionId: activeSessionId,
                stageIndex: currentStageIndex,
                stage: currentStage,
                topic,
                method,
                language: session?.language || 'en'
            });
            if (res.data?.success && res.data?.reExplanation) {
                const re = res.data.reExplanation;
                setAdaptiveReExplanation(re);
                edusyncToast.stageUnlocked(re.methodLabel || 'Fresh Tutor Angle');
                if (re.voiceNarration && !isMuted) {
                    setTimeout(() => speak(re.voiceNarration), 250);
                }
            }
        } catch (_) {}
        finally {
            setIsReExplaining(false);
        }
    };

    const handleMCQComplete = useCallback(async (results) => {
        setMcqResults(results);
        await persistStageProgress(currentStageIndex, { score: results.score, completed: true });
        if (results.score >= 60) {
            edusyncToast.conceptMastered(`Great checkup! Score: ${results.score}%`);
        }
    }, [currentStageIndex, persistStageProgress]);

    const handleFinishSession = () => {
        stop();
        setShowAnalytics(true);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-4">
                <div className="w-12 h-12 border-4 border-orange-200 border-t-[#ea580c] rounded-full animate-spin" />
                <p className="text-xs font-black uppercase tracking-wider text-slate-600">Loading your EduSync session...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="text-center bg-white border-2 border-slate-200 rounded-3xl p-8 shadow-md max-w-sm">
                    <AlertTriangle size={32} className="text-amber-600 mx-auto mb-3" />
                    <h2 className="text-[#0f172a] font-black text-lg mb-1">Session Unavailable</h2>
                    <p className="text-slate-500 text-xs font-semibold mb-6">{error}</p>
                    <button onClick={() => navigate('/edusync')} className="btn-kahoot-orange flex items-center justify-center gap-2 w-full py-3 text-xs">
                        <ArrowLeft size={16} className="text-white" /> Back to EduSync Hub
                    </button>
                </div>
            </div>
        );
    }

    const activeMeta = MODE_META[activeViewMode] || MODE_META.chatgpt;
    const ActiveModeIcon = activeMeta.icon;
    const isFinalStage = stages.length > 0 && currentStageIndex === stages.length - 1;

    // Contextual domain-aware quick follow-up suggestions (ZERO forced template strings)
    const contextualChips = isCoding
        ? [
            { text: `Give me a concrete step-by-step trace example`, icon: Triangle },
            { text: `Show clean annotated code with edge-case handling`, icon: Square },
            { text: `Analyze time and space complexity intuitively`, icon: Diamond },
            { text: `Explain this at a beginner level with an analogy`, icon: Sparkles }
        ]
        : [
            { text: `Give me a real-world worked example of this`, icon: Triangle },
            { text: `Break down the mathematical or quantitative basis`, icon: Diamond },
            { text: `What are common misconceptions about this topic?`, icon: Circle },
            { text: `Give me a deeper advanced explanation`, icon: Sparkles }
        ];

    return (
        <div className="min-h-screen bg-[#f4f2fb] text-[#0f172a]">
            {/* ── Strictly Mode-Isolated Header ── */}
            <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-slate-200 shadow-sm w-full">
                <div className="w-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 h-16">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
                        <button
                            onClick={() => { handleCancelStream(); stop(); navigate('/edusync'); }}
                            className="btn-kahoot-white w-9 h-9 sm:w-10 sm:h-10 p-0 flex items-center justify-center shrink-0"
                            title="Back to EduSync Hub"
                        >
                            <ArrowLeft size={18} className="text-slate-800" />
                        </button>
                        <div className="min-w-0 flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#ea580c] flex items-center justify-center shrink-0 border border-orange-200">
                                <BookOpen size={15} />
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-sm sm:text-base font-black text-slate-900 truncate max-w-[150px] sm:max-w-[280px]" title={topic}>
                                    {topic}
                                </h1>
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider hidden sm:block truncate max-w-[300px]">
                                    {activeViewMode === 'live_teacher' && stages.length > 0
                                        ? `${domainProfile.label} • Stage ${currentStageIndex + 1}/${stages.length}`
                                        : `${domainAnalysis?.domain || domainProfile.label}${domainAnalysis?.explanationLevel ? ` • ${domainAnalysis.explanationLevel}` : ''}`
                                    }
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Single Active Mode Badge + Explicit Opt-In Switch Menu */}
                    <div className="relative flex items-center gap-2 shrink-0">
                        <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-orange-50 border-2 border-orange-200 text-orange-950">
                            <ActiveModeIcon size={14} className="text-[#ea580c]" />
                            <span className="text-xs font-black uppercase tracking-wider">{activeMeta.label}</span>
                        </div>

                        <button
                            type="button"
                            disabled={switchingMode}
                            onClick={() => setModeMenuOpen(o => !o)}
                            className="btn-kahoot-white px-3 py-1.5 text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                            title="Switch teaching style"
                        >
                            {switchingMode ? <Loader2 size={13} className="animate-spin text-[#ea580c]" /> : null}
                            <span className="md:hidden">{activeMeta.shortLabel}</span>
                            <span className="hidden md:inline">Switch Mode</span>
                            <ChevronDown size={13} />
                        </button>

                        {modeMenuOpen && (
                            <div className="absolute right-0 top-12 w-72 bg-white rounded-2xl border-2 border-slate-200 shadow-xl p-2 z-50 space-y-1">
                                <p className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                                    Choose Teaching Mode
                                </p>
                                {Object.values(MODE_META).map((m) => {
                                    const Icon = m.icon;
                                    const isCurrent = activeViewMode === m.id;
                                    return (
                                        <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => switchModeExplicitly(m.id)}
                                            className={`w-full text-left p-2.5 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                                                isCurrent ? 'bg-orange-50 border border-orange-200' : 'hover:bg-slate-50'
                                            }`}
                                        >
                                            <Icon size={15} className={isCurrent ? 'text-[#ea580c] mt-0.5' : 'text-slate-600 mt-0.5'} />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-xs font-black text-slate-900">{m.label}</span>
                                                    {isCurrent && <span className="text-[9px] font-black uppercase text-[#ea580c]">Active</span>}
                                                </div>
                                                <p className="text-[11px] text-slate-500 font-medium leading-snug">{m.desc}</p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right Utility Controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {activeViewMode === 'live_teacher' && currentStage && (
                            <button
                                type="button"
                                onClick={() => navigate(`/edusync/whiteboard/${activeSessionId || 'session'}`, {
                                    state: { sessionId: activeSessionId, topic, stage: currentStage, stageTitle: currentStage?.title, pedagogy: currentStage?.pedagogy, session, curriculum }
                                })}
                                className="btn-kahoot-purple hidden lg:flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase tracking-wider"
                            >
                                <PenTool size={13} className="text-white" />
                                <span>Whiteboard</span>
                            </button>
                        )}

                        {isBroadcasting ? (
                            <div className="flex items-center gap-1.5 bg-red-50 border-2 border-red-200 px-2.5 py-1 rounded-xl">
                                <button onClick={handleCopyPin} className="font-mono font-black text-xs text-red-900 flex items-center gap-1 cursor-pointer">
                                    <span>PIN: {broadcastPin}</span>
                                    {copiedPin ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                </button>
                                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1"><Users size={11} /> {connectedStudentsCount}</span>
                                <button onClick={handleEndBroadcast} className="btn-kahoot-red px-2 py-0.5 text-[10px]">End</button>
                            </div>
                        ) : isStudentSynced ? (
                            <span className="text-[11px] font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl">
                                Synced: {hostTeacherName}
                            </span>
                        ) : activeViewMode === 'live_teacher' ? (
                            <button onClick={handleStartBroadcast} className="btn-kahoot-red hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase">
                                <Radio size={13} /> <span>Share Screen</span>
                            </button>
                        ) : null}

                        <button onClick={handleExportStudyGuide} className="btn-kahoot-white px-3 py-1.5 text-xs font-black uppercase flex items-center gap-1.5" title="Export Notes (E)">
                            <Download size={13} /> <span className="hidden xl:inline">Notes</span>
                        </button>
                        <button onClick={() => setShowShortcutsModal(true)} className="btn-kahoot-white w-9 h-9 p-0 flex items-center justify-center" title="Shortcuts (?)">
                            <HelpCircle size={15} />
                        </button>
                        <button onClick={handleFinishSession} className="btn-kahoot-gold px-3.5 py-1.5 text-xs font-black uppercase flex items-center gap-1.5">
                            <Trophy size={14} className="text-white" /> <span>Finish</span>
                        </button>
                    </div>
                </div>

                {/* Study Plan Unit Bar (When uploaded syllabus/notes contain multiple units) */}
                {studyPlan?.units?.length > 1 && (
                    <div className="bg-slate-50 border-t border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto">
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#ea580c] shrink-0">Study Plan:</span>
                        {studyPlan.units.map((u, idx) => {
                            const isCurrent = topic.toLowerCase().includes((u.title || '').toLowerCase()) || (u.title || '').toLowerCase().includes(topic.toLowerCase());
                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    disabled={switchingUnit}
                                    onClick={() => !isCurrent && handleStartStudyUnit(u.title)}
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-all cursor-pointer ${
                                        isCurrent
                                            ? 'bg-[#ea580c] text-white border-[#ea580c]'
                                            : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                                    }`}
                                >
                                    {u.unitNumber}. {u.title}
                                </button>
                            );
                        })}
                    </div>
                )}
            </header>

            {/* ── Main Content Layout (Strictly Renders ONLY Selected Mode) ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
                <div className={`flex gap-6 items-start ${activeViewMode !== 'live_teacher' ? 'justify-center' : ''}`}>

                    {activeViewMode === 'live_teacher' && (
                        <div className="hidden lg:block w-72 shrink-0 sticky top-20">
                            <ConceptRadar radar={session?.prerequisites} />
                        </div>
                    )}

                    <div className={`flex-1 min-w-0 space-y-5 ${activeViewMode !== 'live_teacher' ? 'max-w-4xl w-full mx-auto' : ''}`}>

                        {/* ══════════ MODE 1: CHATGPT TUTOR ══════════ */}
                        {activeViewMode === 'chatgpt' && (
                            <div className="space-y-5">
                                {/* Clean Conversation Feed */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-9 h-9 rounded-2xl bg-orange-100 text-[#ea580c] flex items-center justify-center">
                                                <Bot size={20} />
                                            </div>
                                            <div>
                                                <h2 className="text-sm sm:text-base font-black text-slate-900">{domainAnalysis?.topic || topic}</h2>
                                                {domainAnalysis?.domain && (
                                                    <p className="text-[11px] text-slate-500 font-semibold">
                                                        {domainAnalysis.domain}{domainAnalysis.subject ? ` • ${domainAnalysis.subject}` : ''}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        {isStreamingActive && (
                                            <button
                                                type="button"
                                                onClick={handleCancelStream}
                                                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <StopCircle size={14} /> Stop Generating
                                            </button>
                                        )}
                                    </div>

                                    {tutorMessages.length === 0 ? (
                                        <div className="py-10 text-center text-slate-400 text-sm font-semibold">
                                            Ask any question below to start learning.
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {tutorMessages.map((m, idx) => (
                                                <div
                                                    key={m.id || idx}
                                                    className={
                                                        m.role === 'user'
                                                            ? 'bg-[#ea580c] text-white rounded-2xl px-5 py-3.5 ml-6 sm:ml-14 shadow-xs'
                                                            : `rounded-2xl p-5 sm:p-6 border ${m.failed ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50/80 border-slate-200'}`
                                                    }
                                                >
                                                    {m.role === 'user' ? (
                                                        <pre className="whitespace-pre-wrap font-sans font-bold text-sm leading-relaxed">{m.text}</pre>
                                                    ) : !m.text && m.streaming ? (
                                                        <div className="flex items-center gap-2.5 text-xs font-bold text-[#ea580c]">
                                                            <Loader2 size={15} className="animate-spin" />
                                                            <span>Thinking through your question...</span>
                                                        </div>
                                                    ) : (
                                                        <EduMarkdownRenderer content={m.text} isStreaming={Boolean(m.streaming)} />
                                                    )}
                                                </div>
                                            ))}
                                            <div ref={tutorEndRef} />
                                        </div>
                                    )}

                                    {/* Contextual Follow-Up Chips (Only after first completed explanation) */}
                                    {!isStreamingActive && tutorMessages.length >= 2 && (
                                        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                                            {contextualChips.slice(0, 3).map((chip, idx) => {
                                                const ChipIcon = chip.icon;
                                                return (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        onClick={() => sendTutorQuestion(chip.text)}
                                                        disabled={tutorLoading || isStreamingActive}
                                                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-900 border border-slate-200 hover:border-orange-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                                                    >
                                                        <ChipIcon size={11} className="text-[#ea580c]" fill="currentColor" strokeWidth={0} />
                                                        <span>{chip.text}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Multiline Input Box */}
                                    <div className="flex items-end gap-2 pt-1">
                                        <textarea
                                            rows={2}
                                            value={tutorInput}
                                            onChange={e => setTutorInput(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter' && !e.shiftKey) {
                                                    e.preventDefault();
                                                    sendTutorQuestion();
                                                }
                                            }}
                                            placeholder={`Ask a follow-up question on ${topic}...`}
                                            className="flex-1 resize-y bg-slate-50 border-2 border-slate-200 focus:border-[#ea580c] rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => sendTutorQuestion()}
                                            disabled={tutorLoading || isStreamingActive || !tutorInput.trim()}
                                            className="btn-kahoot-green px-5 py-3.5 text-xs flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                                        >
                                            {tutorLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                                            <span>Send</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Trusted Study References & Interactive Tools */}
                                {(citations.length > 0 || freePortals.length > 0) && (
                                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
                                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-600">
                                            <BookMarked size={14} className="text-[#ea580c]" />
                                            <span>References & Learning Resources</span>
                                        </div>

                                        {citations.length > 0 && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {citations.map((c, idx) => (
                                                    <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <span className="text-[10px] font-black uppercase text-orange-700">{c.source}</span>
                                                            <p className="text-xs font-bold text-slate-900 truncate">{c.title}</p>
                                                        </div>
                                                        {c.url && (
                                                            <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-orange-700 hover:underline inline-flex items-center gap-1 shrink-0">
                                                                Open <ExternalLink size={11} />
                                                            </a>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {freePortals.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {freePortals.map((p, idx) => (
                                                    <a
                                                        key={idx}
                                                        href={p.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1"
                                                    >
                                                        <span>{p.name}</span>
                                                        <ExternalLink size={11} />
                                                    </a>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ══════════ ISOLATED MODE 2: QUESTIONS BASED STYLE ══════════ */}
                        {activeViewMode === 'practice' && (
                            <div className="space-y-6">
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ea580c]">
                                            <BookOpen size={16} /> <span>Concise Concept Primer: {topic}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => switchModeExplicitly('chatgpt')}
                                            className="text-xs font-black text-[#ea580c] hover:underline cursor-pointer"
                                        >
                                            Need a Deep Explanation? Switch to ChatGPT Tutor →
                                        </button>
                                    </div>
                                    <EduMarkdownRenderer content={practicePrimer || `Review core principles of ${topic} while solving the targeted questions below.`} />
                                </div>

                                {currentQ ? (
                                    <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                            <span className="text-xs font-black uppercase tracking-wider text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                                                Practice Question {activePracticeQIdx + 1} of {practiceQuestions.length}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handlePracticeRequestHint(activePracticeQIdx)}
                                                disabled={practiceAnswers[activePracticeQIdx] !== undefined || (practiceHints[activePracticeQIdx] || 0) >= 3}
                                                className="px-4 py-1.5 rounded-2xl text-xs font-black uppercase bg-amber-50 hover:bg-amber-100 text-amber-800 border-2 border-amber-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                                            >
                                                <Lightbulb size={13} />
                                                <span>Hint ({practiceHints[activePracticeQIdx] || 0}/3)</span>
                                            </button>
                                        </div>

                                        {(practiceHints[activePracticeQIdx] || 0) > 0 && (
                                            <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-200 space-y-2 text-xs">
                                                {(currentQ.hints || [
                                                    `Focus on the fundamental mechanism governing ${topic}.`,
                                                    `Eliminate choices that violate boundary or conservation rules.`,
                                                    currentQ.explanation?.split('.')[0] || 'Work from definitions first.'
                                                ]).slice(0, practiceHints[activePracticeQIdx]).map((h, i) => (
                                                    <div key={i} className="p-2 bg-white rounded-xl border border-amber-200 font-medium">{h}</div>
                                                ))}
                                            </div>
                                        )}

                                        <h3 className="text-base sm:text-lg font-black text-[#0f172a] leading-snug">{currentQ.question}</h3>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            {currentQ.options?.map((opt, optIdx) => {
                                                const isAnswered = practiceAnswers[activePracticeQIdx] !== undefined;
                                                const isSelected = practiceAnswers[activePracticeQIdx] === optIdx;
                                                const isCorrect = optIdx === currentQ.correctIndex;
                                                const theme = KAHOOT_OPTION_THEMES[optIdx % 4];
                                                const ShapeIcon = theme.icon;

                                                let btnClass = 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-900 hover:bg-slate-50 shadow-xs';
                                                if (isAnswered) {
                                                    if (isCorrect) btnClass = 'bg-emerald-600 border-2 border-emerald-700 text-white';
                                                    else if (isSelected) btnClass = 'bg-rose-600 border-2 border-rose-700 text-white';
                                                    else btnClass = 'bg-slate-100 border-2 border-slate-200 text-slate-400 opacity-45';
                                                }

                                                return (
                                                    <button
                                                        key={optIdx}
                                                        disabled={isAnswered}
                                                        onClick={() => handlePracticeSelectAnswer(activePracticeQIdx, optIdx, currentQ, practiceQuestions.length)}
                                                        className={`px-4 py-3.5 rounded-2xl text-xs sm:text-sm font-black text-left transition-all flex items-center gap-3 cursor-pointer disabled:cursor-default ${btnClass}`}
                                                    >
                                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isAnswered ? 'bg-white/20 text-white' : `${theme.bg} text-white`}`}>
                                                            <ShapeIcon size={18} fill="currentColor" strokeWidth={0} />
                                                        </div>
                                                        <span className="flex-1">{opt}</span>
                                                        {isAnswered && isCorrect && <CheckCircle size={20} />}
                                                        {isAnswered && isSelected && !isCorrect && <XCircle size={20} />}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {practiceAnswers[activePracticeQIdx] !== undefined && (
                                            <div className="pt-4 border-t-2 border-slate-100 space-y-3">
                                                <div className="space-y-2 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                                    {(socraticChats[activePracticeQIdx] || []).map((msg, mIdx) => (
                                                        <div key={mIdx} className={`p-3 rounded-xl text-xs sm:text-sm ${msg.role === 'user' ? 'bg-[#ea580c] text-white ml-8 font-bold' : 'bg-white text-slate-800 mr-8 border border-slate-200'}`}>
                                                            <EduMarkdownRenderer content={msg.text} />
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="text"
                                                        value={socraticInput}
                                                        onChange={e => setSocraticInput(e.target.value)}
                                                        onKeyDown={e => e.key === 'Enter' && sendSocraticDoubt(activePracticeQIdx, currentQ)}
                                                        placeholder="Ask why an answer works..."
                                                        className="flex-1 bg-white border-2 border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-semibold"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => sendSocraticDoubt(activePracticeQIdx, currentQ)}
                                                        disabled={socraticLoading || !socraticInput.trim()}
                                                        className="btn-kahoot-orange px-5 py-2.5 text-xs flex items-center gap-1"
                                                    >
                                                        {socraticLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                                        <span>Ask</span>
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                                            <button disabled={activePracticeQIdx === 0} onClick={() => setActivePracticeQIdx(i => Math.max(0, i - 1))} className="btn-kahoot-white px-5 py-2.5 text-xs">Previous</button>
                                            <span className="text-xs font-bold text-slate-500">{Object.keys(practiceAnswers).length} / {practiceQuestions.length} Answered</span>
                                            {activePracticeQIdx >= practiceQuestions.length - 1 ? (
                                                <button onClick={handleFinishSession} className="btn-kahoot-gold px-6 py-2.5 text-xs flex items-center gap-1.5">
                                                    <Trophy size={14} /> <span>View Summary</span>
                                                </button>
                                            ) : (
                                                <button onClick={() => setActivePracticeQIdx(i => i + 1)} className="btn-kahoot-orange px-6 py-2.5 text-xs flex items-center gap-1">
                                                    <span>Next</span> <ArrowRight size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-8 bg-white rounded-3xl border-2 border-slate-200 text-center text-slate-500 text-sm font-bold">
                                        {switchingMode ? 'Generating targeted practice questions...' : 'No practice questions loaded yet.'}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ══════════ ISOLATED MODE 3: AI TEACHER STYLE (WITH LIVE MID-SPEECH BARGE-IN) ══════════ */}
                        {activeViewMode === 'live_teacher' && (
                            <>
                                {/* Live Mid-Speech Interruption Bar */}
                                <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-slate-900 text-white rounded-3xl p-4 sm:p-5 border-2 border-indigo-700/60 shadow-md space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${isSpeaking ? 'bg-emerald-500 animate-pulse' : interruptOpen ? 'bg-amber-500' : 'bg-indigo-600'}`}>
                                                {interruptOpen ? <Hand size={18} /> : <Mic size={18} />}
                                            </div>
                                            <div>
                                                <p className="text-xs font-black uppercase tracking-wider text-indigo-200">
                                                    {isSpeaking ? 'AI Teacher Speaking Live...' : interruptOpen ? 'Paused For Your Question' : 'AI Personal Teacher'}
                                                </p>
                                                <p className="text-xs text-slate-200 font-medium">
                                                    {interruptOpen
                                                        ? 'Ask anything right now by mic or text — then resume cleanly where we paused.'
                                                        : 'Confused about something right now? Interrupt me anytime (or press "I")!'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {!interruptOpen ? (
                                                <button
                                                    type="button"
                                                    onClick={handleTriggerInterrupt}
                                                    className="px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm"
                                                >
                                                    <Hand size={14} />
                                                    <span>Interrupt & Ask Tutor</span>
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={handleResumeAfterInterrupt}
                                                    className="px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                                >
                                                    <Play size={14} />
                                                    <span>Resume Lesson</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {interruptOpen && (
                                        <div className="bg-white text-slate-900 rounded-2xl p-4 space-y-3">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (isListening) {
                                                            stopListening();
                                                        } else {
                                                            startListening((transcript) => {
                                                                setInterruptInput(transcript);
                                                                submitInterruptQuestion(transcript);
                                                            });
                                                        }
                                                    }}
                                                    className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer ${
                                                        isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-indigo-100 text-indigo-900 hover:bg-indigo-200'
                                                    }`}
                                                >
                                                    {isListening ? <><MicOff size={14} /> Listening...</> : <><Mic size={14} /> Speak Doubt</>}
                                                </button>
                                                <input
                                                    type="text"
                                                    value={interruptInput}
                                                    onChange={e => setInterruptInput(e.target.value)}
                                                    onKeyDown={e => e.key === 'Enter' && submitInterruptQuestion()}
                                                    placeholder="Type your interruption question..."
                                                    className="flex-1 bg-slate-50 border-2 border-slate-200 focus:border-[#ea580c] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold focus:outline-none"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={interruptLoading || !interruptInput.trim()}
                                                    onClick={() => submitInterruptQuestion()}
                                                    className="btn-edusync-gradient px-4 py-2 rounded-xl text-white text-xs font-black uppercase cursor-pointer disabled:opacity-40"
                                                >
                                                    {interruptLoading ? <Loader2 size={14} className="animate-spin" /> : 'Ask'}
                                                </button>
                                            </div>

                                            {interruptResponse && (
                                                <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2">
                                                    <p className="text-[11px] font-black uppercase text-[#ea580c]">Tutor Answer:</p>
                                                    <EduMarkdownRenderer content={interruptResponse.answer} />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {currentStage ? (
                                    <AnimatePresence mode="wait">
                                        <motion.div
                                            key={currentStageIndex}
                                            initial={{ opacity: 0, y: 12 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -12 }}
                                            transition={{ duration: 0.2 }}
                                            className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm"
                                        >
                                            <TeachingBoard
                                                stage={currentStage}
                                                sessionId={activeSessionId}
                                                topic={topic}
                                                domainProfile={domainProfile}
                                                adaptiveReExplanation={adaptiveReExplanation}
                                                onMCQComplete={handleMCQComplete}
                                            />
                                        </motion.div>
                                    </AnimatePresence>
                                ) : (
                                    <div className="p-8 bg-white rounded-3xl border-2 border-slate-200 text-center text-slate-500 text-sm font-bold">
                                        {switchingMode ? 'Preparing interactive AI Teacher stages...' : 'No stages available.'}
                                    </div>
                                )}

                                {stages.length > 0 && (
                                    <div className="flex items-center justify-between gap-3 pt-2">
                                        <button
                                            onClick={handlePrevStage}
                                            disabled={currentStageIndex === 0}
                                            className="btn-edusync-gradient flex items-center gap-2 px-6 py-3 text-white disabled:opacity-30 cursor-pointer"
                                        >
                                            <ArrowLeft size={15} /> Previous Stage
                                        </button>

                                        {isFinalStage ? (
                                            <button
                                                onClick={handleFinishSession}
                                                className="btn-edusync-gradient flex items-center gap-2 px-7 py-3 text-white cursor-pointer"
                                            >
                                                <Trophy size={16} className="text-white" /> Complete Lesson
                                            </button>
                                        ) : (
                                            <button
                                                onClick={handleNextStage}
                                                className="btn-edusync-gradient flex items-center gap-2 px-7 py-3 text-white cursor-pointer"
                                            >
                                                <span>Next Stage</span>
                                                <ArrowRight size={15} className="text-white" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {activeViewMode === 'live_teacher' && stages.length > 0 && (
                        <div className="hidden xl:block w-72 shrink-0 sticky top-20">
                            <StudentControls
                                stages={liveTeachingStages}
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
                                onReExplainMethod={handleReExplainMethod}
                                isReExplaining={isReExplaining}
                            />
                        </div>
                    )}
                </div>
            </div>

            {activeViewMode === 'live_teacher' && stages.length > 0 && (
                <div className="xl:hidden fixed bottom-6 left-4 right-4 z-30">
                    <StudentControls
                        stages={liveTeachingStages}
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
                        onReExplainMethod={handleReExplainMethod}
                        isReExplaining={isReExplaining}
                    />
                </div>
            )}

            {activeViewMode === 'live_teacher' && (
                <DoubtsChat
                    sessionId={activeSessionId}
                    currentStageIndex={currentStageIndex}
                    stageTitle={currentStage?.title}
                    mode="live_teacher"
                    onBeforeAsk={interrupt}
                    onDoubtResolved={(res) => {
                        if (res?.spokenAnswer && !isMuted) speak(res.spokenAnswer);
                    }}
                />
            )}

            <StudentAnalyticsModal
                isOpen={showAnalytics}
                onClose={() => { setShowAnalytics(false); navigate('/edusync'); }}
                session={session}
                mcqResults={mcqResults}
                topic={topic}
            />

            <AnimatePresence>
                {showShortcutsModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white rounded-3xl border-2 border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
                        >
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <Keyboard size={18} className="text-[#ea580c]" />
                                    <h3 className="text-sm font-black text-slate-900">EduSync Shortcuts</h3>
                                </div>
                                <button onClick={() => setShowShortcutsModal(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Next Stage (Teacher)</span><kbd className="font-mono font-bold">→ / L</kbd></div>
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Prev Stage (Teacher)</span><kbd className="font-mono font-bold">← / H</kbd></div>
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Play / Pause Voice</span><kbd className="font-mono font-bold">Space</kbd></div>
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Interrupt Tutor</span><kbd className="font-mono font-bold">I</kbd></div>
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Mute Audio</span><kbd className="font-mono font-bold">M</kbd></div>
                                <div className="flex justify-between p-2 rounded-xl bg-slate-50 border"><span>Export Notes</span><kbd className="font-mono font-bold">E</kbd></div>
                            </div>
                            <button onClick={() => setShowShortcutsModal(false)} className="btn-kahoot-orange w-full py-2.5 text-xs">Got It</button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default LiveTeachingSession;
