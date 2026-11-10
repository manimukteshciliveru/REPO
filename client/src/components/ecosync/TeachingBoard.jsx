import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    CheckCircle, XCircle, Loader2, Sparkles, BookOpen, AlertTriangle, ArrowRight,
    Layers, Compass, FileText, Gauge, Code2, Target, Award, Shield, Mic, Search,
    Settings, Lock, Brain, X, Check, Triangle, Diamond, Circle, Square,
    Lightbulb, TrendingUp, PenTool
} from 'lucide-react';
import api from '../../utils/api';
import { ecosyncToast } from '../../utils/ecosyncToast';
import DiagramViewer from './DiagramViewer';
import CodeSnippetViewer from './CodeSnippetViewer';
import WhiteboardCanvas from './WhiteboardCanvas';

const STAGE_ICONS = {
    fundamentals: BookOpen,
    intuition: Sparkles,
    analogy: Layers,
    visual: Compass,
    examples: FileText,
    complexity: Gauge,
    code: Code2,
    mistakes: AlertTriangle,
    practice: Target,
    summary: Award,
};

function getQuestionHints(question, topicName) {
    if (Array.isArray(question?.hints) && question.hints.length >= 3) {
        return question.hints;
    }
    const cleanTopic = topicName || 'this concept';
    const explanation = question?.explanation || '';
    const cleanExpl = explanation.split('.')[0] ? explanation.split('.')[0] + '.' : '';
    return [
        `First Principles: Reflect on the fundamental invariant of ${cleanTopic}. What must always hold true before and after this operation?`,
        `Strategic Elimination: Analyze each option's boundary conditions and how data state changes step-by-step.`,
        cleanExpl ? `Critical Clue: ${cleanExpl} Re-evaluate which choice directly satisfies this rule.` : `Critical Clue: Pay close attention to boundary termination conditions and complexity constraints.`
    ];
}

/**
 * Format C++/Java/Python syntax tokens for high-contrast Line-by-Line Breakdown
 */
function formatBreakdownLine(code = '') {
    if (!code) return null;
    const parts = code.split(/(\b(?:int|float|double|char|bool|void|return|if|else|while|for|class|struct|Node\*|Node|NULL|nullptr|public|private)\b|[\*;&=\-><]+|\b[a-zA-Z_][a-zA-Z0-9_]*\b|\d+)/g);
    return parts.map((part, pIdx) => {
        if (!part) return null;
        if (/^(int|float|double|char|bool|void|return|if|else|while|for|class|struct|public|private)$/.test(part)) {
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

/**
 * TeachingBoard — The main interactive whiteboard renderer.
 * Renders the active curriculum stage with full rich content:
 *   - Syntax blueprints, trace tables, analogies, Mermaid diagrams,
 *     code snippets, mistake labs, MCQ practice, summary cheat sheets.
 */
function TeachingBoard({
    stage,
    sessionId,
    topic,
    userId,
    onMCQComplete,
    adaptiveReExplanation = null,
    isLiveTeaching = false,
    className = '',
    onWhiteboardStroke = null,
    onWhiteboardClear = null,
    syncedStroke = null,
    remoteClearSignal = 0
}) {
    const [mcqAnswers, setMcqAnswers] = useState({});
    const [mcqFeedback, setMcqFeedback] = useState({});
    const [revealedHints, setRevealedHints] = useState({});
    const [adaptiveDifficulty, setAdaptiveDifficulty] = useState('Standard');
    const [correctStreak, setCorrectStreak] = useState(0);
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

    // Defensive normalization of content fields across template versions & LLM outputs
    const rawTextContent = typeof content === 'string' ? content : (content.overview || content.text || content.explanation || content.description || '');
    const physicalAnalogy = content.physicalAnalogy || (content.analogyTitle ? { title: content.analogyTitle, story: content.analogyDescription } : null);
    const conceptMapping = content.conceptMapping || content.conceptMappingTable?.map(m => ({
        realWorld: m.realWorld,
        technical: m.csConcept || m.technical,
        whyItWorks: m.whyItWorks || m.whyItMirrorsIt || '1-to-1 computational mapping'
    })) || [];
    
    // Auto-synthesize diagrams for visual concepts if omitted
    const topicLower = (topic || '').toLowerCase();
    const fallbackTreeMermaid = `graph TD
    Root["Root: 10"] --> Left["Left Child: 5"]
    Root --> Right["Right Child: 15"]
    Left --> L1["Leaf: 2"]
    Left --> L2["Leaf: 8"]
    Right --> R1["Leaf: 12"]
    Right --> R2["Leaf: 20"]
    style Root fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Left fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff
    style Right fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#ffffff`;

    const fallbackDeepLearningMermaid = `graph LR
    Input["Input Tensor\n(H x W x C)"] --> Conv["Conv Layer\n(Feature Extraction)"]
    Conv --> Act["ReLU Activation\nmax(0, x)"]
    Act --> Pool["Max Pooling\n(Downsampling)"]
    Pool --> Dense["Dense Layer\n(Feature Combinations)"]
    Dense --> Softmax["Softmax Layer\n(Class Probabilities)"]
    style Input fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff
    style Conv fill:#ea580c,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Act fill:#f59e0b,stroke:#d97706,stroke-width:2px,color:#ffffff
    style Pool fill:#8b5cf6,stroke:#7c3aed,stroke-width:2px,color:#ffffff
    style Softmax fill:#10b981,stroke:#059669,stroke-width:2px,color:#ffffff`;

    let mermaidDiagram = content.mermaid || content.mermaidCode;
    if (!mermaidDiagram && (stageId === 'visual' || stageId === 'fundamentals')) {
        if (topicLower.includes('tree') || topicLower.includes('bst')) {
            mermaidDiagram = fallbackTreeMermaid;
        } else if (topicLower.includes('deep') || topicLower.includes('neural') || topicLower.includes('cnn')) {
            mermaidDiagram = fallbackDeepLearningMermaid;
        }
    }
    const tieredProblems = content.tieredProblems || content.problems?.map(p => ({
        title: p.title,
        difficulty: (p.level || p.difficulty || 'basic').toLowerCase().replace('level ', '').replace(':', '').trim(),
        description: p.problem || p.description,
        walkthrough: p.walkthrough || (p.solution ? `${p.solution}\n\nExplanation: ${p.explanation || ''}` : p.explanation)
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
        whyItFails: g.consequence || g.whyItFails || 'Violates memory safety contract',
        wrongCode: g.wrongCode,
        correctCode: g.rightCode || g.correctCode
    })) || [];

    // Kahoot signature 4 geometric option themes (Triangle, Diamond, Circle, Square)
    const KAHOOT_OPTION_THEMES = [
        { icon: Triangle, color: '#e21b3c', bg: 'bg-[#e21b3c]' },
        { icon: Diamond,  color: '#1368ce', bg: 'bg-[#1368ce]' },
        { icon: Circle,   color: '#d89e00', bg: 'bg-[#d89e00]' },
        { icon: Square,   color: '#26890c', bg: 'bg-[#26890c]' }
    ];

    // ── MCQ Handler ──
    const handleMCQAnswer = async (question, selectedIndex) => {
        if (mcqAnswers[question.id] !== undefined) return; // Already answered

        setMcqAnswers(prev => ({ ...prev, [question.id]: selectedIndex }));
        const isCorrect = selectedIndex === question.correctIndex;

        if (isCorrect) {
            setCorrectStreak(s => {
                const next = s + 1;
                if (next >= 2) setAdaptiveDifficulty('Advanced');
                else setAdaptiveDifficulty('Standard');
                return next;
            });
            setMcqFeedback(prev => ({
                ...prev,
                [question.id]: { correct: true, explanation: question.explanation }
            }));
        } else {
            setCorrectStreak(0);
            setAdaptiveDifficulty('Foundation');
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
        <div ref={boardContainerRef} className={`relative space-y-6 ${className}`}>

            {/* Stage Header & AI Whiteboard Studio Launcher */}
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

                {/* AI Whiteboard Studio Button — Kahoot Purple 3D Chunky */}
                <button
                    type="button"
                    onClick={() => navigate(`/edusync/whiteboard/${sessionId}`, {
                        state: {
                            sessionId,
                            topic,
                            stage,
                            stageTitle: title,
                            pedagogy
                        }
                    })}
                    className="btn-kahoot-purple flex items-center gap-2 px-5 py-2.5"
                    title="Open clean full-screen AI Whiteboard Studio on an empty canvas"
                >
                    <PenTool size={16} className="text-white" />
                    <span>Open AI Whiteboard Studio</span>
                </button>
            </div>

            {/* Voice Narration Indicator */}
            {voiceNarration && (
                <div className="flex gap-3 px-4 py-3 rounded-2xl bg-orange-50/80 border-2 border-orange-200/80 shadow-2xs">
                    <Mic size={15} className="text-[#ea580c] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#0f172a] font-semibold leading-relaxed italic">{voiceNarration}</p>
                </div>
            )}

            
            {/* Adaptive Re-Explanation Banner (Simple / Analogy / Visual / Example) */}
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
                                Alternate Pedagogical Lens • {adaptiveReExplanation.methodLabel || 'Re-Explanation'}
                            </span>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-full">
                            Adaptive Mode
                        </span>
                    </div>

                    <div className="text-xs text-slate-800 font-medium leading-relaxed whitespace-pre-line space-y-2">
                        {adaptiveReExplanation.explanation}
                    </div>

                    {adaptiveReExplanation.takeaway && (
                        <div className="pt-2 border-t border-orange-200/80 flex items-start gap-2 text-xs font-bold text-amber-950">
                            <Sparkles size={15} className="text-[#ea580c] shrink-0" />
                            <span>{adaptiveReExplanation.takeaway}</span>
                        </div>
                    )}
                </motion.div>
            )}

            {/* ── Universal Structured Concept Card (Ensures Content is NEVER Blank) ── */}
            {rawTextContent && (
                <div className="p-6 rounded-3xl bg-gradient-to-br from-white via-slate-50 to-orange-50/40 border-2 border-slate-200 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-3">
                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ea580c]">
                            <BookOpen size={16} className="text-[#ea580c]" />
                            <span>Core Instructional Theory & Architecture</span>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-full">
                            Pedagogy: {pedagogy || 'W3Schools Standard'}
                        </span>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed whitespace-pre-line space-y-2.5">
                        {rawTextContent}
                    </div>
                </div>
            )}

            {/* ── Interactive Architecture Diagram (For Fundamentals when diagram exists) ── */}
            {mermaidDiagram && stageId === 'fundamentals' && (
                <div className="space-y-3">
                    <SectionLabel icon={Compass}>Interactive Visual Architecture & State Diagram</SectionLabel>
                    <DiagramViewer mermaidCode={mermaidDiagram} caption={content.diagramCaption || `${topic}: Architecture Model`} />
                </div>
            )}

            {/* ── 1. FUNDAMENTALS ── */}
            {stageId === 'fundamentals' && (
                <div className="space-y-5">
                    {content.blueprint && (
                        <div>
                            <SectionLabel icon={FileText}>W3Schools Syntax Blueprint</SectionLabel>
                            <CodeSnippetViewer code={content.blueprint} language="cpp" title="Blueprint" />
                        </div>
                    )}
                    {content.parameters?.length > 0 && (
                        <div>
                            <SectionLabel icon={Settings}>Formal Parameter Table</SectionLabel>
                            <ProseTable
                                headers={['Parameter', 'Type', 'Purpose']}
                                rows={content.parameters.map(p => [p.name, p.type, p.purpose])}
                            />
                        </div>
                    )}
                    {content.preconditions?.length > 0 && (
                        <div>
                            <SectionLabel icon={Lock}>Precondition Assertions</SectionLabel>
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
                    {content.lineByLineExplanation?.length > 0 && (
                        <div>
                            <SectionLabel icon={Search}>Line-by-Line Breakdown</SectionLabel>
                            <div className="space-y-2.5">
                                {content.lineByLineExplanation.map((item, i) => (
                                    <div key={i} className="flex flex-col sm:flex-row items-stretch rounded-2xl overflow-hidden border-2 border-slate-200 shadow-2xs hover:border-slate-300 transition-all">
                                        <div className="sm:w-2/5 bg-[#0b1329] px-4 py-3 font-mono text-xs flex items-center border-b sm:border-b-0 sm:border-r border-slate-800 tracking-wide select-text">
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

            {/* ── 2. INTUITION ── */}
            {stageId === 'intuition' && (
                <div className="space-y-5">
                    {content.invariant && (
                        <div className="px-5 py-4 rounded-2xl bg-amber-50 border-2 border-amber-200 text-xs text-amber-950 font-semibold leading-relaxed shadow-2xs">
                            <span className="font-black text-amber-800 uppercase tracking-wider block mb-1">Algorithmic Invariant</span>
                            {content.invariant}
                        </div>
                    )}
                    {content.traceTable && (
                        <div>
                            <SectionLabel icon={Gauge}>GeeksforGeeks State Dry-Run Table</SectionLabel>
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
                                                    <td key={j} className="px-3.5 py-2.5 text-slate-800 border-b border-slate-100 whitespace-nowrap font-mono font-semibold">{cell}</td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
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
                                <span>Feynman Real-World Physical Model</span>
                            </div>
                            <h3 className="text-lg font-black text-[#0f172a]">{physicalAnalogy.title}</h3>
                            <p className="text-xs sm:text-sm text-slate-700 font-semibold leading-relaxed">{physicalAnalogy.story}</p>
                        </div>
                    )}
                    {conceptMapping?.length > 0 && (
                        <div>
                            <SectionLabel icon={Layers}>1-to-1 Physical to Technical Concept Map</SectionLabel>
                            <ProseTable
                                headers={['Real-World Element', 'Technical Data Component', 'Why It Mirrors It']}
                                rows={conceptMapping.map(m => [m.realWorld, m.technical, m.whyItWorks])}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* ── 4. VISUAL ── */}
            {stageId === 'visual' && (
                <div className="space-y-5">
                    {mermaidDiagram && (
                        <div>
                            <SectionLabel icon={Compass}>Interactive Architecture Diagram</SectionLabel>
                            <DiagramViewer mermaidCode={mermaidDiagram} caption={content.diagramCaption || content.caption} />
                        </div>
                    )}
                    {content.memoryLayout && (
                        <div>
                            <SectionLabel icon={Brain}>Physical Memory Layout (Heap & Stack)</SectionLabel>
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
                    <SectionLabel icon={FileText}>5 Graduated Worked Proofs (Basic → Edge Cases)</SectionLabel>
                    {tieredProblems?.map((prob, i) => (
                        <div key={i} className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-2xs space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-[#0f172a]">Problem #{i + 1}: {prob.title}</span>
                                <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                    prob.difficulty === 'basic' || prob.difficulty === 'easy' ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : prob.difficulty === 'intermediate' || prob.difficulty === 'medium' ? 'bg-blue-100 text-blue-800 border-blue-200'
                                    : 'bg-orange-100 text-orange-800 border-orange-200'
                                }`}>
                                    {prob.difficulty}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 font-semibold">{prob.description}</p>
                            {prob.walkthrough && (
                                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-medium whitespace-pre-wrap">
                                    <span className="font-black text-[#0f172a] block mb-1">Step-by-Step Proof:</span>
                                    {prob.walkthrough}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* ── 6. COMPLEXITY ── */}
            {stageId === 'complexity' && (
                <div className="space-y-5">
                    {complexityMatrix?.length > 0 && (
                        <div>
                            <SectionLabel icon={Gauge}>Big-O Time & Space Complexity Matrix</SectionLabel>
                            <ProseTable
                                headers={['Operation', 'Best Case', 'Average Case', 'Worst Case', 'Space Complexity']}
                                rows={complexityMatrix.map(c => [c.operation, c.best, c.average, c.worst, c.space])}
                            />
                        </div>
                    )}
                    {(content.tradeoffs || content.analysisText) && (
                        <div className="p-5 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs text-slate-700 font-semibold leading-relaxed space-y-2">
                            <span className="font-black text-[#0f172a] block">Architectural Trade-off Analysis:</span>
                            <p>{content.tradeoffs || content.analysisText}</p>
                        </div>
                    )}
                </div>
            )}

            {/* ── 7. PRODUCTION CODE ── */}
            {stageId === 'code' && (
                <div className="space-y-5">
                    <SectionLabel icon={Code2}>Production Multi-Language Code (5 Languages)</SectionLabel>
                    <CodeSnippetViewer languages={content.languages || {}} />
                </div>
            )}

            {/* ── 8. MISTAKES (FAILURE LAB) ── */}
            {stageId === 'mistakes' && (
                <div className="space-y-5">
                    <SectionLabel icon={AlertTriangle}>Common Gotchas & Failure Lab</SectionLabel>
                    {commonGotchas?.map((g, i) => (
                        <div key={i} className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-2xs space-y-3">
                            <div className="flex items-center gap-2">
                                <XCircle size={14} className="text-red-500 shrink-0" />
                                <h4 className="text-xs font-black text-[#0f172a]">{g.mistake}</h4>
                            </div>
                            <p className="text-xs text-slate-600 font-semibold">{g.whyItFails}</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-200 text-red-950">
                                    <span className="font-black text-red-700 block mb-1">Anti-Pattern Code:</span>
                                    <pre className="font-mono text-[11px] whitespace-pre-wrap">{g.wrongCode}</pre>
                                </div>
                                <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-emerald-950">
                                    <span className="font-black text-emerald-700 block mb-1">Corrected Code:</span>
                                    <pre className="font-mono text-[11px] whitespace-pre-wrap">{g.correctCode}</pre>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── 9. PRACTICE (MCQ ARENA) — Only renders in Questions Style mode, NOT in Live Teaching ── */}
            {/* When live teaching somehow lands on the MCQ/practice stage, redirect learner */}
            {stageId === 'practice' && isLiveTeaching && (
                <div className="flex flex-col items-center gap-4 py-10 px-6 rounded-3xl bg-orange-50 border-2 border-orange-200 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-[#ea580c] flex items-center justify-center shadow-md">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l9 20H3L12 2z"/><path d="M12 9v4"/><circle cx="12" cy="17" r="0.5" fill="#ffffff"/></svg>
                    </div>
                    <div className="text-center">
                        <h3 className="text-lg font-black text-slate-900">Questions Arena Not Available Here</h3>
                        <p className="text-sm text-slate-600 mt-1 font-medium">
                            Switch to <strong>Questions Style</strong> from the top bar to access interactive MCQ practice with Socratic AI guidance.
                        </p>
                    </div>
                </div>
            )}

            {stageId === 'practice' && !isLiveTeaching && (
                <div className="space-y-5">
                    <SectionLabel icon={Target}>Checkpoint Arena (5 Interactive Questions)</SectionLabel>
                    {content.questions?.map((question, qIdx) => {
                        const answered = mcqAnswers[question.id] !== undefined;
                        const feedback = mcqFeedback[question.id];
                        const hintsCount = revealedHints[question.id] || 0;
                        const hintsList = getQuestionHints(question, topic);

                        return (
                            <div key={question.id || qIdx} className="p-6 rounded-3xl bg-white border-2 border-slate-200 shadow-sm space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                                            Question {qIdx + 1} of {content.questions.length}
                                        </span>
                                        <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                                            adaptiveDifficulty === 'Advanced'
                                                ? 'bg-purple-100 text-purple-900 border-purple-200'
                                                : adaptiveDifficulty === 'Foundation'
                                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                                                    : 'bg-blue-100 text-blue-900 border-blue-200'
                                        }`}>
                                            <TrendingUp size={11} />
                                            <span>Adaptive Ladder: {adaptiveDifficulty}</span>
                                        </span>
                                    </div>

                                    {/* Progressive Hint Stepper Button — Kahoot 3D Chunky */}
                                    <button
                                        type="button"
                                        onClick={() => handleRequestHint(question.id)}
                                        disabled={answered || hintsCount >= 3}
                                        className={`px-4 py-1.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                                            hintsCount >= 3
                                                ? 'bg-slate-100 text-slate-400 border-2 border-slate-200 border-b-2 border-b-slate-300 cursor-not-allowed'
                                                : hintsCount > 0
                                                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-2 border-amber-300 border-b-4 border-b-amber-400 active:translate-y-1 active:border-b-2 shadow-xs'
                                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-2 border-amber-200 border-b-4 border-b-amber-300 active:translate-y-1 active:border-b-2 shadow-2xs'
                                        }`}
                                    >
                                        <Lightbulb size={13} className={hintsCount > 0 ? 'text-amber-600 fill-amber-500' : 'text-amber-500'} />
                                        <span>
                                            {hintsCount === 0 ? 'Need a Hint?' : hintsCount === 1 ? 'Next Hint (2/3)' : hintsCount === 2 ? 'Final Clue (3/3)' : 'All 3 Hints Unlocked'}
                                        </span>
                                        <div className="flex items-center gap-0.5 ml-1">
                                            {[1, 2, 3].map(step => (
                                                <span
                                                    key={step}
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                        hintsCount >= step ? 'bg-amber-600' : 'bg-slate-300'
                                                    }`}
                                                />
                                            ))}
                                        </div>
                                    </button>
                                </div>

                                <p className="text-sm sm:text-base font-black text-[#0f172a] leading-snug">
                                    {question.question}
                                </p>

                                {/* Unlocked Progressive Scaffolding Hints */}
                                <AnimatePresence>
                                    {hintsCount > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="p-4 rounded-2xl bg-amber-50/90 border-2 border-amber-200/90 space-y-2.5 overflow-hidden"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <Lightbulb size={14} className="text-amber-600" />
                                                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                                                        Progressive Conceptual Scaffolding ({hintsCount}/3)
                                                    </span>
                                                </div>
                                                <span className="text-[10px] font-bold text-amber-800 italic">
                                                    Formulate your hypothesis without answer leakage
                                                </span>
                                            </div>

                                            <div className="space-y-2">
                                                {hintsCount >= 1 && (
                                                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200 text-xs">
                                                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md mr-2">
                                                            Tier 1: Intuition
                                                        </span>
                                                        <span className="font-medium text-slate-800">{hintsList[0]}</span>
                                                    </div>
                                                )}
                                                {hintsCount >= 2 && (
                                                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200 text-xs">
                                                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md mr-2">
                                                            Tier 2: Invariant
                                                        </span>
                                                        <span className="font-medium text-slate-800">{hintsList[1]}</span>
                                                    </div>
                                                )}
                                                {hintsCount >= 3 && (
                                                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200 text-xs">
                                                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md mr-2">
                                                            Tier 3: Key Clue
                                                        </span>
                                                        <span className="font-medium text-slate-800">{hintsList[2]}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {question.options?.map((opt, optIdx) => {
                                        const isSelected = mcqAnswers[question.id] === optIdx;
                                        const isCorrect = optIdx === question.correctIndex;
                                        const theme = KAHOOT_OPTION_THEMES[optIdx % 4];
                                        const ShapeIcon = theme.icon;

                                        // Kahoot chunky tactile answer styling — 3D Press Buttons
                                        let btnClass = 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-900 hover:bg-slate-50 hover:border-slate-300 hover:border-b-slate-400 active:translate-y-1 active:border-b-2 shadow-xs';
                                        if (answered) {
                                            if (isCorrect) {
                                                btnClass = 'bg-emerald-600 border-2 border-emerald-700 border-b-4 border-b-emerald-800 text-white shadow-md';
                                            } else if (isSelected) {
                                                btnClass = 'bg-rose-600 border-2 border-rose-700 border-b-4 border-b-rose-800 text-white shadow-md';
                                            } else {
                                                btnClass = 'bg-slate-100 border-2 border-slate-200 border-b-2 border-b-slate-300 text-slate-400 opacity-40 grayscale cursor-not-allowed';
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

                                {/* Misconception Diagnostic Card */}
                                <AnimatePresence>
                                    {feedback && !feedback.correct && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 5 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-xs text-amber-950 space-y-2"
                                        >
                                            {feedback.misconception && (
                                                <p className="font-black text-amber-900">
                                                    Diagnosed Cognitive Misconception: <span className="font-semibold text-slate-800">{feedback.misconception}</span>
                                                </p>
                                            )}
                                            {feedback.reTeachingAdvice && (
                                                <p className="font-semibold text-slate-800">
                                                    <span className="font-black text-amber-900">Re-Teaching Advice:</span> {feedback.reTeachingAdvice}
                                                </p>
                                            )}
                                            <p className="text-slate-600 font-medium">{feedback.explanation}</p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {diagnosing === question.id && (
                                    <div className="flex items-center gap-2 text-xs font-bold text-[#ea580c] pt-1">
                                        <Loader2 size={13} className="animate-spin" />
                                        <span>Diagnosing cognitive misconception...</span>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Completion Action Banner (Retry Missed / Retake All) */}
                    {content.questions?.length > 0 && content.questions.every(q => mcqAnswers[q.id] !== undefined) && (
                        <div className="p-6 rounded-3xl bg-slate-900 text-white border-2 border-slate-800 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="space-y-1 text-left">
                                <span className="text-xs font-black uppercase tracking-wider text-amber-400">Checkpoint Results</span>
                                <p className="text-sm font-bold text-slate-200">
                                    Score: {content.questions.filter(q => mcqAnswers[q.id] === q.correctIndex).length} / {content.questions.length} Correct
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const newAnswers = { ...mcqAnswers };
                                        const newFeedback = { ...mcqFeedback };
                                        content.questions.forEach(q => {
                                            if (newAnswers[q.id] !== q.correctIndex) {
                                                delete newAnswers[q.id];
                                                delete newFeedback[q.id];
                                            }
                                        });
                                        setMcqAnswers(newAnswers);
                                        setMcqFeedback(newFeedback);
                                    }}
                                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl border-b-4 border-amber-700 active:translate-y-1 active:border-b-0 transition-all cursor-pointer shadow-sm"
                                >
                                    Retry Missed
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMcqAnswers({});
                                        setMcqFeedback({});
                                        setRevealedHints({});
                                        setCorrectStreak(0);
                                        setAdaptiveDifficulty('Standard');
                                    }}
                                    className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider rounded-2xl border-2 border-white/20 border-b-4 border-b-white/40 active:translate-y-1 active:border-b-2 transition-all cursor-pointer shadow-sm"
                                >
                                    Retake All
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ── 10. SUMMARY ── */}
            {stageId === 'summary' && (
                <div className="space-y-5">
                    {content.goldenRules?.length > 0 && (
                        <div>
                            <SectionLabel icon={Award}>5 Golden Rules to Never Forget</SectionLabel>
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
                    
                    {/* Real Faculty Quizzes & Assignments */}
                    {connectedQuizzes.length > 0 && (
                        <div>
                            <SectionLabel icon={BookOpen}>Real Faculty Quizzes & Assignments</SectionLabel>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {connectedQuizzes.map((q, i) => (
                                    <div
                                        key={q.id || i}
                                        className="p-4 rounded-2xl bg-orange-50/80 border-2 border-orange-200 shadow-2xs space-y-2 hover:border-orange-300 transition-all"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs font-black bg-slate-900 text-white px-2 py-0.5 rounded-lg border border-slate-800">
                                                PIN: {q.joinCode}
                                            </span>
                                            <span className="text-[10px] font-black uppercase text-orange-900 bg-orange-100 border border-orange-200 px-2 py-0.5 rounded-full">
                                                {q.difficulty || 'Medium'}
                                            </span>
                                        </div>
                                        <h4 className="text-xs font-black text-[#0f172a] line-clamp-1">{q.title}</h4>
                                        <div className="pt-2 flex items-center justify-between border-t border-orange-200/60">
                                            <span className="text-[11px] text-slate-500 font-bold">{q.questionCount || 5} Questions</span>
                                            <button
                                                type="button"
                                                onClick={() => navigate('/live-room-student/' + q.joinCode)}
                                                className="px-3.5 py-1.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-1 cursor-pointer border-none"
                                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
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
                                        <p className="text-xs text-[#0f172a] font-mono font-black mt-0.5">{item.cost}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {content.nextTopicsToExplore?.length > 0 && (
                        <div>
                            <SectionLabel icon={ArrowRight}>Explore Downstream Next</SectionLabel>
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

// ── Helpers ───────────────────────────────────────────────────────────────────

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
                                <td key={j} className="px-3.5 py-2.5 text-slate-800 border-b border-slate-100 font-mono font-semibold">{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default TeachingBoard;
