import { useState, useRef, useEffect } from 'react';
import {
    Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Gauge,
    RefreshCw, ChevronUp, Sparkles, Loader2, X, Layers, Compass, FileText, Zap
} from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * StudentControls — Adaptive playback & navigation bar for the live classroom.
 * Includes: TTS play/pause/stop, speed selector, stage navigation, re-explain trigger.
 */

const RE_EXPLAIN_METHODS = [
    { id: 'same',    label: 'Replay Narration',       icon: RefreshCw, desc: 'Re-listen to current audio' },
    { id: 'simple',  label: "Explain Like I'm 5",    icon: Sparkles, desc: 'Zero technical jargon, pure intuition' },
    { id: 'analogy', label: 'Real-World Analogy',     icon: Layers, desc: 'Physical mechanical comparison' },
    { id: 'visual',  label: 'Visual Blueprint',      icon: Compass, desc: 'Step-by-step spatial & diagram trace' },
    { id: 'example', label: 'Worked Example',         icon: FileText, desc: 'Concrete numeric state dry-run' },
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
        <div className={`bg-white border-2 border-slate-200 rounded-3xl overflow-hidden shadow-md ${className}`}>
            {/* Progress Bar */}
            <div className="relative h-1.5 bg-slate-100">
                <motion.div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                />
            </div>

            <div className="p-4 sm:p-5 space-y-4">
                {/* Stage Info Row */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <Sparkles size={16} className="text-[#ea580c] shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[#0f172a] font-black text-sm truncate leading-tight">
                                {currentStage?.title || `Stage ${currentStageIndex + 1}`}
                            </p>
                            <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                                {currentStageIndex + 1} of {stages.length} • {progressPercent}% complete
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {/* Auto-Advance Toggle */}
                        <button
                            type="button"
                            onClick={() => onToggleAutoAdvance && onToggleAutoAdvance(!autoAdvance)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all border-2 cursor-pointer ${
                                autoAdvance
                                    ? 'bg-orange-50 border-[#ea580c] text-[#ea580c] shadow-2xs'
                                    : 'bg-white border-slate-200 text-slate-500 hover:text-slate-700'
                            }`}
                            title="Auto-advance to next stage after voice narration completes"
                        >
                            <Zap size={12} className={autoAdvance ? 'text-[#ea580c] fill-[#ea580c]' : 'text-slate-400'} />
                            <span className="hidden sm:inline text-[10px]">Auto-Advance</span>
                        </button>

                        {/* Speed Selector */}
                        <div className="flex items-center gap-1 bg-white border-2 border-slate-200 hover:border-orange-400 rounded-xl px-2 py-1 shrink-0 shadow-sm">
                            <Gauge size={12} className="text-[#ea580c]" />
                            <select
                                value={speechRate}
                                onChange={e => onSpeedChange && onSpeedChange(parseFloat(e.target.value))}
                                className="bg-transparent text-xs font-black text-[#0f172a] focus:outline-none cursor-pointer appearance-none pr-1"
                            >
                                {SPEED_OPTIONS.map(r => (
                                    <option key={r} value={r}>
                                        {r}x
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Primary Voice Controls */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="relative" ref={popoverRef}>
                        <button
                            type="button"
                            onClick={() => setReExplainOpen(o => !o)}
                            title="Re-explain using same or different method"
                            disabled={isReExplaining}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                reExplainOpen
                                    ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-sm'
                                    : 'bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border-slate-200 hover:border-orange-200'
                            }`}
                        >
                            {isReExplaining ? (
                                <Loader2 size={14} className="animate-spin text-[#ea580c]" />
                            ) : (
                                <RefreshCw size={14} className={reExplainOpen ? 'text-white' : 'text-slate-600'} />
                            )}
                            <span className="hidden sm:inline text-[11px]">Re-Explain</span>
                            <ChevronUp size={12} className={`transition-transform ${reExplainOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Popover Menu */}
                        {reExplainOpen && (
                            <div className="absolute bottom-full left-0 mb-2 w-64 bg-white border-2 border-slate-200 rounded-3xl shadow-xl p-2 z-50 space-y-1">
                                <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                        Choose Teaching Method
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setReExplainOpen(false)}
                                        className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg"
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
                                            className="w-full text-left p-2.5 rounded-2xl hover:bg-orange-50/80 transition-all flex items-start gap-2.5 group cursor-pointer border-none bg-transparent"
                                        >
                                            <MethodIcon size={16} className="text-[#ea580c] shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-[#0f172a] group-hover:text-orange-600 transition-colors leading-tight">
                                                    {m.label}
                                                </p>
                                                <p className="text-[10px] text-slate-500 font-semibold leading-tight mt-0.5 truncate">
                                                    {m.desc}
                                                </p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        {/* Previous Stage */}
                        <button
                            onClick={() => onGoToStage && onGoToStage(currentStageIndex - 1)}
                            disabled={!canGoPrev}
                            title="Previous stage"
                            className="p-2.5 rounded-2xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                        >
                            <SkipBack size={15} />
                        </button>

                        {/* Play / Pause Toggle */}
                        {isSpeaking && !isPaused ? (
                            <button
                                onClick={onPause}
                                title="Pause audio"
                                className="w-11 h-11 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-md active:scale-95 transition-all cursor-pointer"
                            >
                                <Pause size={18} className="fill-white" />
                            </button>
                        ) : isPaused ? (
                            <button
                                onClick={onResume}
                                title="Resume audio"
                                className="w-11 h-11 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white flex items-center justify-center shadow-md active:scale-95 transition-all cursor-pointer"
                            >
                                <Play size={18} className="fill-white translate-x-0.5" />
                            </button>
                        ) : (
                            <button
                                onClick={onPlay}
                                title="Play stage narration"
                                className="w-11 h-11 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white flex items-center justify-center shadow-md active:scale-95 transition-all cursor-pointer"
                            >
                                <Play size={18} className="fill-white translate-x-0.5" />
                            </button>
                        )}

                        {/* Next Stage */}
                        <button
                            onClick={() => onGoToStage && onGoToStage(currentStageIndex + 1)}
                            disabled={!canGoNext}
                            title="Next stage"
                            className="p-2.5 rounded-2xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                        >
                            <SkipForward size={15} />
                        </button>
                    </div>

                    {/* Mute Toggle */}
                    <button
                        onClick={onToggleMute}
                        title={isMuted ? 'Unmute voice' : 'Mute voice'}
                        className={`p-2.5 rounded-2xl border transition-all cursor-pointer ${
                            isMuted
                                ? 'bg-red-50 text-red-600 border-red-200'
                                : 'bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border-slate-200'
                        }`}
                    >
                        {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default StudentControls;
