import { useState, useRef, useEffect } from 'react';
import {
    Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Gauge,
    RefreshCw, ChevronDown, Sparkles, Loader2, X, Layers, Compass, FileText, Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * StudentControls — Production-grade Lecture Playback & Narration Dashboard.
 * Strictly used in Live Teaching mode.
 * Styled with Kahoot tactile 3D buttons, clean spacing, and zero text overlap.
 */

const RE_EXPLAIN_METHODS = [
    { id: 'same',    label: 'Replay Narration',       icon: RefreshCw, desc: 'Re-listen to current audio' },
    { id: 'simple',  label: "Explain Like I'm 5",    icon: Sparkles,  desc: 'Zero technical jargon, pure intuition' },
    { id: 'analogy', label: 'Real-World Analogy',     icon: Layers,    desc: 'Physical mechanical comparison' },
    { id: 'visual',  label: 'Visual Blueprint',      icon: Compass,   desc: 'Step-by-step spatial & diagram trace' },
    { id: 'example', label: 'Worked Example',         icon: FileText,  desc: 'Concrete numeric state dry-run' },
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
        <div className={`bg-white border-2 border-slate-200 rounded-3xl overflow-hidden shadow-md space-y-0 ${className}`}>
            {/* Top Progress Bar */}
            <div className="relative h-2 bg-slate-100">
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
                <div className="p-3 bg-slate-50 rounded-2xl border-2 border-slate-200 flex items-center justify-center gap-3">
                    {/* Previous Stage */}
                    <button
                        type="button"
                        onClick={() => onGoToStage && onGoToStage(currentStageIndex - 1)}
                        disabled={!canGoPrev}
                        title="Previous stage (Left Arrow)"
                        className="w-10 h-10 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 border-2 border-slate-300 border-b-4 border-b-slate-400 active:translate-y-1 active:border-b-2 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                    >
                        <SkipBack size={16} />
                    </button>

                    {/* Master Play / Pause / Resume Button */}
                    {isSpeaking && !isPaused ? (
                        <button
                            type="button"
                            onClick={onPause}
                            title="Pause narration (Space)"
                            className="w-14 h-14 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white border-b-4 border-[#9a3412] active:translate-y-1 active:border-b-0 flex items-center justify-center transition-all cursor-pointer shadow-md"
                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                        >
                            <Pause size={22} className="fill-white" />
                        </button>
                    ) : isPaused ? (
                        <button
                            type="button"
                            onClick={onResume}
                            title="Resume narration (Space)"
                            className="w-14 h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white border-b-4 border-emerald-800 active:translate-y-1 active:border-b-0 flex items-center justify-center transition-all cursor-pointer shadow-md"
                            style={{ backgroundColor: '#059669', color: '#ffffff' }}
                        >
                            <Play size={22} className="fill-white translate-x-0.5" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onPlay}
                            title="Play stage narration (Space)"
                            className="w-14 h-14 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white border-b-4 border-[#9a3412] active:translate-y-1 active:border-b-0 flex items-center justify-center transition-all cursor-pointer shadow-md"
                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                        >
                            <Play size={22} className="fill-white translate-x-0.5" />
                        </button>
                    )}

                    {/* Next Stage */}
                    <button
                        type="button"
                        onClick={() => onGoToStage && onGoToStage(currentStageIndex + 1)}
                        disabled={!canGoNext}
                        title="Next stage (Right Arrow)"
                        className="w-10 h-10 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 border-2 border-slate-300 border-b-4 border-b-slate-400 active:translate-y-1 active:border-b-2 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                    >
                        <SkipForward size={16} />
                    </button>

                    {/* Mute Toggle */}
                    <button
                        type="button"
                        onClick={onToggleMute}
                        title={isMuted ? 'Unmute voice (M)' : 'Mute voice (M)'}
                        className={`w-10 h-10 rounded-2xl border-2 flex items-center justify-center transition-all cursor-pointer border-b-4 active:translate-y-1 active:border-b-2 ${
                            isMuted
                                ? 'bg-red-50 text-red-600 border-red-300 border-b-red-400'
                                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 border-b-slate-400'
                        }`}
                    >
                        {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                </div>

                {/* ── 3. PLAYBACK SETTINGS (AUTO-ADVANCE & SPEED) ── */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                    {/* Auto-Advance Switch */}
                    <button
                        type="button"
                        onClick={() => onToggleAutoAdvance && onToggleAutoAdvance(!autoAdvance)}
                        className={`py-2 px-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all border-2 border-b-4 active:translate-y-1 active:border-b-2 cursor-pointer ${
                            autoAdvance
                                ? 'bg-orange-50 border-[#ea580c] border-b-[#9a3412] text-[#ea580c]'
                                : 'bg-white border-slate-200 border-b-slate-300 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        <Zap size={13} className={autoAdvance ? 'text-[#ea580c] fill-[#ea580c]' : 'text-slate-400'} />
                        <span>Auto-Advance</span>
                    </button>

                    {/* Speed Selector */}
                    <div className="flex items-center justify-center gap-1 bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 rounded-2xl px-2.5 py-1.5">
                        <Gauge size={13} className="text-[#ea580c] shrink-0" />
                        <span className="text-[10px] font-bold text-slate-400">Speed:</span>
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

                {/* ── 4. RE-EXPLAIN PEDAGOGICAL DRAWER ── */}
                <div className="relative pt-1" ref={popoverRef}>
                    <button
                        type="button"
                        onClick={() => setReExplainOpen(o => !o)}
                        disabled={isReExplaining}
                        className={`w-full py-2.5 px-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-between transition-all cursor-pointer border-2 border-b-4 active:translate-y-1 active:border-b-2 ${
                            reExplainOpen
                                ? 'bg-[#ea580c] text-white border-[#ea580c] border-b-[#9a3412] shadow-sm'
                                : 'bg-slate-50 hover:bg-orange-50 text-slate-800 border-slate-200 border-b-slate-300 hover:border-orange-300 hover:border-b-orange-400'
                        }`}
                    >
                        <div className="flex items-center gap-2">
                            {isReExplaining ? (
                                <Loader2 size={15} className="animate-spin text-[#ea580c]" />
                            ) : (
                                <RefreshCw size={15} className={reExplainOpen ? 'text-white' : 'text-[#ea580c]'} />
                            )}
                            <span>Re-Explain Concept</span>
                        </div>
                        <ChevronDown size={14} className={`transition-transform ${reExplainOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Popover Menu */}
                    <AnimatePresence>
                        {reExplainOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -8, scale: 0.95 }}
                                className="absolute bottom-full left-0 right-0 mb-2 bg-white border-2 border-slate-200 rounded-3xl shadow-xl p-2 z-50 space-y-1"
                            >
                                <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                        Choose Pedagogical Lens
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setReExplainOpen(false)}
                                        className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg cursor-pointer"
                                    >
                                        <X size={12} />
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
                                            className="w-full text-left p-2.5 rounded-2xl hover:bg-orange-50 border-2 border-transparent hover:border-orange-200 hover:border-b-4 hover:border-b-orange-300 active:translate-y-0.5 transition-all flex items-start gap-2.5 group cursor-pointer bg-transparent"
                                        >
                                            <MethodIcon size={16} className="text-[#ea580c] shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-900 group-hover:text-[#ea580c] transition-colors leading-tight">
                                                    {m.label}
                                                </p>
                                                <p className="text-[10px] text-slate-500 font-semibold leading-tight mt-0.5 truncate">
                                                    {m.desc}
                                                </p>
                                            </div>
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
