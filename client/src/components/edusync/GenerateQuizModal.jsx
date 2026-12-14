import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Zap, Target, Loader2, CheckCircle2, Copy, Check, Play, BookOpen, Link2, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import toast from 'react-hot-toast';

export default function GenerateQuizModal({
    isOpen,
    onClose,
    topic = '',
    className: targetClass = '',
    sessionId = null,
    defaultMode = 'covered',
    availableCovered = [],
    availableMissed = []
}) {
    const navigate = useNavigate();
    const [mode, setMode] = useState(defaultMode);
    const [questionCount, setQuestionCount] = useState(5);
    const [difficulty, setDifficulty] = useState('Medium');
    const [loading, setLoading] = useState(false);
    const [generatedQuiz, setGeneratedQuiz] = useState(null);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState(null);

    if (!isOpen) return null;

    const activeConcepts = mode === 'missed'
        ? (availableMissed.length > 0 ? availableMissed : [topic])
        : (availableCovered.length > 0 ? availableCovered : [topic]);

    const handleGenerate = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.post('/teacher-depth/generate-quiz', {
                topic,
                className: targetClass || 'All Sections',
                mode,
                concepts: activeConcepts,
                sessionId,
                questionCount,
                difficulty
            });

            if (!res.data?.success) throw new Error(res.data?.error || 'Failed to generate quiz');

            setGeneratedQuiz(res.data.quiz);
            toast.success(`Assessment created! PIN: ${res.data.quiz.joinCode}`, {
                style: { borderRadius: '16px', background: '#0f172a', color: '#fff', fontWeight: 800 }
            });
        } catch (err) {
            setError(err.response?.data?.details || err.message || 'Generation failed');
        } finally {
            setLoading(false);
        }
    };

    const handleCopyCode = () => {
        if (!generatedQuiz?.joinCode) return;
        navigator.clipboard.writeText(generatedQuiz.joinCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        toast.success('Game PIN copied to clipboard!');
    };

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                {/* Backdrop */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
                    onClick={onClose}
                />

                {/* Modal Container (Kahoot Theme) */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className="relative z-10 w-full max-w-lg bg-white border-2 border-slate-200 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col"
                >
                    {/* Header */}
                    <div className="p-6 sm:p-7 bg-gradient-to-r from-orange-50/80 via-white to-amber-50/60 border-b-2 border-slate-100 flex items-start justify-between">
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                                <span className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                                    <Sparkles size={16} />
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-wider text-orange-900 bg-orange-100 px-3 py-1 rounded-full border border-orange-200">
                                    Live Quiz Generator
                                </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0f172a] italic tracking-tight">
                                {generatedQuiz ? 'Assessment Ready!' : 'Turn Lecture Into Quiz'}
                            </h2>
                            <p className="text-xs text-slate-500 font-bold">
                                {topic} • {targetClass || 'All Sections'}
                            </p>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-2.5 rounded-2xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-all cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="p-6 sm:p-7 space-y-5">
                        {!generatedQuiz ? (
                            <>
                                {/* Mode Selector */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-black uppercase tracking-wider text-[#334155] block">
                                            Assessment Strategy
                                        </label>
                                        <span className="text-[10px] font-black uppercase tracking-wider text-[#ea580c] bg-orange-100 border border-orange-200 px-2 py-0.5 rounded-full">
                                            80/20 Context Hierarchy
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setMode('covered')}
                                            className={`p-4 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                                                mode === 'covered'
                                                    ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-sm'
                                                    : 'bg-white border-slate-200 hover:border-orange-300 text-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5 text-xs font-black">
                                                <Zap size={14} className={mode === 'covered' ? 'text-white' : 'text-[#ea580c]'} />
                                                <span>Taught Concepts</span>
                                            </div>
                                            <p className={`text-[11px] font-semibold mt-1 leading-tight ${mode === 'covered' ? 'text-orange-100' : 'text-slate-500'}`}>
                                                Current unit ({availableCovered.length || 'All'}) + historical prerequisites
                                            </p>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setMode('missed')}
                                            className={`p-4 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                                                mode === 'missed'
                                                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                                                    : 'bg-white border-slate-200 hover:border-orange-300 text-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5 text-xs font-black">
                                                <Target size={14} className={mode === 'missed' ? 'text-white' : 'text-amber-600'} />
                                                <span>Catch-Up Gaps</span>
                                            </div>
                                            <p className={`text-[11px] font-semibold mt-1 leading-tight ${mode === 'missed' ? 'text-amber-100' : 'text-slate-500'}`}>
                                                Reinforce syllabus gaps identified by AI ({availableMissed.length || 'All'} gaps)
                                            </p>
                                        </button>
                                    </div>
                                </div>

                                {/* Prerequisite-Aware Context Hierarchy Info */}
                                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 font-semibold space-y-1">
                                    <div className="flex items-center gap-1.5 font-black text-amber-900">
                                        <Link2 size={13} className="text-amber-800" />
                                        <span>Prerequisite-Aware Context Hierarchy Active</span>
                                    </div>
                                    <p className="text-[11px] text-amber-900/80 leading-relaxed">
                                        Synthesizes 80–90% questions on <strong>{topic}</strong> while automatically anchoring relevant prerequisites from previous class lectures (Relevance threshold &ge; 0.70).
                                    </p>
                                </div>

                                {/* Active Concepts Preview */}
                                <div className="p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 space-y-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                                        Target Concepts To Include:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {activeConcepts.slice(0, 6).map((c, i) => (
                                            <span key={i} className="text-xs font-bold bg-white text-slate-800 border border-slate-200 px-3 py-1 rounded-xl shadow-2xs">
                                                {c}
                                            </span>
                                        ))}
                                        {activeConcepts.length > 6 && (
                                            <span className="text-xs font-bold text-slate-500 self-center">
                                                +{activeConcepts.length - 6} more
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Question Count & Difficulty */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs font-black uppercase tracking-wider text-[#334155] mb-1.5 block">
                                            Questions
                                        </label>
                                        <div className="flex gap-2">
                                            {[5, 10, 15].map(n => (
                                                <button
                                                    key={n}
                                                    type="button"
                                                    onClick={() => setQuestionCount(n)}
                                                    className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border-2 cursor-pointer ${
                                                        questionCount === n
                                                            ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-2xs'
                                                            : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                                                    }`}
                                                    style={questionCount === n ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                                                >
                                                    {n}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-xs font-black uppercase tracking-wider text-[#334155] mb-1.5 block">
                                            Difficulty
                                        </label>
                                        <select
                                            value={difficulty}
                                            onChange={e => setDifficulty(e.target.value)}
                                            className="w-full py-2.5 px-4 rounded-2xl bg-white border-2 border-slate-300 border-b-4 border-b-slate-400 text-xs font-black uppercase tracking-wider text-[#0f172a] focus:outline-none focus:border-orange-500 focus:border-b-orange-700 cursor-pointer shadow-xs"
                                        >
                                            <option value="Easy">Easy (Foundation)</option>
                                            <option value="Medium">Medium (Core Exam)</option>
                                            <option value="Hard">Hard (Rigor / Traces)</option>
                                        </select>
                                    </div>
                                </div>

                                {error && (
                                    <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
                                        <AlertTriangle size={15} className="text-red-600 shrink-0" />
                                        <span>{error}</span>
                                    </div>
                                )}

                                {/* Generate Button */}
                                <button
                                    type="button"
                                    onClick={handleGenerate}
                                    disabled={loading}
                                    className="w-full bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50"
                                    style={{ backgroundColor: '#ea580c', color: '#ffffff', opacity: 1 }}
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin text-white" />
                                            <span>Synthesizing Exam Questions...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles size={16} className="text-white fill-white" />
                                            <span>Generate & Create Live Quiz</span>
                                        </>
                                    )}
                                </button>
                            </>
                        ) : (
                            /* Kahoot Game PIN Success Screen */
                            <div className="text-center space-y-5 py-2">
                                <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto text-3xl shadow-sm">
                                    <CheckCircle2 size={36} />
                                </div>

                                <div className="space-y-1">
                                    <h3 className="text-xl font-black text-[#0f172a] italic">
                                        Quiz Created Successfully!
                                    </h3>
                                    <p className="text-xs text-slate-500 font-semibold max-w-sm mx-auto">
                                        {generatedQuiz.title} ({generatedQuiz.questionsCount} questions • {generatedQuiz.difficulty})
                                    </p>
                                </div>

                                {/* Kahoot Big Game PIN Display */}
                                <div className="p-6 rounded-3xl bg-slate-900 border-2 border-slate-800 flex flex-col items-center gap-2 shadow-xl">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-orange-400">
                                        Student Game PIN
                                    </span>
                                    <div className="flex items-center gap-4">
                                        <span className="font-mono text-4xl font-black text-white tracking-widest">
                                            {generatedQuiz.joinCode}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleCopyCode}
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-all cursor-pointer shadow-sm"
                                            title="Copy Game PIN"
                                        >
                                            {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Prerequisites Anchored Telemetry */}
                                {generatedQuiz.prerequisitesUsed?.length > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 text-left space-y-1.5">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-orange-950 flex items-center gap-1.5">
                                            <Link2 size={12} className="text-orange-900" />
                                            <span>Context Hierarchy — Prerequisites Anchored:</span>
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {generatedQuiz.prerequisitesUsed.map((p, i) => (
                                                <span key={i} className="text-xs font-bold bg-white text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-xl shadow-2xs">
                                                    {p}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Action Buttons */}
                                <div className="space-y-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/live-room-teacher/${generatedQuiz.joinCode}`)}
                                        className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl active:scale-95 transition-all cursor-pointer border-none"
                                        style={{ backgroundColor: '#ea580c', color: '#ffffff', opacity: 1 }}
                                    >
                                        <Play size={16} className="fill-white text-white" />
                                        <span>Launch Live Room for Class</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => navigate('/my-quizzes')}
                                        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 border-2 border-slate-200 font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
                                    >
                                        <BookOpen size={15} />
                                        <span>Manage in My Quizzes</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
}
