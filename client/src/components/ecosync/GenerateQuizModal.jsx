import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Zap, Brain, Target, Loader2, CheckCircle2, Copy, Check, Play, BookOpen, ArrowRight } from 'lucide-react';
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
                sessionId,
                topic,
                className: targetClass || 'General Class',
                mode,
                concepts: activeConcepts,
                questionCount,
                difficulty
            });

            if (!res.data?.success) throw new Error(res.data?.error || 'Failed to generate quiz');

            setGeneratedQuiz(res.data.quiz);
            toast.success(`Quiz created! PIN: ${res.data.quiz.joinCode}`);
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Generation failed');
        } finally {
            setLoading(false);
        }
    };

    const handleCopyCode = () => {
        if (!generatedQuiz?.joinCode) return;
        navigator.clipboard.writeText(generatedQuiz.joinCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        toast.success('Join PIN copied to clipboard!');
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

                {/* Modal Container */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className="relative z-10 w-full max-w-lg bg-white border-2 border-slate-200 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col"
                >
                    {/* Header */}
                    <div className="p-6 bg-gradient-to-r from-orange-50 via-white to-amber-50 border-b-2 border-slate-100 flex items-start justify-between">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                                    <Sparkles size={16} />
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-wider text-orange-800 bg-orange-100 px-2.5 py-0.5 rounded-full border border-orange-200">
                                    Curriculum Assessment Generator
                                </span>
                            </div>
                            <h2 className="text-xl font-black text-[#0f172a] tracking-tight">
                                {generatedQuiz ? 'Assessment Ready!' : 'Generate Quiz From Lecture'}
                            </h2>
                            <p className="text-xs text-slate-500 font-bold">
                                {topic} • {targetClass || 'All Sections'}
                            </p>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-2 rounded-2xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-all cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-5">
                        {!generatedQuiz ? (
                            <>
                                {/* Mode Selector */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-wider text-[#334155] block">
                                        Assessment Focus
                                    </label>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setMode('covered')}
                                            className={`p-3.5 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                                                mode === 'covered'
                                                    ? 'bg-orange-50 border-[#ea580c] shadow-2xs'
                                                    : 'bg-white border-slate-200 hover:border-orange-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5 text-xs font-black text-[#0f172a]">
                                                <Zap size={14} className="text-[#ea580c]" />
                                                <span>Taught Concepts</span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 font-semibold mt-1 leading-tight">
                                                Test what was explained in class ({availableCovered.length || 'All'} topics)
                                            </p>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setMode('missed')}
                                            className={`p-3.5 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                                                mode === 'missed'
                                                    ? 'bg-orange-50 border-[#ea580c] shadow-2xs'
                                                    : 'bg-white border-slate-200 hover:border-orange-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5 text-xs font-black text-[#0f172a]">
                                                <Target size={14} className="text-[#ea580c]" />
                                                <span>Missed / Gap Topics</span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 font-semibold mt-1 leading-tight">
                                                Reinforce gaps identified by AI ({availableMissed.length || 'All'} gaps)
                                            </p>
                                        </button>
                                    </div>
                                </div>

                                {/* Active Concepts Preview */}
                                <div className="p-3.5 rounded-2xl bg-slate-50 border-2 border-slate-200 space-y-1.5">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                                        Concepts to Question:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {activeConcepts.slice(0, 6).map((c, i) => (
                                            <span key={i} className="text-xs font-bold bg-white text-slate-800 border border-slate-200 px-2.5 py-0.5 rounded-xl shadow-2xs">
                                                {c}
                                            </span>
                                        ))}
                                        {activeConcepts.length > 6 && (
                                            <span className="text-xs font-bold text-slate-500">
                                                +{activeConcepts.length - 6} more
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Controls: Question Count & Difficulty */}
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
                                                    className={`flex-1 py-2 rounded-xl text-xs font-black transition-all border cursor-pointer ${
                                                        questionCount === n
                                                            ? 'bg-[#ea580c] text-white border-[#ea580c]'
                                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-orange-200'
                                                    }`}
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
                                            className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border-2 border-slate-200 text-xs font-bold text-[#0f172a] focus:outline-none focus:border-orange-500 cursor-pointer"
                                        >
                                            <option value="Easy">Easy (Foundation)</option>
                                            <option value="Medium">Medium (Core Exam)</option>
                                            <option value="Hard">Hard (Rigor / Traces)</option>
                                        </select>
                                    </div>
                                </div>

                                {error && (
                                    <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
                                        <span>⚠️</span>
                                        <span>{error}</span>
                                    </div>
                                )}

                                {/* Generate Button */}
                                <button
                                    type="button"
                                    onClick={handleGenerate}
                                    disabled={loading}
                                    className="w-full bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl shadow-md hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer border-none disabled:opacity-50"
                                    style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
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
                            /* Success State */
                            <div className="text-center space-y-5 py-2">
                                <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto text-3xl shadow-sm">
                                    <CheckCircle2 size={36} />
                                </div>

                                <div className="space-y-1">
                                    <h3 className="text-lg font-black text-[#0f172a]">
                                        Assessment Created Successfully!
                                    </h3>
                                    <p className="text-xs text-slate-500 font-semibold max-w-sm mx-auto">
                                        {generatedQuiz.title} ({generatedQuiz.questionsCount} questions • {generatedQuiz.difficulty})
                                    </p>
                                </div>

                                {/* Big PIN Display */}
                                <div className="p-5 rounded-3xl bg-orange-50/80 border-2 border-orange-200/90 flex flex-col items-center gap-2">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-[#ea580c]">
                                        Student Join PIN Code
                                    </span>
                                    <div className="flex items-center gap-3">
                                        <span className="font-mono text-3xl font-black text-[#0f172a] tracking-widest">
                                            {generatedQuiz.joinCode}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleCopyCode}
                                            className="p-2 rounded-xl bg-white border-2 border-orange-200 text-orange-700 hover:bg-orange-100 transition-all cursor-pointer shadow-2xs"
                                            title="Copy PIN"
                                        >
                                            {copied ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="space-y-2.5 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/live-room-teacher/${generatedQuiz.joinCode}`)}
                                        className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl transition-all cursor-pointer border-none"
                                        style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                    >
                                        <Play size={16} className="fill-white text-white" />
                                        <span>Launch Live Room for Class</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => navigate('/my-quizzes')}
                                        className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 border-2 border-slate-200 font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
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

