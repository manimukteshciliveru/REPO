import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import { X, Trophy, Star, Target, CheckCircle, XCircle, BookOpen, RotateCcw, ChevronRight, Sparkles, BarChart3, Clock, Brain, Check } from 'lucide-react';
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
    const navigate = useNavigate();
    const [tab, setTab] = useState('overview'); // 'overview' | 'stages' | 'insights' | 'quizzes'
    const [connectedQuizzes, setConnectedQuizzes] = useState([]);
    const [loadingQuizzes, setLoadingQuizzes] = useState(false);

    const activeTopic = topic || session?.topic || '';

    useEffect(() => {
        if (!isOpen || !activeTopic) return;
        let isMounted = true;
        setLoadingQuizzes(true);
        api.get('/edusync/connected-quizzes?topic=' + encodeURIComponent(activeTopic))
            .then(res => {
                if (isMounted && res.data?.quizzes) {
                    setConnectedQuizzes(res.data.quizzes);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (isMounted) setLoadingQuizzes(false);
            });
        return () => { isMounted = false; };
    }, [isOpen, activeTopic]); // 'overview' | 'stages' | 'insights'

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
        : scorePercent >= 80 ? 'Mastery Achieved'
        : scorePercent >= 60 ? 'Solid Foundation'
        : 'Needs Review';

    const gradeColor = scorePercent === null ? 'text-slate-400'
        : scorePercent >= 80 ? 'text-emerald-700'
        : scorePercent >= 60 ? 'text-amber-700'
        : 'text-red-700';

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs"
                        onClick={onClose}
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        className="fixed z-50 inset-4 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-2xl bg-white border-2 border-slate-200 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="relative px-6 py-6 bg-gradient-to-r from-orange-50 via-white to-amber-50 border-b-2 border-slate-100 flex-shrink-0">
                            <div className="flex items-start justify-between">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <div className="p-2 rounded-xl bg-orange-100 text-[#ea580c]">
                                            <Trophy size={18} />
                                        </div>
                                        <h2 className="text-xl font-black text-[#0f172a] tracking-tight">Session Mastery Report</h2>
                                    </div>
                                    <p className="text-xs font-semibold text-slate-500">
                                        Topic: <span className="text-[#ea580c] font-black">{topic || session.topic}</span>
                                    </p>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2.5 rounded-2xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Stat Cards */}
                            <div className="grid grid-cols-3 gap-3 mt-5">
                                <StatCard label="Stages Done" value={`${completedCount}/${stages.length}`} color="text-[#0f172a]" />
                                <StatCard label="Progress" value={`${progressPct}%`} color="text-[#ea580c]" />
                                <StatCard label="MCQ Score" value={scorePercent !== null ? `${scorePercent}%` : '—'} color={gradeColor} />
                            </div>
                        </div>

                        {/* Tabs */}
                        <div className="flex border-b-2 border-slate-100 bg-slate-50/50 flex-shrink-0">
                            {[
                                { id: 'overview', label: 'Overview', icon: BarChart3 },
                                { id: 'stages', label: 'Timeline', icon: Clock },
                                { id: 'insights', label: 'AI Forensics', icon: Brain },
                            ].map(t => {
                                const TabIcon = t.icon;
                                return (
                                    <button
                                        key={t.id}
                                        onClick={() => setTab(t.id)}
                                        className={`flex-1 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer flex items-center justify-center gap-2 ${
                                            tab === t.id
                                                ? 'text-[#ea580c] border-[#ea580c] bg-white'
                                                : 'text-slate-500 border-transparent hover:text-slate-800'
                                        }`}
                                    >
                                        <TabIcon size={14} />
                                        <span>{t.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Content */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-5">

                            {/* OVERVIEW */}
                            {tab === 'overview' && (
                                <div className="space-y-5">
                                    <div className="text-center py-2">
                                        <p className="text-4xl font-black text-[#0f172a]">
                                            {scorePercent !== null ? `${scorePercent}%` : 'Completed'}
                                        </p>
                                        <p className={`text-sm font-black mt-1 ${gradeColor}`}>{gradeLabel}</p>
                                        <p className="text-xs text-slate-500 font-semibold mt-1">
                                            {practicePassed} of {practiceTotal} checkpoint questions correct
                                        </p>
                                    </div>

                                    {/* Progress Bar */}
                                    <div>
                                        <div className="flex justify-between text-xs font-bold text-slate-500 mb-1.5">
                                            <span>Curriculum Progression</span>
                                            <span>{progressPct}%</span>
                                        </div>
                                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${progressPct}%` }}
                                                transition={{ duration: 0.8, ease: 'easeOut' }}
                                                className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full"
                                            />
                                        </div>
                                    </div>

                                    {/* Doubts Summary */}
                                    {doubts.length > 0 && (
                                        <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-4 space-y-2">
                                            <p className="text-xs font-black uppercase tracking-wider text-[#334155]">
                                                Live Doubts Raised ({doubts.length})
                                            </p>
                                            <div className="space-y-1.5">
                                                {doubts.slice(0, 3).map((d, i) => (
                                                    <p key={i} className="text-xs text-slate-600 font-semibold truncate">
                                                        <span className="text-[#ea580c] font-bold">Q:</span> {d.doubt}
                                                    </p>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    
                                    {/* Connected Class Assessments Banner */}
                                    {connectedQuizzes.length > 0 && (
                                        <div className="rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 p-4 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <BookOpen size={16} className="text-[#ea580c]" />
                                                    <p className="text-xs font-black uppercase tracking-wider text-[#0f172a]">
                                                        Teacher Assessments Ready For This Topic
                                                    </p>
                                                </div>
                                                <span className="text-[10px] font-black uppercase bg-[#ea580c] text-white px-2 py-0.5 rounded-full">
                                                    {connectedQuizzes.length} Available
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-600 font-semibold">
                                                Your faculty has active quizzes and assignments covering <span className="font-bold text-[#0f172a]">{activeTopic}</span>. Test your new mastery now!
                                            </p>
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setTab('quizzes')}
                                                    className="px-4 py-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                                                    style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                                >
                                                    <span>View Class Assessments</span>
                                                    <ChevronRight size={14} className="text-white" />
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Next Steps */}
                                    {session.curriculum?.stages?.[9]?.content?.nextTopicsToExplore?.length > 0 && (
                                        <div className="space-y-2">
                                            <p className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                                Recommended Next Topics
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {session.curriculum.stages[9].content.nextTopicsToExplore.map((t, i) => (
                                                    <span key={i} className="px-3 py-1.5 rounded-full text-xs font-black bg-orange-50 border border-orange-200 text-orange-900 shadow-2xs">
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
                                <div className="space-y-2.5">
                                    {stages.map((stage, i) => {
                                        const stageData = progress[i];
                                        const isDone = !!stageData?.completed;
                                        return (
                                            <div
                                                key={i}
                                                className={`flex items-center gap-3 px-4 py-3 rounded-2xl border-2 transition-all ${
                                                    isDone
                                                        ? 'border-emerald-200 bg-emerald-50/60'
                                                        : 'border-slate-200 bg-slate-50/50'
                                                }`}
                                            >
                                                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                                    isDone ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                                                }`}>
                                                    {isDone ? <Check size={14} className="text-white" /> : i + 1}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className={`text-xs font-black truncate ${isDone ? 'text-emerald-950' : 'text-slate-600'}`}>
                                                        {stage.title || STAGE_LABELS[stage.id] || `Stage ${i + 1}`}
                                                    </p>
                                                    {stageData?.timeSpentSeconds > 0 && (
                                                        <p className="text-[11px] text-slate-500 font-bold">
                                                            {Math.round(stageData.timeSpentSeconds / 60)}m spent
                                                        </p>
                                                    )}
                                                </div>
                                                {isDone && <CheckCircle size={16} className="text-emerald-600 shrink-0" />}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            
                            {/* CLASS QUIZZES TAB */}
                            {tab === 'quizzes' && (
                                <div className="space-y-4">
                                    <div className="p-4 rounded-2xl bg-orange-50/70 border-2 border-orange-200 text-xs font-semibold text-slate-800 space-y-1">
                                        <p className="font-black text-[#ea580c] uppercase tracking-wider">
                                            Faculty-Created Exams & Quizzes
                                        </p>
                                        <p className="text-slate-600">
                                            These assignments were generated or scheduled by teachers based on lecture coverage for <strong>{activeTopic}</strong>.
                                        </p>
                                    </div>

                                    {connectedQuizzes.length === 0 ? (
                                        <div className="text-center py-8 bg-slate-50 rounded-2xl border-2 border-slate-200 space-y-2">
                                            <BookOpen size={32} className="mx-auto text-slate-300" />
                                            <p className="text-sm font-black text-slate-700">No Active Faculty Quizzes Found Yet</p>
                                            <p className="text-xs text-slate-500 font-semibold max-w-xs mx-auto">
                                                Your teachers haven't published an active assessment for "{activeTopic}" yet. Check back soon!
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {connectedQuizzes.map((q, i) => (
                                                <div
                                                    key={q.id || i}
                                                    className="bg-white border-2 border-slate-200 hover:border-orange-300 rounded-2xl p-4 shadow-sm transition-all space-y-3"
                                                >
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div>
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <span className="font-mono text-xs font-black bg-slate-900 text-white px-2 py-0.5 rounded-lg border border-slate-800">
                                                                    PIN: {q.joinCode}
                                                                </span>
                                                                <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2 py-0.5 rounded-full">
                                                                    {q.difficulty || 'Medium'}
                                                                </span>
                                                            </div>
                                                            <h4 className="text-sm font-black text-[#0f172a]">{q.title}</h4>
                                                            {q.description && (
                                                                <p className="text-xs text-slate-500 font-semibold mt-1 line-clamp-2">
                                                                    {q.description}
                                                                </p>
                                                            )}
                                                        </div>
                                                        <span className="text-xs font-black text-slate-600 shrink-0">
                                                            {q.questionCount || 5} Qs
                                                        </span>
                                                    </div>

                                                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                                        <span className="text-[11px] text-slate-400 font-bold">
                                                            Timer: {q.timerPerQuestion || 30}s / question
                                                        </span>
                                                        <div className="flex gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    onClose();
                                                                    navigate('/live-room-student/' + q.joinCode);
                                                                }}
                                                                className="px-4 py-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                                                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                                            >
                                                                <span>Join Live Room</span>
                                                                <ChevronRight size={14} className="text-white" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* AI INSIGHTS */}
                            {tab === 'insights' && (
                                <div className="space-y-4">
                                    <div className="p-4 rounded-2xl bg-orange-50/70 border-2 border-orange-200 text-xs font-semibold text-slate-800 space-y-1.5">
                                        <div className="flex items-center gap-2 text-[#ea580c] font-black text-xs uppercase tracking-wider">
                                            <Sparkles size={14} />
                                            <span>Cognitive Memory State</span>
                                        </div>
                                        <p>
                                            Your session performance has been synchronized with your persistent cognitive profile. Downstream topics will adaptively account for these foundations.
                                        </p>
                                    </div>

                                    {allMisconceptions.length > 0 ? (
                                        <div className="space-y-2">
                                            <p className="text-xs font-black uppercase tracking-widest text-[#334155]">Diagnosed Cognitive Traps:</p>
                                            {allMisconceptions.map((m, i) => (
                                                <div key={i} className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-200 text-xs text-amber-950 font-medium">
                                                    {m.doubt}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-xs text-emerald-950 font-bold text-center flex items-center justify-center gap-2">
                                            <Sparkles size={16} className="text-emerald-600" />
                                            <span>Zero cognitive misconceptions flagged during this session!</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="p-4 border-t-2 border-slate-100 bg-slate-50/50 flex justify-end">
                            <button
                                onClick={onClose}
                                className="px-6 py-2.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                                style={{ color: '#ffffff' }}
                            >
                                Done
                            </button>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}

function StatCard({ label, value, color = 'text-[#0f172a]' }) {
    return (
        <div className="bg-white border-2 border-slate-200 rounded-2xl p-3 text-center shadow-2xs">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
            <p className={`text-base font-black mt-0.5 ${color}`}>{value}</p>
        </div>
    );
}

export default StudentAnalyticsModal;
