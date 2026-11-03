import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import api from '../../utils/api';
import { ecosyncToast } from '../../utils/ecosyncToast';
import DiagramViewer from './DiagramViewer';
import CodeSnippetViewer from './CodeSnippetViewer';

const STAGE_ICONS = {
    fundamentals: '📐',
    intuition: '🧠',
    analogy: '🌉',
    visual: '🎨',
    examples: '📝',
    complexity: '📊',
    code: '💻',
    mistakes: '⚠️',
    practice: '🎯',
    summary: '🏆',
};

/**
 * TeachingBoard — The main interactive whiteboard renderer.
 * Renders the active curriculum stage with full rich content:
 *   - Syntax blueprints, trace tables, analogies, Mermaid diagrams,
 *     code snippets, mistake labs, MCQ practice, summary cheat sheets.
 */
function TeachingBoard({ stage, sessionId, topic, userId, onMCQComplete, className = '' }) {
    const [mcqAnswers, setMcqAnswers] = useState({});
    const [mcqFeedback, setMcqFeedback] = useState({});
    const [diagnosing, setDiagnosing] = useState(null);

    if (!stage) {
        return (
            <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
                <Loader2 className="animate-spin mr-2" size={16} /> Loading stage content…
            </div>
        );
    }

    const { id: stageId, title, pedagogy, voiceNarration, content = {} } = stage;

    // ──────────────────────────────────────────────
    // MCQ Handler
    // ──────────────────────────────────────────────
    const handleMCQAnswer = async (question, selectedIndex) => {
        if (mcqAnswers[question.id] !== undefined) return; // Already answered

        setMcqAnswers(prev => ({ ...prev, [question.id]: selectedIndex }));
        const isCorrect = selectedIndex === question.correctIndex;

        if (isCorrect) {
            setMcqFeedback(prev => ({
                ...prev,
                [question.id]: { correct: true, explanation: question.explanation }
            }));
        } else {
            setDiagnosing(question.id);
            try {
                const res = await api.post('/edusync/diagnose-misconception', {
                    topic,
                    question,
                    selectedIndex,
                    correctIndex: question.correctIndex,
                    sessionId
                });
                const diagnosis = res.data?.diagnosis;
                setMcqFeedback(prev => ({
                    ...prev,
                    [question.id]: {
                        correct: false,
                        misconception: diagnosis?.misconception,
                        reTeachingAdvice: diagnosis?.reTeachingAdvice,
                        explanation: diagnosis?.explanation || question.explanation
                    }
                }));
                if (diagnosis?.misconception) {
                    ecosyncToast.misconceptionDiagnosed(diagnosis.misconception);
                }
            } catch (_) {
                setMcqFeedback(prev => ({
                    ...prev,
                    [question.id]: { correct: false, explanation: question.explanation }
                }));
            } finally {
                setDiagnosing(null);
            }
        }

        // Check if all answered
        const questions = content.questions || [];
        const allAnswered = questions.every((q, _) =>
            q.id === question.id
                ? true
                : mcqAnswers[q.id] !== undefined
        );
        if (allAnswered && onMCQComplete) {
            const correctCount = questions.filter(q =>
                (q.id === question.id ? selectedIndex : mcqAnswers[q.id]) === q.correctIndex
            ).length;
            onMCQComplete({ correctCount, total: questions.length, score: Math.round((correctCount / questions.length) * 100) });
        }
    };

    return (
        <div className={`space-y-6 ${className}`}>
            {/* Stage Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
                <span className="text-3xl">{STAGE_ICONS[stageId] || '📚'}</span>
                <div>
                    <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">{pedagogy}</p>
                    <h2 className="text-white font-bold text-lg leading-tight">{title}</h2>
                </div>
            </div>

            {/* Voice Narration Indicator */}
            {voiceNarration && (
                <div className="flex gap-3 px-4 py-3 rounded-xl bg-indigo-900/20 border border-indigo-800/30">
                    <span className="text-indigo-400 text-lg shrink-0">🎙️</span>
                    <p className="text-xs text-indigo-200 leading-relaxed italic">{voiceNarration}</p>
                </div>
            )}

            {/* ── FUNDAMENTALS ── */}
            {stageId === 'fundamentals' && (
                <div className="space-y-5">
                    {content.blueprint && (
                        <div>
                            <SectionLabel>📋 Syntax Blueprint</SectionLabel>
                            <CodeSnippetViewer code={content.blueprint} language="cpp" title="Blueprint" />
                        </div>
                    )}
                    {content.parameters?.length > 0 && (
                        <div>
                            <SectionLabel>⚙️ Parameter Table</SectionLabel>
                            <ProseTable
                                headers={['Parameter', 'Type', 'Purpose']}
                                rows={content.parameters.map(p => [p.name, p.type, p.purpose])}
                            />
                        </div>
                    )}
                    {content.preconditions?.length > 0 && (
                        <div>
                            <SectionLabel>🔒 Precondition Assertions</SectionLabel>
                            <ul className="space-y-2">
                                {content.preconditions.map((pc, i) => (
                                    <li key={i} className="flex items-start gap-2 text-xs text-slate-300 bg-slate-800/50 rounded-lg px-3 py-2.5 border border-slate-700">
                                        <span className="text-orange-400 mt-0.5 shrink-0">→</span>
                                        {pc}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {content.lineByLineExplanation?.length > 0 && (
                        <div>
                            <SectionLabel>🔍 Line-by-Line Explained</SectionLabel>
                            <div className="space-y-2">
                                {content.lineByLineExplanation.map((item, i) => (
                                    <div key={i} className="grid grid-cols-5 gap-3 text-xs rounded-lg overflow-hidden border border-slate-700">
                                        <div className="col-span-2 bg-[#0a0f1a] px-3 py-2.5 font-mono text-emerald-300">{item.line}</div>
                                        <div className="col-span-3 bg-slate-800/30 px-3 py-2.5 text-slate-300">{item.explanation}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── INTUITION ── */}
            {stageId === 'intuition' && (
                <div className="space-y-5">
                    {content.invariant && (
                        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-100 leading-relaxed">
                            <span className="font-bold text-amber-400">Invariant: </span>{content.invariant}
                        </div>
                    )}
                    {content.traceTable && (
                        <div>
                            <SectionLabel>🔬 State Dry-Run Trace Table</SectionLabel>
                            <div className="overflow-auto rounded-xl border border-slate-700">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-800/80">
                                            {content.traceTable.headers.map((h, i) => (
                                                <th key={i} className="px-3 py-2.5 text-left text-slate-300 font-semibold border-b border-slate-700 whitespace-nowrap">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {content.traceTable.rows.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-[#0a0f1a]' : 'bg-slate-900/30'}>
                                                {row.map((cell, j) => (
                                                    <td key={j} className="px-3 py-2.5 text-slate-300 border-b border-slate-800/50 whitespace-nowrap font-mono">{cell}</td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    {content.stateVariables?.length > 0 && (
                        <div>
                            <SectionLabel>📦 Key State Variables</SectionLabel>
                            <div className="space-y-2">
                                {content.stateVariables.map((sv, i) => (
                                    <div key={i} className="flex gap-3 text-xs rounded-lg overflow-hidden border border-slate-700">
                                        <div className="px-3 py-2.5 bg-slate-800 font-mono text-blue-300 min-w-[100px] shrink-0">{sv.name}</div>
                                        <div className="px-3 py-2.5 text-slate-300">{sv.description}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── ANALOGY ── */}
            {stageId === 'analogy' && (
                <div className="space-y-5">
                    {content.analogyTitle && (
                        <div className="text-center">
                            <h3 className="text-white font-bold text-base">{content.analogyTitle}</h3>
                        </div>
                    )}
                    {content.analogyDescription && (
                        <div className="px-5 py-4 rounded-2xl bg-gradient-to-br from-violet-900/30 to-indigo-900/30 border border-violet-700/30 text-sm text-slate-200 leading-relaxed">
                            {content.analogyDescription}
                        </div>
                    )}
                    {content.conceptMappingTable?.length > 0 && (
                        <div>
                            <SectionLabel>🗺️ Concept Mapping: Real World → Computer Science</SectionLabel>
                            <div className="overflow-auto rounded-xl border border-slate-700">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-800/80">
                                            <th className="px-4 py-2.5 text-left text-violet-300 font-semibold border-b border-slate-700">🌍 Real World</th>
                                            <th className="px-4 py-2.5 text-left text-blue-300 font-semibold border-b border-slate-700">💻 CS Concept</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {content.conceptMappingTable.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-[#0a0f1a]' : 'bg-slate-900/30'}>
                                                <td className="px-4 py-2.5 text-slate-300 border-b border-slate-800/50">{row.realWorld}</td>
                                                <td className="px-4 py-2.5 text-blue-300 font-mono border-b border-slate-800/50">{row.csConcept}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── VISUAL ── */}
            {stageId === 'visual' && (
                <div className="space-y-5">
                    {content.mermaidCode && (
                        <DiagramViewer
                            mermaidCode={content.mermaidCode}
                            caption={content.caption || ''}
                        />
                    )}
                </div>
            )}

            {/* ── EXAMPLES ── */}
            {stageId === 'examples' && (
                <div className="space-y-4">
                    {(content.problems || []).map((problem, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.08 }}
                            className="rounded-xl border border-slate-700 bg-slate-900/40 overflow-hidden"
                        >
                            <div className="px-4 py-2.5 bg-slate-800/80 border-b border-slate-700 flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                    i === 0 ? 'bg-emerald-900/50 text-emerald-400' :
                                    i === 1 ? 'bg-blue-900/50 text-blue-400' :
                                    i === 2 ? 'bg-amber-900/50 text-amber-400' :
                                    i === 3 ? 'bg-orange-900/50 text-orange-400' :
                                    'bg-red-900/50 text-red-400'
                                }`}>{problem.level}</span>
                                <span className="text-slate-200 font-semibold text-sm">{problem.title}</span>
                            </div>
                            <div className="px-4 py-3 space-y-3">
                                <p className="text-xs text-slate-300"><span className="font-semibold text-slate-400">Problem:</span> {problem.problem}</p>
                                <p className="text-xs text-slate-300"><span className="font-semibold text-emerald-400">Solution:</span> {problem.solution}</p>
                                <p className="text-xs text-slate-500 italic">{problem.explanation}</p>
                            </div>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* ── COMPLEXITY ── */}
            {stageId === 'complexity' && (
                <div className="space-y-5">
                    {content.matrix?.length > 0 && (
                        <div>
                            <SectionLabel>⏱️ Big-O Complexity Matrix</SectionLabel>
                            <div className="overflow-auto rounded-xl border border-slate-700">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-800/80">
                                            {['Operation', 'Best Case', 'Average Case', 'Worst Case', 'Space'].map((h, i) => (
                                                <th key={i} className="px-3 py-2.5 text-left text-slate-300 font-semibold border-b border-slate-700 whitespace-nowrap">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {content.matrix.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-[#0a0f1a]' : 'bg-slate-900/30'}>
                                                <td className="px-3 py-2.5 text-slate-300 font-medium border-b border-slate-800/50">{row.operation}</td>
                                                <td className="px-3 py-2.5 text-emerald-400 font-mono border-b border-slate-800/50">{row.best}</td>
                                                <td className="px-3 py-2.5 text-amber-400 font-mono border-b border-slate-800/50">{row.average}</td>
                                                <td className="px-3 py-2.5 text-red-400 font-mono border-b border-slate-800/50">{row.worst}</td>
                                                <td className="px-3 py-2.5 text-blue-400 font-mono border-b border-slate-800/50">{row.space}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    {content.analysisText && (
                        <div className="px-4 py-3 rounded-xl bg-blue-900/20 border border-blue-800/30 text-xs text-blue-100 leading-relaxed">
                            📐 {content.analysisText}
                        </div>
                    )}
                </div>
            )}

            {/* ── CODE ── */}
            {stageId === 'code' && content.languages && (
                <CodeSnippetViewer languages={content.languages} title={`${topic} — Multi-Language Implementation`} />
            )}

            {/* ── MISTAKES ── */}
            {stageId === 'mistakes' && (
                <div className="space-y-6">
                    {(content.gotchas || []).map((gotcha, i) => (
                        <div key={i} className="rounded-xl border border-slate-700 overflow-hidden">
                            <div className="px-4 py-3 bg-red-900/20 border-b border-red-800/30 flex items-center gap-2">
                                <span className="text-red-400 text-lg">⚡</span>
                                <span className="text-red-300 font-bold text-sm">{gotcha.mistakeTitle}</span>
                            </div>
                            <div className="p-4 space-y-4">
                                <CodeSnippetViewer code={gotcha.wrongCode} language="cpp" title="❌ Wrong — What NOT to do" />
                                <CodeSnippetViewer code={gotcha.rightCode} language="cpp" title="✔️ Correct — The Right Way" />
                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="px-3 py-2.5 rounded-lg bg-red-900/20 border border-red-800/30">
                                        <p className="text-red-400 font-semibold mb-1">Consequence</p>
                                        <p className="text-slate-300">{gotcha.consequence}</p>
                                    </div>
                                    <div className="px-3 py-2.5 rounded-lg bg-emerald-900/20 border border-emerald-800/30">
                                        <p className="text-emerald-400 font-semibold mb-1">Prevention Tip</p>
                                        <p className="text-slate-300">{gotcha.preventionTip}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── PRACTICE (MCQs) ── */}
            {stageId === 'practice' && (
                <div className="space-y-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-slate-300 font-semibold">
                            🎯 {content.questions?.length || 0} Checkpoint Questions
                        </p>
                        <p className="text-xs text-slate-500">
                            {Object.keys(mcqAnswers).length}/{content.questions?.length || 0} answered
                        </p>
                    </div>
                    {(content.questions || []).map((question, qi) => {
                        const answered = mcqAnswers[question.id] !== undefined;
                        const selectedIdx = mcqAnswers[question.id];
                        const feedback = mcqFeedback[question.id];

                        return (
                            <motion.div
                                key={question.id}
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: qi * 0.1 }}
                                className="rounded-xl border border-slate-700 overflow-hidden"
                            >
                                <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700">
                                    <p className="text-xs text-slate-400 mb-1">Q{qi + 1}.</p>
                                    <p className="text-sm text-white font-medium leading-relaxed">{question.question}</p>
                                </div>
                                <div className="p-4 space-y-2">
                                    {(question.options || []).map((opt, oi) => {
                                        const isSelected = selectedIdx === oi;
                                        const isCorrect = oi === question.correctIndex;
                                        let optClass = 'border-slate-700 bg-slate-800/40 text-slate-300 hover:border-orange-500/50 hover:bg-orange-500/5';
                                        if (answered) {
                                            if (isCorrect) optClass = 'border-emerald-500/50 bg-emerald-900/20 text-emerald-200';
                                            else if (isSelected && !isCorrect) optClass = 'border-red-500/50 bg-red-900/20 text-red-200';
                                            else optClass = 'border-slate-800 bg-slate-900/30 text-slate-500 opacity-60';
                                        }
                                        return (
                                            <button
                                                key={oi}
                                                onClick={() => !answered && handleMCQAnswer(question, oi)}
                                                disabled={answered}
                                                className={`w-full text-left px-4 py-3 rounded-xl border text-xs transition-all leading-relaxed flex items-center gap-3 ${optClass}`}
                                            >
                                                <span className={`w-5 h-5 rounded-full border flex-shrink-0 flex items-center justify-center text-xs font-bold ${
                                                    answered && isCorrect ? 'bg-emerald-500 border-emerald-400 text-white' :
                                                    answered && isSelected ? 'bg-red-500 border-red-400 text-white' :
                                                    'border-slate-600 text-slate-500'
                                                }`}>
                                                    {answered && isCorrect ? '✓' : answered && isSelected ? '✗' : String.fromCharCode(65 + oi)}
                                                </span>
                                                {opt}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Feedback */}
                                <AnimatePresence>
                                    {feedback && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            className={`border-t px-4 py-3 text-xs leading-relaxed space-y-2 ${
                                                feedback.correct
                                                    ? 'border-emerald-800/40 bg-emerald-900/10'
                                                    : 'border-red-800/40 bg-red-900/10'
                                            }`}
                                        >
                                            <div className={`flex items-center gap-2 font-bold ${feedback.correct ? 'text-emerald-400' : 'text-red-400'}`}>
                                                {feedback.correct
                                                    ? <><CheckCircle size={13} /> Correct! Well done.</>
                                                    : <><XCircle size={13} /> Incorrect — let's clear that up.</>
                                                }
                                            </div>
                                            {feedback.misconception && (
                                                <p className="text-purple-300"><span className="font-semibold">🧠 Misconception:</span> {feedback.misconception}</p>
                                            )}
                                            {feedback.reTeachingAdvice && (
                                                <p className="text-amber-200"><span className="font-semibold">💡 Re-Teaching:</span> {feedback.reTeachingAdvice}</p>
                                            )}
                                            <p className="text-slate-400">{feedback.explanation}</p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Loading Diagnosis */}
                                {diagnosing === question.id && (
                                    <div className="px-4 py-3 border-t border-slate-700 flex items-center gap-2 text-xs text-indigo-400">
                                        <Loader2 size={13} className="animate-spin" />
                                        Cognitive forensics in progress…
                                    </div>
                                )}
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* ── SUMMARY ── */}
            {stageId === 'summary' && (
                <div className="space-y-5">
                    {content.goldenRules?.length > 0 && (
                        <div>
                            <SectionLabel>⭐ 5 Golden Rules to Never Forget</SectionLabel>
                            <div className="space-y-2">
                                {content.goldenRules.map((rule, i) => (
                                    <div key={i} className="flex items-start gap-3 px-4 py-3 rounded-xl bg-amber-900/15 border border-amber-800/30">
                                        <span className="text-amber-400 font-black text-sm shrink-0">{i + 1}.</span>
                                        <p className="text-xs text-amber-100 leading-relaxed">{rule}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {content.cheatSheet?.length > 0 && (
                        <div>
                            <SectionLabel>📋 Cheat Sheet</SectionLabel>
                            <div className="grid grid-cols-2 gap-2">
                                {content.cheatSheet.map((item, i) => (
                                    <div key={i} className="px-3 py-2.5 rounded-xl bg-slate-800/50 border border-slate-700">
                                        <p className="text-xs text-slate-400 font-medium">{item.property}</p>
                                        <p className="text-xs text-blue-300 font-mono mt-0.5">{item.cost}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {content.nextTopicsToExplore?.length > 0 && (
                        <div>
                            <SectionLabel>🚀 Explore Next</SectionLabel>
                            <div className="flex flex-wrap gap-2">
                                {content.nextTopicsToExplore.map((t, i) => (
                                    <span key={i} className="px-3 py-1.5 rounded-full text-xs bg-orange-500/10 border border-orange-500/30 text-orange-300 font-medium">{t}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ── Helpers ──────────────────────────────────────

function SectionLabel({ children }) {
    return (
        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">{children}</p>
    );
}

function ProseTable({ headers = [], rows = [] }) {
    return (
        <div className="overflow-auto rounded-xl border border-slate-700">
            <table className="w-full text-xs">
                <thead>
                    <tr className="bg-slate-800/80">
                        {headers.map((h, i) => (
                            <th key={i} className="px-3 py-2.5 text-left text-slate-300 font-semibold border-b border-slate-700">{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-[#0a0f1a]' : 'bg-slate-900/30'}>
                            {row.map((cell, j) => (
                                <td key={j} className="px-3 py-2.5 text-slate-300 border-b border-slate-800/50 font-mono">{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default TeachingBoard;

