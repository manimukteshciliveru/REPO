import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Gauge, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';

const STAGE_ICONS = {
    fundamentals: '📋',
    intuition:    '🔬',
    analogy:      '💡',
    visual:       '📐',
    examples:     '📝',
    complexity:   '⏱️',
    code:         '💻',
    mistakes:     '⚠️',
    practice:     '🎯',
    summary:      '🏆',
};

/**
 * StudentControls — Adaptive playback & navigation bar for the live classroom.
 * Includes: TTS play/pause/stop, speed selector, stage navigation, re-explain trigger.
 */
function StudentControls({
    stages = [],
    currentStageIndex = 0,
    onGoToStage,
    isSpeaking = false,
    isPaused = false,
    isMuted = false,
    speechRate = 1.0,
    onPlay,
    onPause,
    onResume,
    onStop,
    onToggleMute,
    onSpeedChange,
    onReExplain,
    className = ''
}) {
    const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];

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
                        <span className="text-xl shrink-0">{STAGE_ICONS[currentStage?.id] || '📚'}</span>
                        <div className="min-w-0">
                            <p className="text-[#0f172a] font-black text-sm truncate leading-tight">
                                {currentStage?.title || `Stage ${currentStageIndex + 1}`}
                            </p>
                            <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                                {currentStageIndex + 1} of {stages.length} • {progressPercent}% complete
                            </p>
                        </div>
                    </div>

                    {/* Speed Selector */}
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 shrink-0">
                        <Gauge size={12} className="text-slate-500" />
                        <select
                            value={speechRate}
                            onChange={e => onSpeedChange && onSpeedChange(parseFloat(e.target.value))}
                            className="bg-transparent text-xs font-black text-[#0f172a] focus:outline-none cursor-pointer"
                        >
                            {SPEED_OPTIONS.map(r => (
                                <option key={r} value={r}>
                                    {r}x
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Primary Voice Controls */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                        onClick={onReExplain}
                        title="Re-narrate this stage"
                        className="p-2.5 rounded-2xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-600 border border-slate-200 hover:border-orange-200 transition-all cursor-pointer"
                    >
                        <RefreshCw size={15} />
                    </button>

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
