import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Loader2, Trophy, RefreshCw, BookOpen } from 'lucide-react';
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
    const [currentStageIndex, setCurrentStageIndex] = useState(0);
    const [loading, setLoading] = useState(!location.state?.session);
    const [error, setError] = useState(null);

    // ── Analytics ──
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [mcqResults, setMcqResults] = useState({});
    const [stageStartTime, setStageStartTime] = useState(Date.now());
    const [isMuted, setIsMuted] = useState(false);

    // ── Voice ──
    const { isSpeaking, isPaused, speechRate, setSpeechRate, speak, pause, resume, stop } = useAiVoice();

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
                    setCurrentStageIndex(s.currentStageIndex || 0);
                })
                .catch(err => setError(err.message || 'Failed to load session'))
                .finally(() => setLoading(false));
        }
    }, [sessionId]);

    // ── Auto-narrate on stage change ──
    useEffect(() => {
        if (!currentStage || isMuted) return;

        // Small delay to let render settle
        const t = setTimeout(() => {
            const narration = currentStage.voiceNarration;
            if (narration) {
                speak(narration);
            }
        }, 500);

        return () => {
            clearTimeout(t);
            stop();
        };
    }, [currentStageIndex, curriculum, isMuted]);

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

        // If moving to summary, trigger mastery
        if (targetIndex === stages.length - 1) {
            setTimeout(() => ecosyncToast.conceptMastered(topic), 800);
        }
    }, [currentStageIndex, stages.length, topic, stop, persistStageProgress]);

    const handleNextStage = () => goToStage(currentStageIndex + 1);
    const handlePrevStage = () => goToStage(currentStageIndex - 1);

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
            <div className="min-h-screen bg-[#050b14] flex items-center justify-center">
                <div className="text-center">
                    <Loader2 size={32} className="animate-spin text-orange-400 mx-auto mb-4" />
                    <p className="text-slate-400 text-sm">Loading your classroom…</p>
                </div>
            </div>
        );
    }

    if (error || !curriculum) {
        return (
            <div className="min-h-screen bg-[#050b14] flex items-center justify-center p-6">
                <div className="text-center max-w-sm">
                    <div className="text-4xl mb-4">⚠️</div>
                    <h2 className="text-white font-bold mb-2">Classroom Unavailable</h2>
                    <p className="text-slate-400 text-sm mb-6">{error || 'Session data could not be loaded.'}</p>
                    <button
                        onClick={() => navigate('/edusync')}
                        className="flex items-center gap-2 mx-auto px-5 py-2.5 rounded-xl bg-orange-500 text-white font-semibold text-sm hover:bg-orange-600 transition-colors"
                    >
                        <ArrowLeft size={15} /> Back to EduSync Hub
                    </button>
                </div>
            </div>
        );
    }

    const isFinalStage = currentStageIndex === stages.length - 1;

    return (
        <div className="min-h-screen bg-[#050b14] text-white">
            {/* Ambient Glow */}
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-0 left-1/3 w-[500px] h-[200px] bg-orange-500/6 rounded-full blur-[100px]" />
            </div>

            {/* ── Top Bar ── */}
            <div className="sticky top-0 z-30 bg-[#0a0f1a]/90 backdrop-blur-md border-b border-slate-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-4 h-14">
                    <button
                        onClick={() => { stop(); navigate('/edusync'); }}
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    >
                        <ArrowLeft size={18} />
                    </button>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <BookOpen size={14} className="text-orange-400 shrink-0" />
                            <h1 className="text-sm font-bold text-white truncate">{topic}</h1>
                            <span className="hidden sm:inline text-xs text-slate-600">•</span>
                            <span className="hidden sm:inline text-xs text-slate-500">
                                Stage {currentStageIndex + 1}/{stages.length}
                            </span>
                        </div>
                    </div>

                    {/* Stage Progress dots */}
                    <div className="hidden sm:flex gap-1.5">
                        {stages.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => goToStage(i)}
                                className={`w-2 h-2 rounded-full transition-all ${
                                    i === currentStageIndex
                                        ? 'bg-orange-400 scale-125'
                                        : i < currentStageIndex
                                            ? 'bg-emerald-500/70'
                                            : 'bg-slate-700'
                                }`}
                            />
                        ))}
                    </div>

                    <button
                        onClick={handleFinishSession}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold hover:bg-amber-500/20 transition-colors"
                    >
                        <Trophy size={13} />
                        Finish
                    </button>
                </div>
            </div>

            {/* ── Main Layout ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
                <div className="flex gap-6 items-start">

                    {/* ── Left: Concept Radar (hidden on mobile) ── */}
                    <div className="hidden lg:block w-72 shrink-0 sticky top-20">
                        <ConceptRadar radar={session?.prerequisites} />
                    </div>

                    {/* ── Center: Teaching Board ── */}
                    <div className="flex-1 min-w-0 space-y-5">

                        {/* Stage Transition Animation */}
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={currentStageIndex}
                                initial={{ opacity: 0, x: 30 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -30 }}
                                transition={{ duration: 0.3, ease: 'easeOut' }}
                                className="bg-[#0a0f1a] rounded-2xl border border-slate-800 p-5 sm:p-7"
                            >
                                <TeachingBoard
                                    stage={currentStage}
                                    sessionId={sessionId}
                                    topic={topic}
                                    onMCQComplete={handleMCQComplete}
                                />
                            </motion.div>
                        </AnimatePresence>

                        {/* ── Navigation Footer ── */}
                        <div className="flex items-center justify-between gap-3">
                            <button
                                onClick={handlePrevStage}
                                disabled={currentStageIndex === 0}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-sm font-medium hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            >
                                ← Previous
                            </button>

                            {isFinalStage ? (
                                <button
                                    onClick={handleFinishSession}
                                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm transition-all shadow-lg shadow-amber-500/25"
                                >
                                    <Trophy size={15} /> Complete Session
                                </button>
                            ) : (
                                <button
                                    onClick={handleNextStage}
                                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm transition-all shadow-lg shadow-orange-500/25"
                                >
                                    Next Stage →
                                </button>
                            )}
                        </div>
                    </div>

                    {/* ── Right: Student Controls ── */}
                    <div className="hidden xl:block w-72 shrink-0 sticky top-20">
                        <StudentControls
                            stages={stages}
                            currentStageIndex={currentStageIndex}
                            onGoToStage={goToStage}
                            isSpeaking={isSpeaking}
                            isPaused={isPaused}
                            isMuted={isMuted}
                            speechRate={speechRate}
                            onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                            onPause={pause}
                            onResume={resume}
                            onStop={stop}
                            onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                            onSpeedChange={setSpeechRate}
                            onReExplain={handleReExplain}
                        />
                    </div>
                </div>
            </div>

            {/* ── Mobile Controls Bar ── */}
            <div className="xl:hidden fixed bottom-20 left-4 right-4 z-30">
                <StudentControls
                    stages={stages}
                    currentStageIndex={currentStageIndex}
                    onGoToStage={goToStage}
                    isSpeaking={isSpeaking}
                    isPaused={isPaused}
                    isMuted={isMuted}
                    speechRate={speechRate}
                    onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                    onPause={pause}
                    onResume={resume}
                    onStop={stop}
                    onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                    onSpeedChange={setSpeechRate}
                    onReExplain={handleReExplain}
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

