import { useState } from 'react';
import { X, Trophy, Star, Target, CheckCircle, XCircle, BookOpen, RotateCcw, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const STAGE_LABELS = {
    fundamentals: 'Syntax Blueprint',
    intuition: 'State Dry-Run',
    analogy: 'Feynman Bridge',
    visual: 'Visual Diagram',
    examples: 'Worked Examples',
    complexity: 'Big-O Analysis',
    code: 'Production Code',
    mistakes: 'Failure Lab',
    practice: 'MCQ Checkpoint',
    summary: 'Mastery Map',
};

/**
 * StudentAnalyticsModal — Post-session mastery review modal.
 * Shows stage completion timeline, MCQ score, misconceptions caught,
 * and prompts the next topic recommendation.
 */
function StudentAnalyticsModal({ isOpen, onClose, session, mcqResults = {}, topic = '' }) {
    const [tab, setTab] = useState('overview'); // 'overview' | 'stages' | 'insights'

    if (!isOpen || !session) return null;

    const stages = session.curriculum?.stages || [];
    const progress = session.stageProgress || {};
    const doubts = session.doubts || [];
    const completedCount = Object.values(progress).filter(s => s.completed).length;
    const progressPct = stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 0;

    // Collect misconceptions across all MCQ stages
    const allMisconceptions = doubts.filter(d => d.type === 'misconception');

    // Overall score
    const practicePassed = mcqResults.correctCount ?? 0;
    const practiceTotal = mcqResults.total ?? 5;
    const scorePercent = practiceTotal > 0 ? Math.round((practicePassed / practiceTotal) * 100) : null;

    const gradeLabel = scorePercent === null ? '—'
        : scorePercent >= 80 ? 'Excellent 🎓'
        : scorePercent >= 60 ? 'Good 👍'
        : 'Needs Review 📖';

    const gradeColor = scorePercent === null ? 'text-slate-400'
        : scorePercent >= 80 ? 'text-emerald-400'
        : scorePercent >= 60 ? 'text-amber-400'
        : 'text-red-400';

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
                        onClick={onClose}
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 30 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 30 }}
                        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                        className="fixed z-50 inset-4 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-2xl bg-[#0f172a] border border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="relative px-6 py-5 bg-gradient-to-r from-orange-900/40 to-amber-900/20 border-b border-slate-700 flex-shrink-0">
                            <div className="flex items-start justify-between">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <Trophy size={20} className="text-amber-400" />
                                        <h2 className="text-white font-bold text-lg">Session Complete!</h2>
                                    </div>
                                    <p className="text-slate-400 text-sm">
                                        Topic: <span className="text-orange-300 font-semibold">{topic || session.topic}</span>
                                    </p>
                                </div>
                                <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-700 transition-colors">
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Score Cards */}
                            <div className="grid grid-cols-3 gap-3 mt-4">
                                <StatCard label="Stages Done" value={`${completedCount}/${stages.length}`} color="text-blue-400" />
                                <StatCard label="Progress" value={`${progressPct}%`} color="text-orange-400" />
                                <StatCard label="MCQ Score" value={scorePercent !== null ? `${scorePercent}%` : '—'} color={gradeColor} />
                            </div>
                        </div>

                        {/* Tabs */}
                        <div className="flex border-b border-slate-800 flex-shrink-0">
                            {[
                                { id: 'overview', label: 'Overview', icon: '📊' },
                                { id: 'stages', label: 'Stage Timeline', icon: '📋' },
                                { id: 'insights', label: 'AI Insights', icon: '🧠' },
                            ].map(t => (
                                <button
                                    key={t.id}
                                    onClick={() => setTab(t.id)}
                                    className={`flex-1 py-3 text-xs font-semibold transition-all border-b-2 ${
                                        tab === t.id
                                            ? 'text-orange-400 border-orange-500 bg-orange-500/5'
                                            : 'text-slate-500 border-transparent hover:text-slate-300'
                                    }`}
                                >
                                    {t.icon} {t.label}
                                </button>
                            ))}
                        </div>

                        {/* Tab Content */}
                        <div className="flex-1 overflow-y-auto p-6">

                            {/* OVERVIEW */}
                            {tab === 'overview' && (
                                <div className="space-y-5">
                                    {/* Grade */}
                                    <div className="text-center py-4">
                                        <p className="text-4xl font-black text-white">
                                            {scorePercent !== null ? `${scorePercent}%` : 'Complete'}
                                        </p>
                                        <p className={`text-sm font-semibold mt-1 ${gradeColor}`}>{gradeLabel}</p>
                                        <p className="text-xs text-slate-500 mt-1">
                                            {practicePassed} of {practiceTotal} MCQs correct
                                        </p>
                                    </div>

                                    {/* Progress Bar */}
                                    <div>
                                        <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                                            <span>Stage Completion</span>
                                            <span>{progressPct}%</span>
                                        </div>
                                        <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${progressPct}%` }}
                                                transition={{ duration: 1, ease: 'easeOut' }}
                                                className="h-full bg-gradient-to-r from-orange-500 to-amber-400 rounded-full"
                                            />
                                        </div>
                                    </div>

                                    {/* Doubts Summary */}
                                    {doubts.length > 0 && (
                                        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-4">
                                            <p className="text-xs font-semibold text-slate-300 mb-2">💬 Live Doubts Asked: {doubts.length}</p>
                                            <div className="space-y-1.5">
                                                {doubts.slice(0, 3).map((d, i) => (
                                                    <p key={i} className="text-xs text-slate-500 truncate">
                                                        <span className="text-orange-400">Q:</span> {d.doubt}
                                                    </p>
                                                ))}
                                                {doubts.length > 3 && (
                                                    <p className="text-xs text-slate-600">+{doubts.length - 3} more…</p>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* Next Steps */}
                                    {session.curriculum?.stages?.[9]?.content?.nextTopicsToExplore?.length > 0 && (
                                        <div>
                                            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">🚀 Suggested Next Topics</p>
                                            <div className="flex flex-wrap gap-2">
                                                {session.curriculum.stages[9].content.nextTopicsToExplore.map((t, i) => (
                                                    <span key={i} className="px-3 py-1.5 rounded-full text-xs bg-orange-500/10 border border-orange-500/30 text-orange-300">
                                                        {t}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* STAGE TIMELINE */}
                            {tab === 'stages' && (
                                <div className="space-y-2">
                                    {stages.map((stage, i) => {
                                        const stageData = progress[i];
                                        const isDone = !!stageData?.completed;
                                        return (
                                            <div key={i} className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
                                                isDone
                                                    ? 'border-emerald-800/40 bg-emerald-900/10'
                                                    : 'border-slate-800 bg-slate-800/20'
                                            }`}>
                                                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                                    isDone ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-400'
                                                }`}>
                                                    {isDone ? '✓' : i + 1}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className={`text-sm font-medium truncate ${isDone ? 'text-emerald-200' : 'text-slate-400'}`}>
                                                        {stage.title || STAGE_LABELS[stage.id] || `Stage ${i + 1}`}
                                                    </p>
                                                    {stageData?.timeSpentSeconds > 0 && (
                                                        <p className="text-xs text-slate-600">
                                                            {Math.round(stageData.timeSpentSeconds / 60)}m spent
                                                        </p>
                                                    )}
                                                </div>
                                                {isDone && <CheckCircle size={14} className="text-emerald-400 shrink-0" />}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* AI INSIGHTS */}
                            {tab === 'insights' && (
                                <div className="space-y-5">
                                    <div className="px-4 py-4 rounded-xl bg-indigo-900/20 border border-indigo-800/30">
                                        <p className="text-xs font-semibold text-indigo-300 mb-2">🧠 Cognitive Profile Update</p>
                                        <p className="text-xs text-slate-400 leading-relaxed">
                                            Your learning profile has been updated with this session's data. Any misconceptions detected during MCQ practice have been cataloged into your cognitive memory to refine future teaching strategies.
                                        </p>
                                    </div>

                                    {scorePercent !== null && scorePercent < 60 && (
                                        <div className="px-4 py-4 rounded-xl bg-amber-900/20 border border-amber-800/30">
                                            <p className="text-xs font-semibold text-amber-300 mb-2">📖 Recommendation</p>
                                            <p className="text-xs text-slate-300 leading-relaxed">
                                                Your MCQ score suggests some concepts need reinforcement. Consider re-doing the Practice stage or revisiting the Analogy stage to cement the mental model.
                                            </p>
                                        </div>
                                    )}

                                    <div className="px-4 py-4 rounded-xl bg-emerald-900/20 border border-emerald-800/30">
                                        <p className="text-xs font-semibold text-emerald-300 mb-2">✅ What You've Mastered</p>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            Topic <strong className="text-emerald-300">{topic || session.topic}</strong> has been added to your mastered topics list. Great job powering through all {completedCount} stages!
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="px-6 py-4 border-t border-slate-800 flex items-center gap-3 flex-shrink-0">
                            <button
                                onClick={onClose}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-600 text-slate-300 text-sm font-semibold hover:bg-slate-700 transition-colors"
                            >
                                <RotateCcw size={15} />
                                Close
                            </button>
                            <button
                                onClick={onClose}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-all shadow-lg shadow-orange-500/20"
                            >
                                Learn Next Topic <ChevronRight size={15} />
                            </button>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}

function StatCard({ label, value, color }) {
    return (
        <div className="text-center bg-slate-900/60 rounded-xl py-3 px-2 border border-slate-700">
            <p className={`text-xl font-black ${color}`}>{value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{label}</p>
        </div>
    );
}

export default StudentAnalyticsModal;

