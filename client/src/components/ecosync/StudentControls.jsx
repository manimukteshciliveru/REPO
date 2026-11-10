import { useState, useRef, useEffect } from 'react';
import {
    Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Gauge,
    RefreshCw, ChevronDown, ChevronRight, Sparkles, Loader2, X,
    Triangle, Diamond, Circle, Square, Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * StudentControls — Production-grade Lecture Playback & Narration Dashboard.
 * Strictly used in Live Teaching mode.
 * Styled with authentic Kahoot tactile 3D buttons (Red, Blue, Yellow, Green, Purple).
 */

const RE_EXPLAIN_METHODS = [
    { id: 'same',    label: 'Replay Narration',       icon: Triangle, desc: 'Re-listen to current audio',           btnClass: 'btn-edusync-gradient' },
    { id: 'simple',  label: "Explain Like I'm 5",    icon: Diamond,  desc: 'Zero technical jargon, pure intuition', btnClass: 'btn-edusync-gradient' },
    { id: 'analogy', label: 'Real-World Analogy',     icon: Circle,   desc: 'Physical mechanical comparison',       btnClass: 'btn-edusync-gradient' },
    { id: 'visual',  label: 'Visual Blueprint',      icon: Square,   desc: 'Step-by-step spatial & diagram trace',  btnClass: 'btn-edusync-gradient' },
    { id: 'example', label: 'Worked Example',         icon: Sparkles, desc: 'Concrete numeric state dry-run',        btnClass: 'btn-edusync-gradient' },
];

function StudentControls({
    stages = [],
    currentStageIndex = 0,
    onGoToStage,
    isSpeaking = false,
    isPaused = false,
    isMuted = false,
    speechRate = 1.0,
    autoAdvance = false,
    onToggleAutoAdvance,
    onPlay,
    onPause,
    onResume,
    onStop,
    onToggleMute,
    onSpeedChange,
    onReExplain,
    onReExplainMethod,
    isReExplaining = false,
    className = ''
}) {
    const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];
    const [reExplainOpen, setReExplainOpen] = useState(false);
    const popoverRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (popoverRef.current && !popoverRef.current.contains(e.target)) {
                setReExplainOpen(false);
            }
        };
        if (reExplainOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [reExplainOpen]);

    const canGoPrev = currentStageIndex > 0;
    const canGoNext = currentStageIndex < stages.length - 1;
    const currentStage = stages[currentStageIndex];
    const progressPercent = stages.length > 1
        ? Math.round((currentStageIndex / (stages.length - 1)) * 100)
        : 0;

    return (
        <div className={`bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 rounded-3xl overflow-hidden shadow-md space-y-0 ${className}`}>
            {/* Top Progress Bar */}
            <div className="relative h-2.5 bg-slate-100">
                <motion.div
                    className="h-full bg-gradient-to-r from-orange-500 via-amber-500 to-[#ea580c]"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                />
            </div>

            <div className="p-5 space-y-4">
                {/* ── 1. STAGE PROGRESS & METRICS ROW ── */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-[#ea580c] bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full">
                            Stage {currentStageIndex + 1} of {stages.length}
                        </span>
                        <span className="text-[11px] font-black text-slate-500">
                            {progressPercent}% Complete
                        </span>
                    </div>

                    <h4 className="text-sm font-black text-slate-900 leading-snug line-clamp-2">
                        {currentStage?.title || `Stage ${currentStageIndex + 1}`}
                    </h4>
                </div>

                {/* ── 2. AUDIO TRANSPORT CONTROLS (KAHOOT CHUNKY 3D BUTTONS) ── */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border-2 border-slate-200 border-b-4 border-b-slate-300 flex items-center justify-center gap-3">
                    {/* Previous Stage */}
                    <button
                        type="button"
                        onClick={() => onGoToStage && onGoToStage(currentStageIndex - 1)}
                        disabled={!canGoPrev}
                        title="Previous stage (Left Arrow)"
                        className="btn-kahoot-white w-11 h-11 flex items-center justify-center shrink-0"
                    >
                        <SkipBack size={17} className="text-slate-700" />
                    </button>

                    {/* Master Play / Pause / Resume Button — Kahoot 3D Tactile */}
                    {isSpeaking && !isPaused ? (
                        <button
                            type="button"
                            onClick={onPause}
                            title="Pause narration (Space)"
                            className="btn-edusync-gradient w-14 h-14 flex items-center justify-center shrink-0 shadow-md"
                        >
                            <Pause size={22} className="fill-white text-white" />
                        </button>
                    ) : isPaused ? (
                        <button
                            type="button"
                            onClick={onResume}
                            title="Resume narration (Space)"
                            className="btn-edusync-gradient w-14 h-14 flex items-center justify-center shrink-0 shadow-md"
                        >
                            <Play size={22} className="fill-white text-white translate-x-0.5" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onPlay}
                            title="Play stage narration (Space)"
                            className="btn-edusync-gradient w-14 h-14 flex items-center justify-center shrink-0 shadow-md"
                        >
                            <Play size={22} className="fill-white text-white translate-x-0.5" />
                        </button>
                    )}

                    {/* Next Stage */}
                    <button
                        type="button"
                        onClick={() => onGoToStage && onGoToStage(currentStageIndex + 1)}
                        disabled={!canGoNext}
                        title="Next stage (Right Arrow)"
                        className="btn-kahoot-white w-11 h-11 flex items-center justify-center shrink-0"
                    >
                        <SkipForward size={17} className="text-slate-700" />
                    </button>

                    {/* Mute Toggle */}
                    <button
                        type="button"
                        onClick={onToggleMute}
                        title={isMuted ? 'Unmute voice (M)' : 'Mute voice (M)'}
                        className={`w-11 h-11 flex items-center justify-center shrink-0 ${
                            isMuted ? 'btn-kahoot-red' : 'btn-kahoot-white'
                        }`}
                    >
                        {isMuted ? <VolumeX size={17} className="text-white" /> : <Volume2 size={17} className="text-slate-700" />}
                    </button>
                </div>

                {/* ── 3. PLAYBACK SETTINGS (AUTO-ADVANCE & SPEED — KAHOOT 3D) ── */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                    {/* Auto-Advance Switch */}
                    <button
                        type="button"
                        onClick={() => onToggleAutoAdvance && onToggleAutoAdvance(!autoAdvance)}
                        className={`py-2 px-2.5 text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            autoAdvance ? 'btn-kahoot-green' : 'btn-kahoot-white'
                        }`}
                    >
                        <Zap size={13} className={autoAdvance ? 'text-white fill-white' : 'text-slate-600'} />
                        <span className={autoAdvance ? 'text-white' : 'text-slate-800'}>Auto-Advance</span>
                    </button>

                    {/* Speed Selector */}
                    <div className="flex items-center justify-center gap-1.5 bg-white border-2 border-slate-300 border-b-4 border-b-slate-400 rounded-2xl px-2.5 py-1.5 shadow-2xs">
                        <Gauge size={13} className="text-[#ea580c] shrink-0" />
                        <span className="text-[10px] font-black uppercase text-slate-500">Speed:</span>
                        <select
                            value={speechRate}
                            onChange={e => onSpeedChange && onSpeedChange(parseFloat(e.target.value))}
                            className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer pr-1"
                        >
                            {SPEED_OPTIONS.map(r => (
                                <option key={r} value={r}>
                                    {r}x
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* ── 4. RE-EXPLAIN PEDAGOGICAL DRAWER (KAHOOT 3D CHUNKY) ── */}
                <div className="relative pt-1" ref={popoverRef}>
                    <button
                        type="button"
                        onClick={() => setReExplainOpen(o => !o)}
                        disabled={isReExplaining}
                        className={`w-full py-2.5 px-3.5 text-xs flex items-center justify-between ${
                            reExplainOpen ? 'btn-edusync-gradient text-white' : 'btn-kahoot-white'
                        }`}
                    >
                        <div className="flex items-center gap-2">
                            {isReExplaining ? (
                                <Loader2 size={15} className="animate-spin text-[#ea580c]" />
                            ) : (
                                <RefreshCw size={15} className={reExplainOpen ? 'text-white' : 'text-[#ea580c]'} />
                            )}
                            <span className={reExplainOpen ? 'text-white' : 'text-slate-900'}>Re-Explain Concept</span>
                        </div>
                        <ChevronDown size={14} className={`transition-transform ${reExplainOpen ? 'rotate-180 text-white' : 'text-slate-500'}`} />
                    </button>

                    {/* Popover Menu — Authentic Kahoot 3D Buttons (Red, Blue, Yellow, Green, Purple) */}
                    <AnimatePresence>
                        {reExplainOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -8, scale: 0.95 }}
                                className="absolute bottom-full left-0 right-0 mb-2 bg-white border-2 border-slate-300 border-b-5 border-b-slate-400 rounded-3xl shadow-2xl p-3 z-50 space-y-2"
                            >
                                <div className="px-2 py-1 border-b border-slate-100 flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                        Choose Pedagogical Lens
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setReExplainOpen(false)}
                                        className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg cursor-pointer"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>

                                {RE_EXPLAIN_METHODS.map((m) => {
                                    const MethodIcon = m.icon;
                                    return (
                                        <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => {
                                                if (onReExplainMethod) {
                                                    onReExplainMethod(m.id);
                                                } else if (onReExplain) {
                                                    onReExplain();
                                                }
                                                setReExplainOpen(false);
                                            }}
                                            className={`${m.btnClass} w-full text-left p-3 flex items-center gap-3 text-white mb-2`}
                                        >
                                            <div className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0 shadow-xs">
                                                <MethodIcon size={16} fill="currentColor" strokeWidth={0} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-black text-white uppercase tracking-wider leading-tight">
                                                    {m.label}
                                                </p>
                                                <p className="text-[10px] text-white/90 font-medium leading-tight mt-0.5 truncate">
                                                    {m.desc}
                                                </p>
                                            </div>
                                            <ChevronRight size={15} className="text-white/80 shrink-0" />
                                        </button>
                                    );
                                })}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
}

export default StudentControls;
