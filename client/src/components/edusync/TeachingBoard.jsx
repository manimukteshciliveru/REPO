import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    CheckCircle, XCircle, Loader2, Sparkles, BookOpen, AlertTriangle, ArrowRight,
    Layers, Compass, FileText, Gauge, Code2, Target, Award, Shield, Mic, Search,
    Settings, Lock, Brain, Triangle, Diamond, Circle, Square,
    Lightbulb, TrendingUp, PenTool, StickyNote, Tag
} from 'lucide-react';
import api from '../../utils/api';
import { edusyncToast } from '../../utils/edusyncToast';
import DiagramViewer from './DiagramViewer';
import CodeSnippetViewer from './CodeSnippetViewer';
import EduMarkdownRenderer, { EduChartBlock, AlgoStepVisualizer } from './EduMarkdownRenderer';

const STAGE_ICONS = {
    fundamentals: BookOpen,
    intuition: Sparkles,
    analogy: Layers,
    visual: Compass,
    examples: FileText,
    notes: StickyNote,
    complexity: Gauge,
    code: Code2,
    mistakes: AlertTriangle,
    practice: Target,
    summary: Award,
};

function getQuestionHints(question, topicName, isCoding = true) {
    if (Array.isArray(question?.hints) && question.hints.length >= 3) {
        return question.hints;
    }
    const cleanTopic = topicName || 'this concept';
    const explanation = question?.explanation || '';
    const cleanExpl = explanation.split('.')[0] ? explanation.split('.')[0] + '.' : '';
    if (!isCoding) {
        return [
            `Concept Hint: Connect each named part of ${cleanTopic} directly to its functional role.`,
            `Comparison Hint: Eliminate options that reverse cause-and-effect or mix up paired sides.`,
            cleanExpl ? `Key Clue: ${cleanExpl}` : `Key Clue: Trace the full sequence from entry point to outcome.`
        ];
    }
    return [
        `First Principles: Reflect on the core invariant of ${cleanTopic}. What must hold before and after each step?`,
        `Strategic Elimination: Analyze each option's boundary conditions and how state changes.`,
        cleanExpl ? `Critical Clue: ${cleanExpl}` : `Critical Clue: Check empty or 1-element termination edge cases.`
    ];
}

function formatBreakdownLine(code = '') {
    if (!code) return null;
    const parts = code.split(/(\b(?:int|float|double|char|bool|void|return|if|else|while|for|class|struct|Node\*|Node|NULL|nullptr|public|private|SELECT|FROM|WHERE)\b|[\*;&=\-><]+|\b[a-zA-Z_][a-zA-Z0-9_]*\b|\d+)/g);
    return parts.map((part, pIdx) => {
        if (!part) return null;
        if (/^(int|float|double|char|bool|void|return|if|else|while|for|class|struct|public|private|SELECT|FROM|WHERE)$/.test(part)) {
            return <span key={pIdx} className="text-pink-400 font-black">{part}</span>;
        }
        if (/^(Node\*|Node|NULL|nullptr)$/.test(part)) {
            return <span key={pIdx} className="text-sky-300 font-black">{part}</span>;
        }
        if (/^[\*;&=\-><]+$/.test(part)) {
            return <span key={pIdx} className="text-amber-400 font-bold">{part}</span>;
        }
        if (/^\d+$/.test(part)) {
            return <span key={pIdx} className="text-amber-300 font-bold">{part}</span>;
        }
        return <span key={pIdx} className="text-slate-100 font-bold">{part}</span>;
    });
}

function TeachingBoard({
    stage,
    sessionId,
    topic,
    domainProfile = null,
    onMCQComplete,
    adaptiveReExplanation = null,
    className = ''
}) {
    const [mcqAnswers, setMcqAnswers] = useState({});
    const [mcqFeedback, setMcqFeedback] = useState({});
    const [revealedHints, setRevealedHints] = useState({});
    const [adaptiveDifficulty, setAdaptiveDifficulty] = useState('Standard');
    const [diagnosing, setDiagnosing] = useState(null);
    const [connectedQuizzes, setConnectedQuizzes] = useState([]);
    const boardContainerRef = useRef(null);
    const navigate = useNavigate();

    const handleRequestHint = (questionId) => {
        setRevealedHints(prev => {
            const cur = prev[questionId] || 0;
            return { ...prev, [questionId]: Math.min(3, cur + 1) };
        });
    };

    useEffect(() => {
        if (stage?.id === 'summary' && topic) {
            let active = true;
            api.get('/edusync/connected-quizzes?topic=' + encodeURIComponent(topic))
                .then(res => {
                    if (active && res.data?.quizzes) {
                        setConnectedQuizzes(res.data.quizzes);
                    }
                })
                .catch(() => {});
            return () => { active = false; };
        }
    }, [stage?.id, topic]);

    if (!stage) {
        return (
            <div className="flex items-center justify-center h-64 text-slate-500 font-semibold text-xs">
                <Loader2 className="animate-spin mr-2 text-[#ea580c]" size={16} /> Loading stage content...
            </div>
        );
    }

    const { id: stageId, title, pedagogy, voiceNarration, content = {} } = stage;
    const StageIcon = STAGE_ICONS[stageId] || BookOpen;
    const isCoding = domainProfile ? Boolean(domainProfile.includeCode) : Boolean(content.blueprint || content.languages || stageId === 'code' || stageId === 'complexity');

    const rawTextContent = typeof content === 'string'
        ? content
        : (content.definition || content.overview || content.text || content.explanation || content.description || '');

    const physicalAnalogy = content.physicalAnalogy || (content.analogyTitle ? { title: content.analogyTitle, story: content.analogyDescription } : null);
    const conceptMapping = content.conceptMapping || content.conceptMappingTable?.map(m => ({
        realWorld: m.realWorld,
        technical: m.csConcept || m.technical,
        whyItWorks: m.whyItWorks || m.whyItMirrorsIt || 'Direct concept bridge'
    })) || [];

    const mermaidDiagram = content.mermaid || content.mermaidCode;
    const tieredProblems = content.tieredProblems || content.problems?.map(p => ({
        title: p.title,
        difficulty: (p.level || p.difficulty || 'basic').toLowerCase().replace('level ', '').replace(':', '').trim(),
        description: p.problem || p.description,
        walkthrough: p.walkthrough || (p.solution ? `${p.solution}${p.explanation ? `\n\nWhy: ${p.explanation}` : ''}` : p.explanation)
    })) || [];
    const complexityMatrix = content.complexityMatrix || content.matrix?.map(m => ({
        operation: m.operation,
        best: m.best,
        average: m.average,
        worst: m.worst,
        space: m.space
    })) || [];
    const commonGotchas = content.commonGotchas || content.gotchas?.map(g => ({
        mistake: g.mistakeTitle || g.mistake,
        whyItFails: g.consequence || g.whyItFails || 'Common conceptual trap',
        wrongCode: g.wrongCode || g.wrongStatement,
        correctCode: g.rightCode || g.correctCode || g.rightStatement
    })) || [];

    const KAHOOT_OPTION_THEMES = [
        { icon: Triangle, bg: 'bg-[#e21b3c]' },
        { icon: Diamond,  bg: 'bg-[#1368ce]' },
        { icon: Circle,   bg: 'bg-[#d89e00]' },
        { icon: Square,   bg: 'bg-[#26890c]' }
    ];

    const handleMCQAnswer = async (question, selectedIndex) => {
        if (mcqAnswers[question.id] !== undefined) return;

        setMcqAnswers(prev => ({ ...prev, [question.id]: selectedIndex }));
        const isCorrect = selectedIndex === question.correctIndex;

        if (isCorrect) {
            setAdaptiveDifficulty('Strong Understanding');
            setMcqFeedback(prev => ({
                ...prev,
                [question.id]: { correct: true, explanation: question.explanation }
            }));
        } else {
            setAdaptiveDifficulty('Review Needed');
            setDiagnosing(question.id);
            try {
                const res = await api.post('/edusync/diagnose-misconception', {
                    topic,
                    questionObj: question,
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
                    edusyncToast.misconceptionDiagnosed(diagnosis.misconception);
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

        const questions = content.questions || [];
        const allAnswered = questions.every((q) =>
            q.id === question.id ? true : mcqAnswers[q.id] !== undefined
        );
        if (allAnswered && onMCQComplete) {
            const correctCount = questions.filter(q =>
                (q.id === question.id ? selectedIndex : mcqAnswers[q.id]) === q.correctIndex
            ).length;
            onMCQComplete({
                correctCount,
                total: questions.length,
                score: Math.round((correctCount / questions.length) * 100)
            });
        }
    };

    return (
        <div ref={boardContainerRef} className={`relative space-y-6 ${className}`}>
            {/* Stage Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-slate-100">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#ea580c] flex items-center justify-center shrink-0 shadow-xs">
                        <StageIcon size={24} />
                    </div>
                    <div>
                        <p className="text-xs text-[#ea580c] font-black uppercase tracking-wider">{pedagogy}</p>
                        <h2 className="text-xl font-black text-[#0f172a] tracking-tight">{title}</h2>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => navigate(`/edusync/whiteboard/${sessionId}`, {
                        state: { sessionId, topic, stage, stageTitle: title, pedagogy }
                    })}
                    className="btn-kahoot-purple flex items-center gap-2 px-5 py-2.5"
                    title="Open interactive visual AI Whiteboard Studio"
                >
                    <PenTool size={16} className="text-white" />
                    <span>Open AI Whiteboard Studio</span>
                </button>
            </div>

            {/* Voice Narration Caption */}
            {voiceNarration && (
                <div className="flex gap-3 px-4 py-3 rounded-2xl bg-orange-50/80 border-2 border-orange-200/80 shadow-2xs">
                    <Mic size={15} className="text-[#ea580c] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#0f172a] font-semibold leading-relaxed italic">{voiceNarration}</p>
                </div>
            )}

            {/* Adaptive Re-Explanation Banner */}
            {adaptiveReExplanation && (
                <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-50/90 via-orange-50 to-amber-50/90 border-2 border-orange-300 shadow-md space-y-3"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="p-1.5 rounded-xl bg-[#ea580c] text-white">
                                <Sparkles size={16} />
                            </span>
                            <span className="text-xs font-black uppercase tracking-wider text-[#0f172a]">
                                Fresh Tutor Angle • {adaptiveReExplanation.methodLabel || 'Re-Explanation'}
                            </span>
                        </div>
                    </div>
                    <EduMarkdownRenderer content={adaptiveReExplanation.explanation} className="text-xs sm:text-sm" />
                    {adaptiveReExplanation.takeaway && (
                        <div className="pt-2 border-t border-orange-200/80 flex items-start gap-2 text-xs font-bold text-amber-950">
                            <Sparkles size={15} className="text-[#ea580c] shrink-0" />
                            <span>{adaptiveReExplanation.takeaway}</span>
                        </div>
                    )}
                </motion.div>
            )}

            {/* Universal Definition / Overview Card */}
            {rawTextContent && (
                <div className="p-6 rounded-3xl bg-gradient-to-br from-white via-slate-50 to-orange-50/40 border-2 border-slate-200 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5">
                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ea580c]">
                            <BookOpen size={16} className="text-[#ea580c]" />
                            <span>{isCoding ? 'Core Architecture & Concept' : 'Core Explanation'}</span>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-full">
                            {domainProfile?.label || pedagogy}
                        </span>
                    </div>
                    <EduMarkdownRenderer content={rawTextContent} />
                </div>
            )}

            {/* Dynamic Domain Visualizations on ANY Live Teacher Stage (Charts, Step Traces, Mermaid Diagrams) */}
            {content.chartSpec && <EduChartBlock spec={content.chartSpec} />}
            {content.algoSteps && <AlgoStepVisualizer spec={content.algoSteps} />}
            {mermaidDiagram && !['fundamentals', 'visual'].includes(stageId) && (
                <div className="space-y-3">
                    <SectionLabel icon={Compass}>Labeled Visual Schematic</SectionLabel>
                    <DiagramViewer
                        mermaidCode={mermaidDiagram}
                        caption={content.diagramCaption || content.caption || `${topic} Visual`}
                        diagramLabels={content.diagramLabels}
                        notePoints={content.notePoints || content.keyPoints}
                    />
                </div>
            )}

            {/* Dynamic Real-World Example, Code & Common Misconception Cards */}
            {content.realWorldExample && stageId !== 'analogy' && (
                <div className="p-5 rounded-3xl bg-emerald-50/60 border-2 border-emerald-200 space-y-2">
                    <SectionLabel icon={Sparkles}>Real-World Application & Example</SectionLabel>
                    <EduMarkdownRenderer content={content.realWorldExample} />
                </div>
            )}
            {isCoding && content.code && stageId !== 'code' && (
                <div className="space-y-2">
                    <SectionLabel icon={Code2}>Clean Implementation Snippet</SectionLabel>
                    <CodeSnippetViewer code={content.code} language="python" title={`${topic} Implementation`} />
                </div>
            )}
            {content.commonMisconception?.trap && (
                <div className="p-5 rounded-3xl bg-rose-50/70 border-2 border-rose-200 space-y-2">
                    <SectionLabel icon={AlertTriangle}>Watch Out: Common Misconception</SectionLabel>
                    <p className="text-xs sm:text-sm font-extrabold text-rose-900">{content.commonMisconception.trap}</p>
                    {content.commonMisconception.clarification && (
                        <p className="text-xs sm:text-sm font-medium text-slate-800">{content.commonMisconception.clarification}</p>
                    )}
                </div>
            )}

            {/* Key Note Points Card (Supports both legacy notePoints & v4 keyPoints) */}
            {Array.isArray(content.notePoints || content.keyPoints) && (content.notePoints || content.keyPoints).length > 0 && stageId !== 'visual' && (
                <div className="p-5 rounded-3xl bg-amber-50/70 border-2 border-amber-200 space-y-2.5">
                    <SectionLabel icon={StickyNote}>Key Study Takeaways</SectionLabel>
                    <ul className="space-y-2">
                        {(content.notePoints || content.keyPoints).map((pt, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 font-semibold bg-white/80 rounded-2xl px-4 py-2.5 border border-amber-200/80">
                                <span className="text-[#ea580c] font-black shrink-0">{idx + 1}.</span>
                                <span className="flex-1"><EduMarkdownRenderer content={String(pt)} className="text-xs sm:text-sm" /></span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Fundamentals Diagram Preview when present */}
            {mermaidDiagram && stageId === 'fundamentals' && (
                <div className="space-y-3">
                    <SectionLabel icon={Compass}>Labeled Concept Diagram</SectionLabel>
                    <DiagramViewer
                        mermaidCode={mermaidDiagram}
                        caption={content.diagramCaption || content.caption || `${topic} Labeled Overview`}
                        diagramLabels={content.diagramLabels}
                    />
                </div>
            )}

            {/* ── 1. FUNDAMENTALS ── */}
            {stageId === 'fundamentals' && (
                <div className="space-y-5">
                    {isCoding && content.blueprint && (
                        <div>
                            <SectionLabel icon={FileText}>Core Logic / Syntax Blueprint</SectionLabel>
                            <CodeSnippetViewer code={content.blueprint} language="cpp" title="Blueprint" />
                        </div>
                    )}
                    {content.parameters?.length > 0 && (
                        <div>
                            <SectionLabel icon={Settings}>{isCoding ? 'Formal Parameter Table' : 'Key Structures & Components'}</SectionLabel>
                            <ProseTable
                                headers={isCoding ? ['Parameter', 'Type', 'Purpose'] : ['Structure / Part', 'Category', 'Key Function']}
                                rows={content.parameters.map(p => [p.name, p.type, p.purpose])}
                            />
                        </div>
                    )}
                    {!isCoding && Array.isArray(content.diagramLabels) && content.diagramLabels.length > 0 && !mermaidDiagram && (
                        <div className="space-y-2">
                            <SectionLabel icon={Tag}>Essential Diagram Labels & Functions</SectionLabel>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {content.diagramLabels.map((lbl, idx) => (
                                    <div key={idx} className="p-3.5 rounded-2xl bg-white border-2 border-slate-200 text-xs">
                                        <p className="font-black text-[#0f172a]">{lbl.label}</p>
                                        <p className="text-slate-600 font-medium mt-0.5">{lbl.role}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {content.preconditions?.length > 0 && (
                        <div>
                            <SectionLabel icon={Lock}>{isCoding ? 'Precondition Assertions' : 'Key Ground Rules'}</SectionLabel>
                            <ul className="space-y-2">
                                {content.preconditions.map((pc, i) => (
                                    <li key={i} className="flex items-start gap-2.5 text-xs text-slate-800 font-semibold bg-slate-50 rounded-2xl px-3.5 py-2.5 border-2 border-slate-200">
                                        <span className="text-[#ea580c] font-black mt-0.5 shrink-0">→</span>
                                        {pc}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {isCoding && content.lineByLineExplanation?.length > 0 && (
                        <div>
                            <SectionLabel icon={Search}>Line-by-Line Logic Breakdown</SectionLabel>
                            <div className="space-y-2.5">
                                {content.lineByLineExplanation.map((item, i) => (
                                    <div key={i} className="flex flex-col sm:flex-row items-stretch rounded-2xl overflow-hidden border-2 border-slate-200 shadow-2xs">
                                        <div className="sm:w-2/5 bg-[#0b1329] px-4 py-3 font-mono text-xs flex items-center border-b sm:border-b-0 sm:border-r border-slate-800 select-text">
                                            <code>{formatBreakdownLine(item.line)}</code>
                                        </div>
                                        <div className="sm:w-3/5 bg-white px-4 py-3 text-xs text-slate-800 font-semibold flex items-center leading-relaxed">
                                            {item.explanation}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── 2. INTUITION / STEP-BY-STEP MECHANISM ── */}
            {stageId === 'intuition' && (
                <div className="space-y-5">
                    {content.invariant && (
                        <div className="px-5 py-4 rounded-2xl bg-amber-50 border-2 border-amber-200 text-xs text-amber-950 font-semibold leading-relaxed shadow-2xs">
                            <span className="font-black text-amber-800 uppercase tracking-wider block mb-1">
                                {isCoding ? 'Core Invariant' : 'Key Organizing Principle'}
                            </span>
                            {content.invariant}
                        </div>
                    )}
                    {content.traceTable && (
                        <div>
                            <SectionLabel icon={Gauge}>
                                {isCoding ? 'Step-by-Step Execution Dry Run' : 'Step-by-Step Mechanism & Flow Table'}
                            </SectionLabel>
                            <div className="overflow-auto rounded-2xl border-2 border-slate-200 shadow-2xs">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-100">
                                            {content.traceTable.headers.map((h, i) => (
                                                <th key={i} className="px-3.5 py-3 text-left text-[#0f172a] font-black border-b-2 border-slate-200 whitespace-nowrap uppercase tracking-wider">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {content.traceTable.rows.map((row, i) => (
                                            <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                                {row.map((cell, j) => (
                                                    <td key={j} className="px-3.5 py-2.5 text-slate-800 border-b border-slate-100 font-semibold">{cell}</td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    {content.stateVariables?.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {content.stateVariables.map((v, i) => (
                                <div key={i} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                                    <p className="font-black text-[#0f172a]">{v.name}</p>
                                    <p className="text-slate-600 font-medium mt-0.5">{v.description}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ── 3. ANALOGY ── */}
            {stageId === 'analogy' && (
                <div className="space-y-5">
                    {physicalAnalogy && (
                        <div className="p-6 rounded-3xl bg-gradient-to-br from-amber-50 via-white to-orange-50 border-2 border-orange-200/90 shadow-2xs space-y-3">
                            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-orange-700">
                                <Sparkles size={14} className="text-[#ea580c]" />
                                <span>Real-World Intuitive Analogy</span>
                            </div>
                            <h3 className="text-lg font-black text-[#0f172a]">{physicalAnalogy.title}</h3>
                            <p className="text-xs sm:text-sm text-slate-700 font-semibold leading-relaxed">{physicalAnalogy.story}</p>
                        </div>
                    )}
                    {conceptMapping?.length > 0 && (
                        <div>
                            <SectionLabel icon={Layers}>1-to-1 Concept Comparison Map</SectionLabel>
                            <ProseTable
                                headers={['Real-World Picture', isCoding ? 'Code / System Element' : 'Actual Topic Part', 'Connection']}
                                rows={conceptMapping.map(m => [m.realWorld, m.technical, m.whyItWorks])}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* ── 4. VISUAL (LABELED DIAGRAM + NOTE POINTS) ── */}
            {stageId === 'visual' && (
                <div className="space-y-5">
                    {mermaidDiagram && (
                        <div>
                            <SectionLabel icon={Compass}>Labeled Diagram & Flow Breakdown</SectionLabel>
                            <DiagramViewer
                                mermaidCode={mermaidDiagram}
                                caption={content.diagramCaption || content.caption}
                                diagramLabels={content.diagramLabels}
                                notePoints={content.notePoints}
                            />
                        </div>
                    )}
                    {content.memoryLayout && (
                        <div>
                            <SectionLabel icon={Brain}>Memory Structure Visualization</SectionLabel>
                            <div className="p-5 rounded-2xl bg-slate-900 border-2 border-slate-800 text-xs font-mono text-emerald-300 whitespace-pre-wrap leading-relaxed shadow-sm">
                                {content.memoryLayout}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── 5. EXAMPLES ── */}
            {stageId === 'examples' && (
                <div className="space-y-4">
                    <SectionLabel icon={FileText}>
                        {isCoding ? 'Graduated Worked Examples' : 'Applied Case Studies & Examples'}
                    </SectionLabel>
                    {tieredProblems?.map((prob, i) => (
                        <div key={i} className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-2xs space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-[#0f172a]">Example #{i + 1}: {prob.title}</span>
                                <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                    prob.difficulty.includes('basic') || prob.difficulty.includes('easy') || prob.difficulty.includes('foundation')
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                        : 'bg-orange-100 text-orange-800 border-orange-200'
                                }`}>
                                    {prob.difficulty}
                                </span>
                            </div>
                            <p className="text-xs text-slate-700 font-semibold">{prob.description}</p>
                            {prob.walkthrough && (
                                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-medium whitespace-pre-wrap">
                                    <span className="font-black text-[#0f172a] block mb-1">Step-by-Step Solution:</span>
                                    {prob.walkthrough}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* ── 6A. STUDY NOTES / COMPARISONS / MNEMONICS (Non-coding subjects) ── */}
            {stageId === 'notes' && (
                <div className="space-y-5">
                    {Array.isArray(content.comparisonTable) && content.comparisonTable.length > 0 && (
                        <div>
                            <SectionLabel icon={Layers}>Side-by-Side Comparison Matrix</SectionLabel>
                            <ProseTable
                                headers={['Aspect', 'Primary Type / Pathway', 'Secondary / Contrast']}
                                rows={content.comparisonTable.map(c => [c.feature, c.columnA, c.columnB])}
                            />
                        </div>
                    )}
                    {Array.isArray(content.mnemonics) && content.mnemonics.length > 0 && (
                        <div className="p-5 rounded-3xl bg-indigo-50/70 border-2 border-indigo-200 space-y-2.5">
                            <SectionLabel icon={Brain}>Memory Tricks & Exam Mnemonics</SectionLabel>
                            <ul className="space-y-2">
                                {content.mnemonics.map((m, i) => (
                                    <li key={i} className="text-xs font-bold text-indigo-950 bg-white rounded-2xl px-4 py-2.5 border border-indigo-200">
                                        {m}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {/* ── 6B. COMPLEXITY (Coding subjects) ── */}
            {stageId === 'complexity' && (
                <div className="space-y-5">
                    {complexityMatrix?.length > 0 && (
                        <div>
                            <SectionLabel icon={Gauge}>Time & Space Complexity Matrix</SectionLabel>
                            <ProseTable
                                headers={['Operation', 'Best Case', 'Average Case', 'Worst Case', 'Space']}
                                rows={complexityMatrix.map(c => [c.operation, c.best, c.average, c.worst, c.space])}
                            />
                        </div>
                    )}
                    {(content.tradeoffs || content.analysisText) && (
                        <div className="p-5 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs text-slate-700 font-semibold leading-relaxed space-y-2">
                            <span className="font-black text-[#0f172a] block">Trade-Off Analysis:</span>
                            <p>{content.tradeoffs || content.analysisText}</p>
                        </div>
                    )}
                </div>
            )}

            {/* ── 7. PRODUCTION CODE (Coding subjects only) ── */}
            {stageId === 'code' && (
                <div className="space-y-5">
                    <SectionLabel icon={Code2}>Clean Code Implementations</SectionLabel>
                    <CodeSnippetViewer languages={content.languages || {}} />
                </div>
            )}

            {/* ── 8. MISTAKES / EXAM TRAPS ── */}
            {stageId === 'mistakes' && (
                <div className="space-y-5">
                    <SectionLabel icon={AlertTriangle}>
                        {isCoding ? 'Common Coding Bugs & Fixes' : 'Common Conceptual Traps & Clarifications'}
                    </SectionLabel>
                    {commonGotchas?.map((g, i) => (
                        <div key={i} className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-2xs space-y-3">
                            <div className="flex items-center gap-2">
                                <XCircle size={14} className="text-red-500 shrink-0" />
                                <h4 className="text-xs font-black text-[#0f172a]">{g.mistake}</h4>
                            </div>
                            <p className="text-xs text-slate-600 font-semibold">{g.whyItFails}</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-200 text-red-950">
                                    <span className="font-black text-red-700 block mb-1">
                                        {isCoding ? 'Buggy Code:' : 'Common Misconception:'}
                                    </span>
                                    <pre className={`${isCoding ? 'font-mono' : 'font-sans font-semibold'} text-[11px] whitespace-pre-wrap`}>{g.wrongCode}</pre>
                                </div>
                                <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-emerald-950">
                                    <span className="font-black text-emerald-700 block mb-1">
                                        {isCoding ? 'Corrected Code:' : 'Accurate Fact:'}
                                    </span>
                                    <pre className={`${isCoding ? 'font-mono' : 'font-sans font-semibold'} text-[11px] whitespace-pre-wrap`}>{g.correctCode}</pre>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── 9. PRACTICE CHECKUP QUESTIONS (Available in ALL modes!) ── */}
            {stageId === 'practice' && (
                <div className="space-y-5">
                    <SectionLabel icon={Target}>
                        End-of-Topic Checkup Questions ({content.questions?.length || 0} Questions)
                    </SectionLabel>
                    {content.questions?.map((question, qIdx) => {
                        const answered = mcqAnswers[question.id] !== undefined;
                        const feedback = mcqFeedback[question.id];
                        const hintsCount = revealedHints[question.id] || 0;
                        const hintsList = getQuestionHints(question, topic, isCoding);

                        return (
                            <div key={question.id || qIdx} className="p-6 rounded-3xl bg-white border-2 border-slate-200 shadow-sm space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                                            Question {qIdx + 1} of {content.questions.length}
                                        </span>
                                        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 bg-blue-100 text-blue-900 border-blue-200">
                                            <TrendingUp size={11} />
                                            <span>{adaptiveDifficulty}</span>
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleRequestHint(question.id)}
                                        disabled={answered || hintsCount >= 3}
                                        className={`px-4 py-1.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                                            hintsCount >= 3
                                                ? 'bg-slate-100 text-slate-400 border-2 border-slate-200 cursor-not-allowed'
                                                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-2 border-amber-200 shadow-2xs'
                                        }`}
                                    >
                                        <Lightbulb size={13} className="text-amber-500" />
                                        <span>
                                            {hintsCount === 0 ? 'Hint' : `Hint (${hintsCount}/3)`}
                                        </span>
                                    </button>
                                </div>

                                <p className="text-sm sm:text-base font-black text-[#0f172a] leading-snug">
                                    {question.question}
                                </p>

                                <AnimatePresence>
                                    {hintsCount > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="p-4 rounded-2xl bg-amber-50/90 border-2 border-amber-200/90 space-y-2 overflow-hidden"
                                        >
                                            {hintsList.slice(0, hintsCount).map((h, hIdx) => (
                                                <div key={hIdx} className="p-2.5 rounded-xl bg-white/90 border border-amber-200 text-xs font-medium text-slate-800">
                                                    <strong className="text-amber-800">Hint {hIdx + 1}:</strong> {h}
                                                </div>
                                            ))}
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {question.options?.map((opt, optIdx) => {
                                        const isSelected = mcqAnswers[question.id] === optIdx;
                                        const isCorrect = optIdx === question.correctIndex;
                                        const theme = KAHOOT_OPTION_THEMES[optIdx % 4];
                                        const ShapeIcon = theme.icon;

                                        let btnClass = 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-900 hover:bg-slate-50 shadow-xs';
                                        if (answered) {
                                            if (isCorrect) {
                                                btnClass = 'bg-emerald-600 border-2 border-emerald-700 border-b-4 border-b-emerald-800 text-white shadow-md';
                                            } else if (isSelected) {
                                                btnClass = 'bg-rose-600 border-2 border-rose-700 border-b-4 border-b-rose-800 text-white shadow-md';
                                            } else {
                                                btnClass = 'bg-slate-100 border-2 border-slate-200 text-slate-400 opacity-45';
                                            }
                                        }

                                        return (
                                            <button
                                                key={optIdx}
                                                disabled={answered}
                                                onClick={() => handleMCQAnswer(question, optIdx)}
                                                className={`px-4 py-3.5 rounded-2xl text-xs sm:text-sm font-black text-left transition-all flex items-center gap-3.5 cursor-pointer disabled:cursor-default ${btnClass}`}
                                                style={answered && isCorrect ? { backgroundColor: '#059669', color: '#ffffff' } : answered && isSelected ? { backgroundColor: '#e11d48', color: '#ffffff' } : {}}
                                            >
                                                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                                                    answered ? (isCorrect || isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-400') : `${theme.bg} text-white`
                                                }`}>
                                                    <ShapeIcon size={18} fill="currentColor" strokeWidth={0} />
                                                </div>
                                                <span className="leading-snug flex-1 select-text">{opt}</span>
                                                {answered && isCorrect && <CheckCircle size={20} className="shrink-0 text-white" />}
                                                {answered && isSelected && !isCorrect && <XCircle size={20} className="shrink-0 text-white" />}
                                            </button>
                                        );
                                    })}
                                </div>

                                {feedback && !feedback.correct && (
                                    <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-xs text-amber-950 space-y-2">
                                        {feedback.misconception && (
                                            <p className="font-black text-amber-900">
                                                Misconception Identified: <span className="font-semibold text-slate-800">{feedback.misconception}</span>
                                            </p>
                                        )}
                                        {feedback.reTeachingAdvice && (
                                            <p className="font-semibold text-slate-800">
                                                <span className="font-black text-amber-900">Tutor Tip:</span> {feedback.reTeachingAdvice}
                                            </p>
                                        )}
                                        <p className="text-slate-600 font-medium">{feedback.explanation}</p>
                                    </div>
                                )}

                                {feedback && feedback.correct && (
                                    <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-xs text-emerald-950 font-semibold">
                                        <span className="font-black text-emerald-800">Correct: </span>{feedback.explanation}
                                    </div>
                                )}

                                {diagnosing === question.id && (
                                    <div className="flex items-center gap-2 text-xs font-bold text-[#ea580c] pt-1">
                                        <Loader2 size={13} className="animate-spin" />
                                        <span>Analyzing misconception...</span>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ── 10. SUMMARY ── */}
            {stageId === 'summary' && (
                <div className="space-y-5">
                    {content.goldenRules?.length > 0 && (
                        <div>
                            <SectionLabel icon={Award}>Golden Rules & Key Takeaways</SectionLabel>
                            <div className="space-y-2">
                                {content.goldenRules.map((rule, i) => (
                                    <div key={i} className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50/70 border-2 border-amber-200 shadow-2xs">
                                        <span className="text-[#ea580c] font-black text-sm shrink-0">{i + 1}.</span>
                                        <p className="text-xs text-amber-950 font-bold leading-relaxed">{rule}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {connectedQuizzes.length > 0 && (
                        <div>
                            <SectionLabel icon={BookOpen}>Related Class Quizzes</SectionLabel>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {connectedQuizzes.map((q, i) => (
                                    <div key={q.id || i} className="p-4 rounded-2xl bg-orange-50/80 border-2 border-orange-200 shadow-2xs space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs font-black bg-slate-900 text-white px-2 py-0.5 rounded-lg">
                                                PIN: {q.code || q.joinCode}
                                            </span>
                                            <span className="text-[10px] font-black uppercase text-orange-900 bg-orange-100 border border-orange-200 px-2 py-0.5 rounded-full">
                                                {q.difficulty || 'Practice'}
                                            </span>
                                        </div>
                                        <h4 className="text-xs font-black text-[#0f172a] line-clamp-1">{q.title}</h4>
                                        <div className="pt-2 flex items-center justify-between border-t border-orange-200/60">
                                            <span className="text-[11px] text-slate-500 font-bold">{q.questionCount || 5} Questions</span>
                                            <button
                                                type="button"
                                                onClick={() => navigate('/live-room-student/' + (q.code || q.joinCode))}
                                                className="px-3.5 py-1.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                            >
                                                <span>Attempt</span>
                                                <ArrowRight size={12} className="text-white" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {content.cheatSheet?.length > 0 && (
                        <div>
                            <SectionLabel icon={FileText}>Quick Cheat Sheet</SectionLabel>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {content.cheatSheet.map((item, i) => (
                                    <div key={i} className="p-3.5 rounded-2xl bg-white border-2 border-slate-200 shadow-2xs">
                                        <p className="text-xs text-slate-500 font-bold uppercase">{item.property}</p>
                                        <p className="text-xs text-[#0f172a] font-black mt-0.5">{item.cost}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {content.nextTopicsToExplore?.length > 0 && (
                        <div>
                            <SectionLabel icon={ArrowRight}>Recommended Next Topics</SectionLabel>
                            <div className="flex flex-wrap gap-2">
                                {content.nextTopicsToExplore.map((t, i) => (
                                    <span key={i} className="px-3.5 py-1.5 rounded-full text-xs font-black bg-orange-50 border border-orange-200 text-orange-900 shadow-2xs">
                                        {t}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function SectionLabel({ icon: Icon, children }) {
    return (
        <div className="flex items-center gap-2 mb-2">
            {Icon && <Icon size={14} className="text-[#ea580c] shrink-0" />}
            <p className="text-xs font-black uppercase tracking-widest text-[#334155]">{children}</p>
        </div>
    );
}

function ProseTable({ headers = [], rows = [] }) {
    return (
        <div className="overflow-auto rounded-2xl border-2 border-slate-200 shadow-2xs">
            <table className="w-full text-xs">
                <thead>
                    <tr className="bg-slate-100">
                        {headers.map((h, i) => (
                            <th key={i} className="px-3.5 py-3 text-left text-[#0f172a] font-black border-b-2 border-slate-200 whitespace-nowrap uppercase tracking-wider">{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                            {row.map((cell, j) => (
                                <td key={j} className="px-3.5 py-2.5 text-slate-800 border-b border-slate-100 font-semibold">{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default TeachingBoard;
