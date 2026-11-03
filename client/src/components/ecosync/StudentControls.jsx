import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Gauge, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';

const STAGE_ICONS = {
    fundamentals: '📐',
    intuition:    '🧠',
    analogy:      '🌉',
    visual:       '🎨',
    examples:     '📝',
    complexity:   '📊',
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
    const SPEED_OPTIONS = [0.7, 0.85, 1.0, 1.2, 1.5, 1.8];

    const canGoPrev = currentStageIndex > 0;
    const canGoNext = currentStageIndex < stages.length - 1;

    const currentStage = stages[currentStageIndex];
    const progressPercent = stages.length > 1
        ? Math.round((currentStageIndex / (stages.length - 1)) * 100)
        : 0;

    return (
        <div className={`bg-[#0f172a] border border-slate-700 rounded-2xl overflow-hidden ${className}`}>
            {/* Progress Bar */}
            <div className="relative h-1.5 bg-slate-800">
                <motion.div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-400 rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                />
            </div>

            <div className="px-5 py-3">
                {/* Stage Info Row */}
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <span className="text-lg">{STAGE_ICONS[currentStage?.id] || '📚'}</span>
                        <div>
                            <p className="text-white font-semibold text-sm leading-tight">
                                {currentStage?.title || `Stage ${currentStageIndex + 1}`}
                            </p>
                            <p className="text-xs text-slate-500">
                                {currentStageIndex + 1} of {stages.length} stages • {progressPercent}% complete
                            </p>
                        </div>
                    </div>

                    {/* Speed Selector */}
                    <div className="flex items-center gap-1.5 bg-slate-800 rounded-xl px-2 py-1 border border-slate-700">
                        <Gauge size={12} className="text-slate-400" />
                        <select
                            value={speechRate}
                            onChange={e => onSpeedChange && onSpeedChange(parseFloat(e.target.value))}
                            className="bg-transparent text-xs text-slate-300 focus:outline-none cursor-pointer"
                        >
                            {SPEED_OPTIONS.map(s => (
                                <option key={s} value={s} className="bg-slate-800">
                                    {s === 1.0 ? '1× Normal' : `${s}×`}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Controls Row */}
                <div className="flex items-center justify-between">
                    {/* Navigation */}
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => canGoPrev && onGoToStage && onGoToStage(currentStageIndex - 1)}
                            disabled={!canGoPrev}
                            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all border border-slate-700"
                            title="Previous stage"
                        >
                            <SkipBack size={15} />
                        </button>
                        <button
                            onClick={() => canGoNext && onGoToStage && onGoToStage(currentStageIndex + 1)}
                            disabled={!canGoNext}
                            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all border border-slate-700"
                            title="Next stage"
                        >
                            <SkipForward size={15} />
                        </button>
                    </div>

                    {/* TTS Play/Pause */}
                    <div className="flex items-center gap-2">
                        {isSpeaking && !isPaused ? (
                            <button
                                onClick={onPause}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition-all shadow-lg shadow-amber-500/20"
                            >
                                <Pause size={15} />
                                Pause
                            </button>
                        ) : isPaused ? (
                            <button
                                onClick={onResume}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm transition-all shadow-lg shadow-emerald-500/20"
                            >
                                <Play size={15} />
                                Resume
                            </button>
                        ) : (
                            <button
                                onClick={onPlay}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm transition-all shadow-lg shadow-orange-500/25"
                            >
                                <Play size={15} />
                                Narrate
                            </button>
                        )}
                    </div>

                    {/* Aux Controls */}
                    <div className="flex items-center gap-2">
                        <button
                            onClick={onReExplain}
                            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-indigo-800 transition-all border border-slate-700"
                            title="Re-explain this stage"
                        >
                            <RefreshCw size={15} />
                        </button>
                        <button
                            onClick={onToggleMute}
                            className={`p-2 rounded-xl border transition-all ${
                                isMuted
                                    ? 'bg-red-900/30 text-red-400 border-red-800/50'
                                    : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700'
                            }`}
                            title={isMuted ? 'Unmute narration' : 'Mute narration'}
                        >
                            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Stage Breadcrumb Strip */}
            <div className="flex overflow-x-auto px-4 pb-3 gap-1.5 scrollbar-none">
                {stages.map((stage, i) => {
                    const isDone = i < currentStageIndex;
                    const isActive = i === currentStageIndex;
                    return (
                        <button
                            key={i}
                            onClick={() => onGoToStage && onGoToStage(i)}
                            title={stage.title || `Stage ${i + 1}`}
                            className={`flex-shrink-0 w-7 h-7 rounded-lg text-xs font-bold transition-all ${
                                isActive
                                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30'
                                    : isDone
                                        ? 'bg-emerald-800/50 text-emerald-400 border border-emerald-700/40'
                                        : 'bg-slate-800 text-slate-500 border border-slate-700 hover:border-slate-500'
                            }`}
                        >
                            {isDone ? '✓' : i + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default StudentControls;

