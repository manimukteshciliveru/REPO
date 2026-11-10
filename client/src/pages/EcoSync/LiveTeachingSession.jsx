import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, ArrowRight, Loader2, Trophy, RefreshCw, BookOpen, Sparkles,
    CheckCircle2, AlertTriangle, MessageSquare, Zap, Target, Send, Bot,
    Radio, Users, Copy, Check, Download, Keyboard, HelpCircle, X,
    Lightbulb, CheckCircle, XCircle, Triangle, Diamond, Circle, Square, Layers, Gauge, Code2, PenTool
} from 'lucide-react';
import api from '../../utils/api';
import socket from '../../utils/socket';
import AuthContext from '../../context/AuthContext';
import { useAiVoice } from '../../hooks/useAiVoice';
import { ecosyncToast } from '../../utils/ecosyncToast';

import TeachingBoard from '../../components/ecosync/TeachingBoard';
import StudentControls from '../../components/ecosync/StudentControls';
import ConceptRadar from '../../components/ecosync/ConceptRadar';
import DoubtsChat from '../../components/ecosync/DoubtsChat';
import StudentAnalyticsModal from '../../components/ecosync/StudentAnalyticsModal';
import DiagramViewer from '../../components/ecosync/DiagramViewer';
import CodeSnippetViewer from '../../components/ecosync/CodeSnippetViewer';

/**
 * LiveTeachingSession — Production-scale 10-stage virtual classroom orchestrator.
 * Features:
 *   - Multimodal stage progression & Web Speech narration
 *   - Real-time classroom broadcast synchronization via Socket.IO
 *   - Interactive whiteboard with vector arrows, rectangles & per-stage history
 *   - One-click comprehensive study guide Markdown export
 *   - Full presentation keyboard navigation shortcuts
 */
function LiveTeachingSession() {
    const { id: sessionId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useContext(AuthContext);

    // ── Session State ──
    const [session, setSession] = useState(location.state?.session || null);
    const [curriculum, setCurriculum] = useState(location.state?.curriculum || null);
    const initialMode = location.state?.session?.mode === 'practice' ? 'practice' :
        (location.state?.session?.mode === 'chatgpt' || location.state?.session?.mode === 'content') ? 'chatgpt' :
        'live_teacher';
    const [activeViewMode, setActiveViewMode] = useState(initialMode);
    const [currentStageIndex, setCurrentStageIndex] = useState(location.state?.initialStageIndex || 0);
    const [loading, setLoading] = useState(!location.state?.session);
    const [error, setError] = useState(null);

    // ── Classroom Broadcast State ──
    const searchParams = new URLSearchParams(location.search);
    const initialPinParam = searchParams.get('broadcastPin') || location.state?.broadcastPin || null;

    const [broadcastPin, setBroadcastPin] = useState(initialPinParam);
    const [isBroadcasting, setIsBroadcasting] = useState(false);
    const [isStudentSynced, setIsStudentSynced] = useState(!!initialPinParam);
    const [hostTeacherName, setHostTeacherName] = useState(location.state?.hostTeacherName || 'Instructor');
    const [connectedStudentsCount, setConnectedStudentsCount] = useState(0);
    const [copiedPin, setCopiedPin] = useState(false);
    const [syncedStroke, setSyncedStroke] = useState(null);
    const [remoteClearSignal, setRemoteClearSignal] = useState(0);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);

    // ── ChatGPT Conversational Tutor State (Persisted in sessionStorage) ──
    const [tutorMessages, setTutorMessages] = useState(() => {
        try {
            const saved = sessionStorage.getItem(`ecosync_tutor_${sessionId || 'default'}`);
            return saved ? JSON.parse(saved) : [];
        } catch (_) {
            return [];
        }
    });
    const [tutorInput, setTutorInput] = useState('');
    const [tutorLoading, setTutorLoading] = useState(false);
    const tutorEndRef = useRef(null);

    // ── Questions Style (Interactive Socratic Guidance) State ──
    const [activePracticeQIdx, setActivePracticeQIdx] = useState(0);
    const [practiceAnswers, setPracticeAnswers] = useState({});
    const [practiceHints, setPracticeHints] = useState({});
    const [socraticChats, setSocraticChats] = useState({});
    const [socraticInput, setSocraticInput] = useState('');
    const [socraticLoading, setSocraticLoading] = useState(false);

    useEffect(() => {
        if (sessionId && tutorMessages.length > 0) {
            try {
                sessionStorage.setItem(`ecosync_tutor_${sessionId}`, JSON.stringify(tutorMessages));
            } catch (_) {}
        }
    }, [sessionId, tutorMessages]);

    // ── Auto-Advance State ──
    const [autoAdvance, setAutoAdvance] = useState(false);
    const autoAdvanceRef = useRef(false);
    autoAdvanceRef.current = autoAdvance;
    const goToStageRef = useRef(null);

    // ── Analytics ──
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [mcqResults, setMcqResults] = useState({});
    const [stageStartTime, setStageStartTime] = useState(Date.now());
    const [isMuted, setIsMuted] = useState(false);
    const [isReExplaining, setIsReExplaining] = useState(false);
    const [adaptiveReExplanation, setAdaptiveReExplanation] = useState(null);

    // ── Voice ──
    const { isSpeaking, isPaused, speechRate, setSpeechRate, speak, pause, resume, stop, setLanguage } = useAiVoice(session?.language || 'en');

    useEffect(() => {
        if (session?.language && setLanguage) {
            setLanguage(session.language);
        }
    }, [session?.language, setLanguage]);

    const stageTimerRef = useRef(null);
    const stages = curriculum?.stages || [];
    // In Live Teaching mode, the 'practice' MCQ stage is handled exclusively in Questions Style (practice mode).
    // The live teacher sees only conceptual stages (1-8 + 10).
    const liveTeachingStages = stages.filter(s => s.id !== 'practice');
    const currentStage = stages[currentStageIndex] || null;
    const topic = session?.topic || 'Computer Science';

    // ── Load session if navigated directly ──
    useEffect(() => {
        if (!session && sessionId) {
            setLoading(true);
            api.get(`/edusync/session/${sessionId}`)
                .then(res => {
                    const s = res.data?.session;
                    if (!s) throw new Error('Session not found');
                    setSession(s);
                    setCurriculum(s.curriculum);
                    if (s.mode === 'practice') {
                        setActiveViewMode('practice');
                        const pIdx = (s.curriculum?.stages || []).findIndex(st => st.id === 'practice');
                        setCurrentStageIndex(pIdx !== -1 ? pIdx : 0);
                    } else if (s.mode === 'chatgpt' || s.mode === 'content') {
                        setActiveViewMode('chatgpt');
                        setCurrentStageIndex(0);
                    } else {
                        setActiveViewMode('live_teacher');
                        setCurrentStageIndex(s.currentStageIndex || 0);
                    }
                })
                .catch(err => setError(err.message || 'Failed to load session'))
                .finally(() => setLoading(false));
        }
    }, [sessionId, session]);

    // ── Auto-narrate on stage change (Only in Live Teaching mode) ──
    useEffect(() => {
        if (!currentStage || isMuted || activeViewMode !== 'live_teacher') return;

        const t = setTimeout(() => {
            const narration = currentStage.voiceNarration;
            if (narration) {
                speak(narration, () => {
                    if (autoAdvanceRef.current && currentStageIndex < (stages.length - 1)) {
                        setTimeout(() => {
                            if (autoAdvanceRef.current) {
                                goToStageRef.current?.(currentStageIndex + 1);
                            }
                        }, 1200);
                    }
                });
            }
        }, 500);

        return () => {
            clearTimeout(t);
            stop();
        };
    }, [currentStageIndex, curriculum, isMuted, activeViewMode, stages.length, speak, stop, currentStage]);

    // ── Send Doubt / Q&A to Conversational Tutor ──
    const sendTutorQuestion = async (customPrompt) => {
        const text = (customPrompt || tutorInput).trim();
        if (!text || tutorLoading) return;

        const userMsg = { role: 'user', text, ts: Date.now() };
        setTutorMessages(prev => [...prev, userMsg]);
        setTutorInput('');
        setTutorLoading(true);

        // If in broadcast mode as student, notify instructor of doubt
        if (isStudentSynced && broadcastPin && socket.connected) {
            socket.emit('edusync_broadcast_doubt', {
                pin: broadcastPin,
                studentName: user?.username || 'Student',
                doubt: text,
                stageIndex: currentStageIndex
            });
        }

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId,
                doubt: text,
                currentStageIndex,
                mode: activeViewMode
            });
            const answer = res.data?.resolution?.answer || 'Let us examine this step by step.';
            setTutorMessages(prev => [...prev, { role: 'ai', text: answer, ts: Date.now() }]);
        } catch (_) {
            setTutorMessages(prev => [...prev, { role: 'ai', text: 'Connection issue — please rephrase or ask again in a moment.', ts: Date.now() }]);
        } finally {
            setTutorLoading(false);
            setTimeout(() => tutorEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
        }
    };

    // ── Questions Style: Socratic Selection & Guidance Handlers ──
    const handlePracticeRequestHint = (qIdx) => {
        setPracticeHints(prev => {
            const current = prev[qIdx] || 0;
            return { ...prev, [qIdx]: Math.min(3, current + 1) };
        });
    };

    const handlePracticeSelectAnswer = async (qIdx, optIdx, question) => {
        if (practiceAnswers[qIdx] !== undefined) return;
        setPracticeAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
        const isCorrect = optIdx === question.correctIndex;
        const selectedText = question.options?.[optIdx] || `Option ${optIdx + 1}`;
        const correctText = question.options?.[question.correctIndex] || `Option ${question.correctIndex + 1}`;

        let initialGuidance = '';
        if (isCorrect) {
            initialGuidance = `🎉 **Outstanding! That is the correct answer.**\n\n**Why this holds:** ${question.explanation || 'You preserved the fundamental invariant of this concept.'}\n\n💡 **Deeper Insight:** Notice how this principle prevents edge-case failures as computational scale increases.\n\nAsk any clarifying question below to deepen your understanding, or proceed to the next challenge!`;
        } else {
            initialGuidance = `🤔 **Not quite, but this is a very common and instructive mistake.**\n\nYou chose: *"${selectedText}"*.\n\n**The Conceptual Trap:** Many learners pick this because it seems intuitively direct. However, in **${topic}**, this violates the core execution contract.\n\n**The Correct Principle:** The accurate approach is *"${correctText}"*. ${question.explanation || ''}\n\n**Socratic Question for You:** What do you think happens to memory or state transitions when we apply "${correctText}" instead? Ask me anything below to explore together!`;
        }

        setSocraticChats(prev => ({
            ...prev,
            [qIdx]: [{ role: 'ai', text: initialGuidance, ts: Date.now() }]
        }));
    };

    const sendSocraticDoubt = async (qIdx, question) => {
        const text = socraticInput.trim();
        if (!text || socraticLoading) return;
        setSocraticChats(prev => ({
            ...prev,
            [qIdx]: [...(prev[qIdx] || []), { role: 'user', text, ts: Date.now() }]
        }));
        setSocraticInput('');
        setSocraticLoading(true);

        try {
            const res = await api.post('/edusync/doubt', {
                sessionId,
                doubt: `[Practice Context on Question: "${question.question}"] Student asks: "${text}"`,
                currentStageIndex: stages.findIndex(s => s.id === 'practice') !== -1 ? stages.findIndex(s => s.id === 'practice') : currentStageIndex,
                mode: 'practice'
            });
            const answer = res.data?.resolution?.answer || 'Let us trace the core state transition step-by-step.';
            setSocraticChats(prev => ({
                ...prev,
                [qIdx]: [...(prev[qIdx] || []), { role: 'ai', text: answer, ts: Date.now() }]
            }));
        } catch (_) {
            setSocraticChats(prev => ({
                ...prev,
                [qIdx]: [...(prev[qIdx] || []), { role: 'ai', text: 'Connection issue — could you please rephrase your question?', ts: Date.now() }]
            }));
        } finally {
            setSocraticLoading(false);
        }
    };

    // ── Track time on stage for analytics ──
    useEffect(() => {
        setStageStartTime(Date.now());
        return () => {
            if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
        };
    }, [currentStageIndex]);

    // ── Persist stage progress ──
    const persistStageProgress = useCallback(async (stageIndex, extra = {}) => {
        const timeSpentSeconds = Math.round((Date.now() - stageStartTime) / 1000);
        try {
            await api.post(`/edusync/session/${sessionId}/progress`, {
                stageIndex,
                completed: true,
                timeSpentSeconds,
                ...extra
            });
        } catch (_) {}
    }, [sessionId, stageStartTime]);

    // ── Stage Navigation ──
    const goToStage = useCallback(async (targetIndex) => {
        if (targetIndex < 0 || targetIndex >= stages.length) return;

        // In Live Teaching mode, skip over the 'practice' (MCQ) stage so students never encounter MCQs during lecture
        let effectiveTarget = targetIndex;
        if (activeViewMode === 'live_teacher' && stages[targetIndex]?.id === 'practice') {
            if (targetIndex > currentStageIndex) {
                effectiveTarget = targetIndex + 1 < stages.length ? targetIndex + 1 : targetIndex;
            } else {
                effectiveTarget = targetIndex - 1 >= 0 ? targetIndex - 1 : 0;
            }
        }
        if (effectiveTarget < 0 || effectiveTarget >= stages.length) return;

        stop(); // Stop current narration

        // If teacher is broadcasting, sync stage to all connected students
        if (isBroadcasting && broadcastPin && socket.connected) {
            socket.emit('edusync_stage_change', {
                pin: broadcastPin,
                stageIndex: effectiveTarget
            });
        }

        await persistStageProgress(currentStageIndex);

        setCurrentStageIndex(effectiveTarget);
        setAdaptiveReExplanation(null);

        if (effectiveTarget === stages.length - 1) {
            setTimeout(() => ecosyncToast.conceptMastered(topic), 800);
        }
    }, [currentStageIndex, stages, topic, stop, persistStageProgress, isBroadcasting, broadcastPin, activeViewMode]);

    goToStageRef.current = goToStage;

    const handleNextStage = useCallback(() => goToStage(currentStageIndex + 1), [goToStage, currentStageIndex]);
    const handlePrevStage = useCallback(() => goToStage(currentStageIndex - 1), [goToStage, currentStageIndex]);

    // ── Socket Broadcast Handlers (Teacher & Student) ──
    useEffect(() => {
        if (!socket.connected) {
            socket.connect();
        }

        // If entered with broadcast PIN, join student room
        if (initialPinParam && !isBroadcasting) {
            socket.emit('edusync_join_broadcast', {
                pin: initialPinParam,
                studentName: user?.username || 'Student',
                studentId: user?.id || 'guest'
            }, (res) => {
                if (res?.success) {
                    setIsStudentSynced(true);
                    setBroadcastPin(res.pin);
                    setHostTeacherName(res.teacherName || 'Instructor');
                    if (res.stageIndex !== undefined) {
                        setCurrentStageIndex(res.stageIndex);
                    }
                    ecosyncToast.stageUnlocked(`Synchronized with ${res.teacherName || 'Instructor'}'s Broadcast`);
                } else {
                    ecosyncToast.doubtFailed(res?.error || 'Broadcast room unavailable');
                }
            });
        }

        // Student listener: Stage synced from instructor
        const handleStageSynced = ({ stageIndex }) => {
            if (stageIndex !== undefined) {
                stop();
                setCurrentStageIndex(stageIndex);
            }
        };

        // Student listener: Whiteboard stroke mirrored from instructor
        const handleStrokeSynced = ({ stroke, stageId }) => {
            setSyncedStroke({ stroke, stageId });
        };

        // Student listener: Whiteboard clear mirrored
        const handleClearSynced = () => {
            setRemoteClearSignal(s => s + 1);
        };

        // Teacher listener: Attendee joined
        const handleAttendeeJoined = ({ studentName, totalStudents }) => {
            setConnectedStudentsCount(totalStudents);
            ecosyncToast.stageUnlocked(`${studentName} joined the broadcast`);
        };

        // Teacher listener: Attendee left
        const handleAttendeeLeft = ({ totalStudents }) => {
            setConnectedStudentsCount(totalStudents);
        };

        // Teacher listener: Student doubt alert
        const handleTeacherDoubtAlert = ({ studentName, doubt, stageIndex }) => {
            ecosyncToast.doubtAnswered(`[Live Question from ${studentName} - Stage ${stageIndex + 1}]: "${doubt}"`);
        };

        // Session ended
        const handleBroadcastEnded = ({ message }) => {
            setIsStudentSynced(false);
            setBroadcastPin(null);
            alert(message || 'The instructor has concluded the broadcast.');
        };

        socket.on('edusync_stage_synced', handleStageSynced);
        socket.on('edusync_whiteboard_stroke_synced', handleStrokeSynced);
        socket.on('edusync_whiteboard_clear_synced', handleClearSynced);
        socket.on('edusync_attendee_joined', handleAttendeeJoined);
        socket.on('edusync_attendee_left', handleAttendeeLeft);
        socket.on('edusync_teacher_doubt_alert', handleTeacherDoubtAlert);
        socket.on('edusync_broadcast_ended', handleBroadcastEnded);

        return () => {
            socket.off('edusync_stage_synced', handleStageSynced);
            socket.off('edusync_whiteboard_stroke_synced', handleStrokeSynced);
            socket.off('edusync_whiteboard_clear_synced', handleClearSynced);
            socket.off('edusync_attendee_joined', handleAttendeeJoined);
            socket.off('edusync_attendee_left', handleAttendeeLeft);
            socket.off('edusync_teacher_doubt_alert', handleTeacherDoubtAlert);
            socket.off('edusync_broadcast_ended', handleBroadcastEnded);
        };
    }, [initialPinParam, isBroadcasting, user?.username, user?.id, stop]);

    // Teacher: Start Broadcast
    const handleStartBroadcast = () => {
        if (!socket.connected) socket.connect();

        socket.emit('edusync_create_broadcast', {
            sessionId,
            topic,
            stageIndex: currentStageIndex,
            teacherName: user?.username || 'Instructor'
        }, (res) => {
            if (res?.success) {
                setBroadcastPin(res.pin);
                setIsBroadcasting(true);
                ecosyncToast.conceptMastered(`Classroom Broadcast Active! PIN: ${res.pin}`);
            } else {
                ecosyncToast.doubtFailed(res?.error || 'Failed to start broadcast');
            }
        });
    };

    // Teacher: End Broadcast
    const handleEndBroadcast = () => {
        if (broadcastPin && socket.connected) {
            socket.emit('edusync_end_broadcast', { pin: broadcastPin });
        }
        setIsBroadcasting(false);
        setBroadcastPin(null);
        setConnectedStudentsCount(0);
        ecosyncToast.conceptMastered('Broadcast ended.');
    };

    // Copy PIN to clipboard
    const handleCopyPin = () => {
        if (!broadcastPin) return;
        navigator.clipboard.writeText(broadcastPin);
        setCopiedPin(true);
        setTimeout(() => setCopiedPin(false), 2000);
    };

    // Teacher Whiteboard Stroke Broadcaster
    const handleTeacherWhiteboardStroke = useCallback((stroke) => {
        if (isBroadcasting && broadcastPin && socket.connected) {
            socket.emit('edusync_whiteboard_stroke', {
                pin: broadcastPin,
                stroke,
                stageId: currentStage?.id
            });
        }
    }, [isBroadcasting, broadcastPin, currentStage?.id]);

    const handleTeacherWhiteboardClear = useCallback(() => {
        if (isBroadcasting && broadcastPin && socket.connected) {
            socket.emit('edusync_whiteboard_clear', {
                pin: broadcastPin,
                stageId: currentStage?.id
            });
        }
    }, [isBroadcasting, broadcastPin, currentStage?.id]);

    // ── Export Comprehensive Study Guide (Markdown) ──
    const handleExportStudyGuide = useCallback(() => {
        if (!curriculum) return;
        const dateStr = new Date().toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });

        let md = `# ${topic} — Complete EduSync Master Study Guide\n\n`;
        md += `> **Generated on:** ${dateStr}  \n`;
        md += `> **Session ID:** \`${sessionId || 'local'}\`  \n`;
        md += `> **Difficulty Target:** ${session?.level || 'Standard'} | **Language:** ${session?.language || 'en'}\n\n`;

        if (session?.prerequisites && session.prerequisites.length > 0) {
            md += `## Concept Prerequisites & Knowledge Radar\n\n`;
            session.prerequisites.forEach(p => {
                const name = typeof p === 'string' ? p : (p.name || p.topic || JSON.stringify(p));
                const status = p.mastered ? 'Mastered' : 'Recommended Review';
                md += `- **${name}**: ${status}\n`;
            });
            md += `\n---\n\n`;
        }

        md += `## Table of Contents\n\n`;
        stages.forEach((st, idx) => {
            md += `${idx + 1}. [Stage ${idx + 1}: ${st.title} (${st.pedagogy})](#stage-${idx + 1})\n`;
        });
        md += `\n---\n\n`;

        stages.forEach((st, idx) => {
            md += `## Stage ${idx + 1}: ${st.title}\n`;
            md += `**Pedagogical Model:** ${st.pedagogy || 'Conceptual Blueprint'}  \n\n`;

            if (st.voiceNarration) {
                md += `### Lecture Narration & Core Insights\n\n`;
                md += `> "${st.voiceNarration}"\n\n`;
            }

            if (st.content) {
                md += `### Architectural Breakdown\n\n`;
                md += `${st.content}\n\n`;
            }

            if (st.parameters && st.parameters.length > 0) {
                md += `### Parameter & Specification Matrix\n\n`;
                md += `| Parameter | Type | Invariant / Description |\n`;
                md += `| :--- | :--- | :--- |\n`;
                st.parameters.forEach(p => {
                    md += `| \`${p.name || '-'}\` | \`${p.type || '-'}\` | ${p.description || p.desc || '-'} |\n`;
                });
                md += `\n`;
            }

            if (st.feynmanAnalogy) {
                md += `### Feynman Real-World Analogy\n\n`;
                const story = typeof st.feynmanAnalogy === 'string' ? st.feynmanAnalogy :
                    (st.feynmanAnalogy.story || st.feynmanAnalogy.mapping || JSON.stringify(st.feynmanAnalogy));
                md += `${story}\n\n`;
            }

            if (st.dryRunTable && st.dryRunTable.rows && st.dryRunTable.rows.length > 0) {
                md += `### Step-by-Step State Execution Trace\n\n`;
                const headers = st.dryRunTable.headers || Object.keys(st.dryRunTable.rows[0]);
                md += `| ${headers.join(' | ')} |\n`;
                md += `| ${headers.map(() => ':---').join(' | ')} |\n`;
                st.dryRunTable.rows.forEach(r => {
                    const values = Array.isArray(r) ? r : headers.map(h => r[h] !== undefined ? r[h] : '-');
                    md += `| ${values.join(' | ')} |\n`;
                });
                md += `\n`;
            }

            if (st.mermaidDiagram) {
                md += `### Visual Architecture Diagram\n\n`;
                md += `\`\`\`mermaid\n${st.mermaidDiagram}\n\`\`\`\n\n`;
            }

            if (st.codeSnippets && st.codeSnippets.length > 0) {
                md += `### Polyglot Code Implementation\n\n`;
                st.codeSnippets.forEach(cs => {
                    md += `#### ${(cs.language || 'Code')} Implementation\n\n`;
                    md += `\`\`\`${(cs.language || 'text').toLowerCase()}\n${cs.code || cs.content || ''}\n\`\`\`\n\n`;
                });
            }

            if (st.mistakeLab && st.mistakeLab.length > 0) {
                md += `### Mistake Lab & Anti-Patterns\n\n`;
                md += `| Anti-Pattern (Mistake) | Why It Fails | Correct Pattern |\n`;
                md += `| :--- | :--- | :--- |\n`;
                st.mistakeLab.forEach(m => {
                    md += `| ${m.wrong || m.antiPattern || '-'} | ${m.why || m.reason || '-'} | ${m.correct || m.solution || '-'} |\n`;
                });
                md += `\n`;
            }

            if (st.mcqQuestions && st.mcqQuestions.length > 0) {
                md += `### Practice & Diagnostic Arena\n\n`;
                st.mcqQuestions.forEach((q, qIdx) => {
                    md += `**Q${qIdx + 1}: ${q.question}**\n\n`;
                    (q.options || []).forEach((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctAnswer || opt === q.correctAnswer;
                        md += `- [${isCorrect ? 'x' : ' '}] Option ${optIdx + 1}: ${opt}\n`;
                    });
                    if (q.explanation) {
                        md += `\n*Explanation:* ${q.explanation}\n`;
                    }
                    md += `\n`;
                });
            }

            if (st.takeaways && st.takeaways.length > 0) {
                md += `### Key Takeaways & Cheat-Sheet\n\n`;
                st.takeaways.forEach(tk => {
                    md += `- ${tk}\n`;
                });
                md += `\n`;
            }

            md += `---\n\n`;
        });

        md += `\n*Generated by EduSync Virtual Classroom Engine — Zero-cost, Zero-latency In-Memory Architecture.*\n`;

        const blob = new Blob(['\ufeff' + md], { type: 'text/markdown;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${topic.replace(/[^a-zA-Z0-9_-]/g, '_')}_EduSync_Study_Guide.md`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        ecosyncToast.conceptMastered('Study Guide exported successfully!');
    }, [curriculum, topic, sessionId, session, stages]);

    // ── Global Keyboard Shortcuts ──
    useEffect(() => {
        const handleKeyDown = (e) => {
            const tag = e.target?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea') return;

            if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
                e.preventDefault();
                handleNextStage();
            } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'h') {
                e.preventDefault();
                handlePrevStage();
            } else if (e.key === ' ') {
                e.preventDefault();
                if (isSpeaking) {
                    isPaused ? resume() : pause();
                } else if (currentStage?.voiceNarration && !isMuted) {
                    speak(currentStage.voiceNarration);
                }
            } else if (e.key.toLowerCase() === 'm') {
                e.preventDefault();
                setIsMuted(prev => !prev);
                if (isSpeaking) stop();
            } else if (e.key === '1') {
                e.preventDefault();
                setActiveViewMode('chatgpt');
                stop();
            } else if (e.key === '2') {
                e.preventDefault();
                setActiveViewMode('live_teacher');
            } else if (e.key === '3') {
                e.preventDefault();
                setActiveViewMode('practice');
                const pIdx = stages.findIndex(s => s.id === 'practice');
                if (pIdx !== -1) goToStage(pIdx);
                stop();
            } else if (e.key.toLowerCase() === 'e') {
                e.preventDefault();
                handleExportStudyGuide();
            } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
                e.preventDefault();
                setShowShortcutsModal(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleNextStage, handlePrevStage, isSpeaking, isPaused, resume, pause, speak, stop, isMuted, currentStage, stages, goToStage, handleExportStudyGuide]);

    const handleReExplainMethod = async (method = 'simple') => {
        stop();

        if (method === 'same') {
            setAdaptiveReExplanation(null);
            setTimeout(() => {
                if (currentStage?.voiceNarration && !isMuted) {
                    speak(currentStage.voiceNarration);
                }
            }, 200);
            return;
        }

        setIsReExplaining(true);
        try {
            const res = await api.post('/edusync/re-explain', {
                sessionId,
                stageIndex: currentStageIndex,
                stageId: currentStage?.id,
                topic,
                method,
                language: session?.language || 'en'
            });

            if (res.data?.success && res.data?.reExplanation) {
                const re = res.data.reExplanation;
                setAdaptiveReExplanation(re);
                ecosyncToast.stageUnlocked(re.methodLabel || 'Adaptive Explanation');

                setTimeout(() => {
                    if (re.voiceNarration && !isMuted) {
                        speak(re.voiceNarration);
                    }
                }, 300);
            }
        } catch (err) {
            console.warn('Re-explain error:', err);
            if (currentStage?.voiceNarration && !isMuted) {
                speak(currentStage.voiceNarration);
            }
        } finally {
            setIsReExplaining(false);
        }
    };

    const handleReExplain = () => {
        stop();
        setTimeout(() => {
            if (currentStage?.voiceNarration && !isMuted) {
                speak(currentStage.voiceNarration);
            }
        }, 200);
    };

    const handleMCQComplete = useCallback(async (results) => {
        setMcqResults(results);
        await persistStageProgress(currentStageIndex, { score: results.score });

        if (results.score >= 60) {
            setTimeout(() => {
                if (currentStageIndex < stages.length - 1) {
                    goToStage(currentStageIndex + 1);
                } else {
                    setShowAnalytics(true);
                }
            }, 1500);
        }
    }, [currentStageIndex, stages.length, persistStageProgress, goToStage]);

    const handleFinishSession = () => {
        stop();
        setShowAnalytics(true);
    };

    // ── Loading / Error States ──
    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-center bg-white border-2 border-slate-200 rounded-3xl p-8 shadow-sm max-w-sm">
                    <Loader2 size={36} className="animate-spin text-[#ea580c] mx-auto mb-4" />
                    <h2 className="text-[#0f172a] font-black text-base">Initializing AI Classroom...</h2>
                    <p className="text-slate-500 font-semibold text-xs mt-1">Retrieving 10-stage blueprints and knowledge radar</p>
                </div>
            </div>
        );
    }

    if (error || !curriculum) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="text-center bg-white border-2 border-slate-200 rounded-3xl p-8 shadow-md max-w-sm">
                    <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
                        <AlertTriangle size={28} />
                    </div>
                    <h2 className="text-[#0f172a] font-black text-lg mb-1">Classroom Unavailable</h2>
                    <p className="text-slate-500 text-xs font-semibold mb-6">{error || 'Session data could not be loaded.'}</p>
                    <button
                        onClick={() => navigate('/edusync')}
                        className="btn-kahoot-orange flex items-center justify-center gap-2 w-full py-3 text-xs"
                    >
                        <ArrowLeft size={16} className="text-white" /> Back to EduSync Hub
                    </button>
                </div>
            </div>
        );
    }

    const isFinalStage = activeViewMode === 'live_teacher'
        ? currentStage?.id === liveTeachingStages[liveTeachingStages.length - 1]?.id
        : currentStageIndex === stages.length - 1;

    return (
        <div className="min-h-screen bg-[#f4f2fb] text-[#0f172a]">

            {/* ── Top Bar (Authentic Kahoot 3D Tactile Header) ── */}
            <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-slate-200 shadow-sm w-full">
                <div className="w-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 h-16">
                    {/* Left: Back button + Topic Title + Stage Badge */}
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
                        <button
                            onClick={() => { stop(); navigate('/edusync'); }}
                            className="btn-kahoot-white w-9 h-9 sm:w-10 sm:h-10 p-0 flex items-center justify-center shrink-0"
                            title="Back to EduSync Hub"
                        >
                            <ArrowLeft size={18} className="text-slate-800" />
                        </button>

                        <div className="min-w-0 flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#ea580c] flex items-center justify-center shrink-0 border border-orange-200 shadow-xs">
                                <BookOpen size={15} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 sm:gap-2">
                                    <h1 className="text-sm sm:text-base font-black text-slate-900 truncate max-w-[120px] sm:max-w-[200px] md:max-w-[260px] lg:max-w-[340px]" title={topic}>
                                        {topic}
                                    </h1>
                                    <span className="hidden sm:inline text-slate-300">•</span>
                                    <span className="hidden sm:inline-flex items-center text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-orange-700 bg-orange-50 border border-orange-200 px-2 sm:px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
                                        {activeViewMode === 'practice'
                                            ? 'Diagnostic Arena'
                                            : activeViewMode === 'chatgpt'
                                                ? 'AI Tutor'
                                                : `Stage ${Math.max(1, liveTeachingStages.findIndex(s => s.id === currentStage?.id) + 1)} of ${liveTeachingStages.length}`}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Center: 3 Mode Switcher Tabs (Segmented Kahoot 3D Control) */}
                    <div className="hidden md:flex items-center p-1 bg-slate-100 border border-slate-200/90 rounded-2xl gap-1 shrink-0 shadow-xs">
                        <button
                            type="button"
                            onClick={() => { setActiveViewMode('chatgpt'); stop(); }}
                            className={`px-3 py-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all ${
                                activeViewMode === 'chatgpt' || activeViewMode === 'content'
                                    ? 'btn-kahoot-orange'
                                    : 'btn-kahoot-white text-slate-700'
                            }`}
                            title="ChatGPT Style: Conversational AI tutor, instant dry runs, and code blueprints"
                        >
                            <MessageSquare size={13} className="shrink-0" />
                            <span className="hidden xl:inline">ChatGPT Style</span>
                            <span className="xl:hidden">ChatGPT</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveViewMode('live_teacher'); }}
                            className={`px-3 py-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all ${
                                activeViewMode === 'live_teacher'
                                    ? 'btn-kahoot-orange'
                                    : 'btn-kahoot-white text-slate-700'
                            }`}
                            title="Live Teaching: Guided step-by-step lecture walkthrough with whiteboard integration"
                        >
                            <Zap size={13} className="shrink-0" />
                            <span className="hidden xl:inline">Live Teaching</span>
                            <span className="xl:hidden">Live Class</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveViewMode('practice');
                                const practiceIdx = stages.findIndex(s => s.id === 'practice');
                                if (practiceIdx !== -1) goToStage(practiceIdx);
                                stop();
                            }}
                            className={`px-3 py-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all ${
                                activeViewMode === 'practice'
                                    ? 'btn-kahoot-orange'
                                    : 'btn-kahoot-white text-slate-700'
                            }`}
                            title="Questions Style: Concept priming followed by diagnostic challenges and Socratic guidance"
                        >
                            <Target size={13} className="shrink-0" />
                            <span className="hidden xl:inline">Questions Style</span>
                            <span className="xl:hidden">Questions</span>
                        </button>
                    </div>

                    {/* Right: AI Studio, Broadcast Center, Export Guide, Keyboard Shortcuts, Finish */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {/* AI Whiteboard Studio Launcher Button — Kahoot Purple 3D Chunky */}
                        <button
                            type="button"
                            onClick={() => navigate(`/edusync/whiteboard/${sessionId}`, {
                                state: {
                                    sessionId,
                                    topic,
                                    stage: currentStage,
                                    stageTitle: currentStage?.title,
                                    pedagogy: currentStage?.pedagogy,
                                    session,
                                    curriculum
                                }
                            })}
                            className="btn-kahoot-purple hidden lg:flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0"
                            title="Open clean full-screen AI Whiteboard Studio"
                        >
                            <PenTool size={13} className="text-white shrink-0" />
                            <span className="hidden xl:inline">AI Whiteboard</span>
                            <span className="xl:hidden">Whiteboard</span>
                        </button>

                        {/* Broadcast Live Status or Trigger */}
                        {isBroadcasting ? (
                            <div className="flex items-center gap-1.5 bg-red-50 border-2 border-red-200 px-2.5 py-1 rounded-xl shrink-0">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                                <span className="text-[10px] font-black uppercase tracking-wider text-red-700 hidden xl:inline whitespace-nowrap">Live</span>
                                <button
                                    onClick={handleCopyPin}
                                    className="flex items-center gap-1 font-mono font-black text-xs text-red-900 bg-white px-1.5 py-0.5 rounded border border-red-200 hover:bg-red-50 transition-all cursor-pointer whitespace-nowrap"
                                    title="Click to copy PIN"
                                >
                                    <span>PIN: {broadcastPin}</span>
                                    {copiedPin ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                </button>
                                <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                                    <Users size={11} /> {connectedStudentsCount}
                                </span>
                                <button
                                    onClick={handleEndBroadcast}
                                    className="btn-kahoot-red px-2 py-0.5 text-[10px] font-black uppercase tracking-wider whitespace-nowrap"
                                >
                                    End
                                </button>
                            </div>
                        ) : isStudentSynced ? (
                            <div className="flex items-center gap-1.5 bg-emerald-50 border-2 border-emerald-200 px-2.5 py-1 rounded-xl shrink-0">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 whitespace-nowrap">
                                    Synced: {hostTeacherName} (PIN: {broadcastPin})
                                </span>
                            </div>
                        ) : (
                            <button
                                onClick={handleStartBroadcast}
                                className="btn-kahoot-red flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0"
                                title="Broadcast live lecture to classroom students"
                            >
                                <Radio size={14} className="text-white shrink-0" />
                                <span className="hidden sm:inline">Broadcast</span>
                            </button>
                        )}

                        {/* Export Study Guide Markdown */}
                        <button
                            onClick={handleExportStudyGuide}
                            className="btn-kahoot-white flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0"
                            title="Export full 10-stage Study Guide to Markdown (Ctrl+E)"
                        >
                            <Download size={13} className="shrink-0" />
                            <span className="hidden xl:inline">Export Guide</span>
                            <span className="xl:hidden hidden sm:inline">Export</span>
                        </button>

                        {/* Shortcuts Modal Trigger */}
                        <button
                            onClick={() => setShowShortcutsModal(true)}
                            className="btn-kahoot-white w-9 h-9 p-0 flex items-center justify-center text-slate-700 shrink-0"
                            title="Keyboard Shortcuts (?)"
                        >
                            <HelpCircle size={15} />
                        </button>

                        {/* Finish Session — Always completely visible without horizontal clipping */}
                        <button
                            onClick={handleFinishSession}
                            className="btn-kahoot-gold flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0"
                            title="Finish and save lecture progress"
                        >
                            <Trophy size={14} className="text-white shrink-0" />
                            <span>Finish</span>
                        </button>
                    </div>
                </div>

                {/* Mobile Mode Switcher Sub-Bar (Visible strictly on < md screens) */}
                <div className="md:hidden flex items-center justify-around bg-slate-100 border-t border-slate-200 px-2 py-1.5 gap-1.5">
                    <button
                        type="button"
                        onClick={() => { setActiveViewMode('chatgpt'); stop(); }}
                        className={`flex-1 py-1.5 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                            activeViewMode === 'chatgpt' || activeViewMode === 'content'
                                ? 'btn-kahoot-orange'
                                : 'btn-kahoot-white text-slate-700'
                        }`}
                    >
                        <MessageSquare size={12} />
                        <span>ChatGPT</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { setActiveViewMode('live_teacher'); }}
                        className={`flex-1 py-1.5 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                            activeViewMode === 'live_teacher'
                                ? 'btn-kahoot-orange'
                                : 'btn-kahoot-white text-slate-700'
                        }`}
                    >
                        <Zap size={12} />
                        <span>Live Class</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveViewMode('practice');
                            const practiceIdx = stages.findIndex(s => s.id === 'practice');
                            if (practiceIdx !== -1) goToStage(practiceIdx);
                            stop();
                        }}
                        className={`flex-1 py-1.5 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                            activeViewMode === 'practice'
                                ? 'btn-kahoot-orange'
                                : 'btn-kahoot-white text-slate-700'
                        }`}
                    >
                        <Target size={12} />
                        <span>Questions</span>
                    </button>
                </div>
            </header>

            {/* ── Main Layout ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
                <div className={`flex gap-6 items-start ${activeViewMode !== 'live_teacher' ? 'justify-center' : ''}`}>

                    {/* ── Left: Concept Radar (ONLY in Live Teaching mode) ── */}
                    {activeViewMode === 'live_teacher' && (
                        <div className="hidden lg:block w-72 shrink-0 sticky top-20">
                            <ConceptRadar radar={session?.prerequisites} />
                        </div>
                    )}

                    {/* ── Center: Mode-Aware Content Renderer ── */}
                    <div className={`flex-1 min-w-0 space-y-5 ${activeViewMode === 'chatgpt' ? 'max-w-4xl w-full mx-auto' : activeViewMode === 'practice' ? 'max-w-3xl w-full mx-auto' : ''}`}>

                        {/* ── MODE 1: CHATGPT STYLE (CONVERSATIONAL TUTOR & BLUEPRINTS) ── */}
                        {(activeViewMode === 'chatgpt' || activeViewMode === 'content') && (
                            <div className="space-y-6">
                                {/* Mode Banner */}
                                <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                            <MessageSquare size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">ChatGPT Style: Conversational Tutor & Blueprints</h3>
                                            <p className="text-xs text-slate-600 font-semibold">Structured GPT knowledge blueprint, polyglot code traces, and deep real-time Q&A</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveViewMode('live_teacher')}
                                        className="px-3.5 py-1.5 rounded-2xl bg-white hover:bg-slate-50 text-[#ea580c] border-2 border-orange-200 border-b-4 border-b-orange-300 active:translate-y-1 active:border-b-2 font-black text-xs uppercase tracking-wider cursor-pointer flex items-center gap-1.5 transition-all shadow-xs"
                                    >
                                        <span>Switch to 10-Stage Lecture</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>

                                {/* Structured GPT Knowledge Blueprint Card */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                        <div className="flex items-center gap-2">
                                            <div className="p-2 rounded-xl bg-orange-100 text-[#ea580c]">
                                                <Sparkles size={18} />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-black uppercase tracking-wider text-[#ea580c]">Executive Knowledge Blueprint</span>
                                                <h2 className="text-xl font-black text-[#0f172a] tracking-tight">{topic}: Master Architecture & Theory</h2>
                                            </div>
                                        </div>
                                        <span className="text-xs font-black uppercase tracking-wider bg-orange-50 text-orange-900 border border-orange-200 px-3 py-1 rounded-full">
                                            GPT Architecture Model
                                        </span>
                                    </div>

                                    {/* 1. Core Concept Theory */}
                                    <div className="p-5 rounded-2xl bg-slate-50/80 border-2 border-slate-200 space-y-2">
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                            <BookOpen size={14} className="text-[#ea580c]" /> 1. Foundational Overview & Core Invariant
                                        </span>
                                        <div className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                                            <MarkdownContent text={
                                                typeof stages[0]?.content === 'string'
                                                    ? stages[0]?.content
                                                    : (stages[0]?.content?.overview || stages[0]?.content?.text || stages[0]?.content?.explanation ||
                                                       `${topic} is a cornerstone computer science discipline. It provides rigorous mathematical and computational guarantees for transforming data structures and state transitions safely at scale.`)
                                            } />
                                        </div>
                                    </div>

                                    {/* 2. Visual Architecture Diagram if available */}
                                    {(stages.find(s => s.id === 'visual')?.content?.mermaidCode || stages.find(s => s.id === 'visual')?.content?.mermaid) && (
                                        <div className="space-y-2">
                                            <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                <Layers size={14} className="text-[#ea580c]" /> 2. Architectural Pipeline & State Model
                                            </span>
                                            <DiagramViewer
                                                mermaidCode={stages.find(s => s.id === 'visual')?.content?.mermaidCode || stages.find(s => s.id === 'visual')?.content?.mermaid}
                                                caption={`${topic} Architecture Pipeline`}
                                            />
                                        </div>
                                    )}

                                    {/* 3. Code Blueprint */}
                                    {(stages.find(s => s.id === 'code')?.content?.languages || stages[0]?.content?.blueprint) && (
                                        <div className="space-y-2">
                                            <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                <Code2 size={14} className="text-[#ea580c]" /> 3. Implementation Code Blueprint
                                            </span>
                                            {stages.find(s => s.id === 'code')?.content?.languages ? (
                                                <CodeSnippetViewer languages={stages.find(s => s.id === 'code')?.content?.languages} />
                                            ) : (
                                                <CodeSnippetViewer code={stages[0]?.content?.blueprint} language="cpp" title={`${topic} Blueprint`} />
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Interactive Conversational Tutor Chat Panel */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-4">
                                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                        <div className="flex items-center gap-2">
                                            <Bot size={20} className="text-[#ea580c]" />
                                            <div>
                                                <h3 className="text-sm font-black text-slate-900">EduSync GPT Conversational Assistant</h3>
                                                <p className="text-[11px] text-slate-500 font-semibold">Ask any conceptual, mathematical, code, or architectural question</p>
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Ready
                                        </span>
                                    </div>

                                    {/* Quick Socratic Prompt Chips — Kahoot Chunky Tactile */}
                                    <div className="flex flex-wrap gap-2.5">
                                        {[
                                            { text: `Explain the core architecture of ${topic}`, btnClass: 'btn-kahoot-red', icon: Triangle },
                                            { text: `What are the different types and taxonomies of ${topic}?`, btnClass: 'btn-kahoot-blue', icon: Diamond },
                                            { text: `Show mathematical formulas & equations for ${topic}`, btnClass: 'btn-kahoot-gold', icon: Circle },
                                            { text: `Provide production Python / C++ implementation with comments`, btnClass: 'btn-kahoot-green', icon: Square },
                                            { text: `What are the top 3 interview edge cases and gotchas?`, btnClass: 'btn-kahoot-purple', icon: Sparkles }
                                        ].map((chip, idx) => {
                                            const Icon = chip.icon;
                                            return (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => sendTutorQuestion(chip.text)}
                                                    disabled={tutorLoading}
                                                    className={`${chip.btnClass} px-4 py-2.5 text-xs flex items-center gap-2`}
                                                >
                                                    <div className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center shrink-0">
                                                        <Icon size={12} fill="currentColor" strokeWidth={0} />
                                                    </div>
                                                    <span>{chip.text}</span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Q&A Chat History */}
                                    {tutorMessages.length > 0 && (
                                        <div className="space-y-4 max-h-[500px] overflow-y-auto p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                            {tutorMessages.map((m, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`p-4 rounded-2xl text-xs sm:text-sm ${
                                                        m.role === 'user'
                                                            ? 'bg-[#ea580c] text-white ml-8 font-bold'
                                                            : 'bg-white text-slate-800 mr-8 font-medium border border-slate-200 shadow-2xs leading-relaxed'
                                                    }`}
                                                >
                                                    {m.role === 'ai' && (
                                                        <div className="flex items-center gap-1.5 mb-2 pb-1.5 border-b border-slate-100">
                                                            <Bot size={14} className="text-[#ea580c]" />
                                                            <span className="font-black text-[#ea580c] uppercase tracking-wider text-[11px]">EduSync GPT Tutor:</span>
                                                        </div>
                                                    )}
                                                    {m.role === 'user' ? (
                                                        <p className="whitespace-pre-line">{m.text}</p>
                                                    ) : (
                                                        <MarkdownContent text={m.text} />
                                                    )}
                                                </div>
                                            ))}
                                            {tutorLoading && (
                                                <div className="flex items-center gap-2 p-3 text-xs font-bold text-[#ea580c] bg-white rounded-2xl border border-slate-200">
                                                    <Loader2 size={15} className="animate-spin text-[#ea580c]" />
                                                    <span>Formulating comprehensive structured answer...</span>
                                                </div>
                                            )}
                                            <div ref={tutorEndRef} />
                                        </div>
                                    )}

                                    {/* Chat Input Bar */}
                                    <div className="flex items-center gap-2 pt-2">
                                        <input
                                            type="text"
                                            value={tutorInput}
                                            onChange={e => setTutorInput(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendTutorQuestion()}
                                            placeholder={`Ask anything about ${topic}... (e.g. "What is CNN?", "Explain binary tree types")`}
                                            className="flex-1 bg-slate-50 border-2 border-slate-200 focus:border-[#ea580c] focus:bg-white rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all shadow-inner"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => sendTutorQuestion()}
                                            disabled={tutorLoading || !tutorInput.trim()}
                                            className={`${tutorInput.trim() ? 'btn-kahoot-green' : 'btn-kahoot-white opacity-40'} px-6 py-3 text-xs flex items-center gap-1.5`}
                                        >
                                            {tutorLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                                            <span className="hidden sm:inline">Ask</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── MODE 2: QUESTIONS BASED STYLE (EXPLAIN → QUESTION → SOCRATIC CHAT GUIDANCE) ── */}
                        {activeViewMode === 'practice' && (() => {
                            const practiceStage = stages.find(s => s.id === 'practice') || currentStage;
                            const practiceQuestions = practiceStage?.content?.questions || [];
                            const currentQ = practiceQuestions[activePracticeQIdx] || practiceQuestions[0] || null;
                            const isAnswered = currentQ ? practiceAnswers[activePracticeQIdx] !== undefined : false;
                            const selectedIdx = practiceAnswers[activePracticeQIdx];
                            const hintsCount = practiceHints[activePracticeQIdx] || 0;
                            const hintsList = currentQ ? (currentQ.hints || [
                                `First Principles: Reflect on the fundamental invariant of ${topic}. What must always hold true before and after this operation?`,
                                `Strategic Elimination: Analyze each option's boundary conditions and how state changes step-by-step.`,
                                currentQ.explanation ? `Critical Clue: ${currentQ.explanation.split('.')[0]}. Re-evaluate which choice directly satisfies this rule.` : `Critical Clue: Pay close attention to boundary termination conditions.`
                            ]) : [];
                            const activeChat = socraticChats[activePracticeQIdx] || [];

                            return (
                                <div className="space-y-6">
                                    {/* Mode Banner */}
                                    <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                                <Target size={18} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-black text-slate-900">Questions Style: Explain → Challenge → Socratic Guidance</h3>
                                                <p className="text-xs text-slate-600 font-semibold">Master concepts through guided explanation, targeted questions, and interactive AI dialogue</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setActiveViewMode('live_teacher')}
                                            className="px-3.5 py-1.5 rounded-2xl bg-white hover:bg-slate-50 text-[#ea580c] border-2 border-orange-200 border-b-4 border-b-orange-300 active:translate-y-1 active:border-b-2 font-black text-xs uppercase tracking-wider cursor-pointer flex items-center gap-1.5 transition-all shadow-xs"
                                        >
                                            <span>Switch to 10-Stage Lecture</span>
                                            <ArrowRight size={12} />
                                        </button>
                                    </div>

                                    {/* ── STEP 1: CONCEPT BRIEFING / PRIMER ── */}
                                    <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-3">
                                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ea580c]">
                                                <BookOpen size={16} className="text-[#ea580c]" />
                                                <span>Step 1: Core Concept Primer & Invariant Rules</span>
                                            </div>
                                            <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-full">
                                                Read Before Solving
                                            </span>
                                        </div>
                                        <div className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                                            <MarkdownContent text={
                                                typeof stages[0]?.content === 'string'
                                                    ? stages[0]?.content
                                                    : (stages[0]?.content?.overview || stages[0]?.content?.explanation ||
                                                       `Before tackling this diagnostic question, remember the core invariant of **${topic}**: Verify your boundary conditions, understand how memory and state mutate at each step, and ensure all preconditions are validated before state commits.`)
                                            } />
                                        </div>
                                    </div>

                                    {/* ── STEP 2: TARGETED QUESTION WITH KAHOOT-STYLE CHOICES ── */}
                                    {currentQ ? (
                                        <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-black uppercase tracking-wider text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                                                        Question {activePracticeQIdx + 1} of {practiceQuestions.length}
                                                    </span>
                                                    <span className="text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-900 border border-blue-200 px-2.5 py-0.5 rounded-full">
                                                        Step 2: Diagnostic Challenge
                                                    </span>
                                                </div>

                                                {/* Progressive Hint Stepper Button — Kahoot 3D Chunky */}
                                                <button
                                                    type="button"
                                                    onClick={() => handlePracticeRequestHint(activePracticeQIdx)}
                                                    disabled={isAnswered || hintsCount >= 3}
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
                                                </button>
                                            </div>

                                            {/* Progressive Hint Stepper Card */}
                                            {hintsCount > 0 && (
                                                <div className="p-4 rounded-2xl bg-amber-50/90 border-2 border-amber-200/90 space-y-2">
                                                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-900 block">
                                                        Progressive Scaffolding Hints ({hintsCount}/3)
                                                    </span>
                                                    {hintsCount >= 1 && (
                                                        <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-xs text-slate-800 font-medium">
                                                            <strong className="text-amber-800">Tier 1 (Intuition):</strong> {hintsList[0]}
                                                        </div>
                                                    )}
                                                    {hintsCount >= 2 && (
                                                        <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-xs text-slate-800 font-medium">
                                                            <strong className="text-amber-800">Tier 2 (Invariant):</strong> {hintsList[1]}
                                                        </div>
                                                    )}
                                                    {hintsCount >= 3 && (
                                                        <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-xs text-slate-800 font-medium">
                                                            <strong className="text-amber-800">Tier 3 (Key Clue):</strong> {hintsList[2]}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            <h3 className="text-base sm:text-lg font-black text-[#0f172a] leading-snug">
                                                {currentQ.question}
                                            </h3>

                                            {/* Kahoot Chunky Tactile Option Grid — 3D Press Buttons */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                {currentQ.options?.map((opt, optIdx) => {
                                                    const isSelected = selectedIdx === optIdx;
                                                    const isCorrect = optIdx === currentQ.correctIndex;
                                                    const theme = KAHOOT_OPTION_THEMES[optIdx % 4];
                                                    const ShapeIcon = theme.icon;

                                                    let btnClass = 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-900 hover:bg-slate-50 hover:border-slate-300 hover:border-b-slate-400 active:translate-y-1 active:border-b-2 shadow-xs';
                                                    if (isAnswered) {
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
                                                            disabled={isAnswered}
                                                            onClick={() => handlePracticeSelectAnswer(activePracticeQIdx, optIdx, currentQ)}
                                                            className={`px-4 py-3.5 rounded-2xl text-xs sm:text-sm font-black text-left transition-all flex items-center gap-3 cursor-pointer disabled:cursor-default ${btnClass}`}
                                                            style={isAnswered && isCorrect ? { backgroundColor: '#059669', color: '#ffffff' } : isAnswered && isSelected ? { backgroundColor: '#e11d48', color: '#ffffff' } : {}}
                                                        >
                                                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                                                                isAnswered ? (isCorrect || isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-400') : `${theme.bg} text-white`
                                                            }`}>
                                                                <ShapeIcon size={18} fill="currentColor" strokeWidth={0} />
                                                            </div>
                                                            <span className="leading-snug flex-1 select-text">{opt}</span>
                                                            {isAnswered && isCorrect && <CheckCircle size={20} className="shrink-0 text-white" />}
                                                            {isAnswered && isSelected && !isCorrect && <XCircle size={20} className="shrink-0 text-white" />}
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {/* ── STEP 3: INTERACTIVE SOCRATIC GUIDANCE CHAT ── */}
                                            {isAnswered && (
                                                <div className="pt-4 border-t-2 border-slate-100 space-y-4">
                                                    <div className="flex items-center gap-2">
                                                        <Bot size={18} className="text-[#ea580c]" />
                                                        <span className="text-xs font-black uppercase tracking-wider text-[#ea580c]">
                                                            Step 3: Interactive Socratic Guidance & Dialogue
                                                        </span>
                                                    </div>

                                                    {/* Socratic Chat Thread for this Question */}
                                                    <div className="space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                                        {activeChat.map((msg, mIdx) => (
                                                            <div
                                                                key={mIdx}
                                                                className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                                                                    msg.role === 'user'
                                                                        ? 'bg-[#ea580c] text-white ml-8 font-bold'
                                                                        : 'bg-white text-slate-800 mr-8 font-medium border border-slate-200 shadow-2xs'
                                                                }`}
                                                            >
                                                                {msg.role === 'ai' ? (
                                                                    <MarkdownContent text={msg.text} />
                                                                ) : (
                                                                    <p className="whitespace-pre-line">{msg.text}</p>
                                                                )}
                                                            </div>
                                                        ))}
                                                        {socraticLoading && (
                                                            <div className="flex items-center gap-2 p-3 text-xs font-bold text-[#ea580c] bg-white rounded-xl border border-slate-200">
                                                                <Loader2 size={14} className="animate-spin" />
                                                                <span>Socratic AI is formulating guidance...</span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Socratic Chat Input */}
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="text"
                                                            value={socraticInput}
                                                            onChange={e => setSocraticInput(e.target.value)}
                                                            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendSocraticDoubt(activePracticeQIdx, currentQ)}
                                                            placeholder={`Ask why an option failed or request another analogy...`}
                                                            className="flex-1 bg-white border-2 border-slate-200 focus:border-[#ea580c] rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all shadow-inner"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => sendSocraticDoubt(activePracticeQIdx, currentQ)}
                                                            disabled={socraticLoading || !socraticInput.trim()}
                                                            className="btn-kahoot-green px-5 py-2.5 text-xs flex items-center gap-1.5"
                                                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                                        >
                                                            {socraticLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                                            <span>Send</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Stepper Navigation between Practice Questions */}
                                            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                                                <button
                                                    type="button"
                                                    disabled={activePracticeQIdx === 0}
                                                    onClick={() => setActivePracticeQIdx(i => Math.max(0, i - 1))}
                                                    className="btn-kahoot-white px-5 py-2.5 text-xs flex items-center gap-1.5"
                                                >
                                                    <ArrowLeft size={14} /> Previous Question
                                                </button>

                                                <div className="flex items-center gap-1.5">
                                                    {practiceQuestions.map((_, dotIdx) => (
                                                        <button
                                                            key={dotIdx}
                                                            onClick={() => setActivePracticeQIdx(dotIdx)}
                                                            className={`w-3 h-3 rounded-full transition-all cursor-pointer ${
                                                                dotIdx === activePracticeQIdx
                                                                    ? 'bg-[#ea580c] scale-125'
                                                                    : practiceAnswers[dotIdx] !== undefined
                                                                        ? 'bg-emerald-500'
                                                                        : 'bg-slate-300'
                                                            }`}
                                                            title={`Go to Question ${dotIdx + 1}`}
                                                        />
                                                    ))}
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={activePracticeQIdx >= practiceQuestions.length - 1}
                                                    onClick={() => setActivePracticeQIdx(i => Math.min(practiceQuestions.length - 1, i + 1))}
                                                    className="btn-kahoot-orange px-6 py-2.5 text-xs flex items-center gap-1.5"
                                                >
                                                    <span>Next Question</span> <ArrowRight size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-8 bg-white rounded-3xl border-2 border-slate-200 text-center text-slate-500 text-sm font-bold">
                                            Generating interactive diagnostic questions for {topic}...
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        {/* ── MODE 3: LIVE TEACHING STYLE (10-STAGE MULTIMODAL CLASSROOM) ── */}
                        {activeViewMode === 'live_teacher' && (
                            <>
                                {/* Stage Transition Animation */}
                                <AnimatePresence mode="wait">
                                    <motion.div
                                        key={currentStageIndex}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -15 }}
                                        transition={{ duration: 0.25, ease: 'easeOut' }}
                                        className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm"
                                    >
                                        <TeachingBoard
                                            stage={currentStage}
                                            sessionId={sessionId}
                                            topic={topic}
                                            adaptiveReExplanation={adaptiveReExplanation}
                                            isLiveTeaching={true}
                                            onMCQComplete={handleMCQComplete}
                                            onWhiteboardStroke={isBroadcasting ? handleTeacherWhiteboardStroke : null}
                                            onWhiteboardClear={isBroadcasting ? handleTeacherWhiteboardClear : null}
                                            syncedStroke={syncedStroke}
                                            remoteClearSignal={remoteClearSignal}
                                        />
                                    </motion.div>
                                </AnimatePresence>

                                {/* ── Navigation Footer — Kahoot 3D Chunky ── */}
                                <div className="flex items-center justify-between gap-3 pt-2">
                                    <button
                                        onClick={handlePrevStage}
                                        disabled={currentStageIndex === 0}
                                        className="btn-kahoot-white flex items-center gap-2 px-6 py-3"
                                    >
                                        <ArrowLeft size={15} /> Previous Stage
                                    </button>

                                    {isFinalStage ? (
                                        <button
                                            onClick={handleFinishSession}
                                            className="btn-kahoot-gold flex items-center gap-2 px-7 py-3"
                                        >
                                            <Trophy size={16} className="text-white" /> Complete Session
                                        </button>
                                    ) : (
                                        <button
                                            onClick={handleNextStage}
                                            className="btn-kahoot-orange flex items-center gap-2 px-7 py-3"
                                        >
                                            <span>Next Stage</span>
                                            <ArrowRight size={15} className="text-white" />
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* ── Right: Student Controls (Desktop — ONLY in Live Teaching mode) ── */}
                    {activeViewMode === 'live_teacher' && (
                        <div className="hidden xl:block w-72 shrink-0 sticky top-20">
                            <StudentControls
                                stages={liveTeachingStages}
                                currentStageIndex={Math.max(0, liveTeachingStages.findIndex(s => s.id === currentStage?.id))}
                                onGoToStage={(liveIdx) => {
                                    const target = liveTeachingStages[liveIdx];
                                    const origIdx = stages.findIndex(s => s.id === target?.id);
                                    if (origIdx !== -1) goToStage(origIdx);
                                }}
                                isSpeaking={isSpeaking}
                                isPaused={isPaused}
                                isMuted={isMuted}
                                speechRate={speechRate}
                                autoAdvance={autoAdvance}
                                onToggleAutoAdvance={setAutoAdvance}
                                onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                                onPause={pause}
                                onResume={resume}
                                onStop={stop}
                                onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                                onSpeedChange={setSpeechRate}
                                onReExplain={handleReExplain}
                                onReExplainMethod={handleReExplainMethod}
                                isReExplaining={isReExplaining}
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* ── Mobile Controls Bar (ONLY in Live Teaching mode) ── */}
            {activeViewMode === 'live_teacher' && (
                <div className="xl:hidden fixed bottom-6 left-4 right-4 z-30">
                    <StudentControls
                        stages={liveTeachingStages}
                        currentStageIndex={Math.max(0, liveTeachingStages.findIndex(s => s.id === currentStage?.id))}
                        onGoToStage={(liveIdx) => {
                            const target = liveTeachingStages[liveIdx];
                            const origIdx = stages.findIndex(s => s.id === target?.id);
                            if (origIdx !== -1) goToStage(origIdx);
                        }}
                        isSpeaking={isSpeaking}
                        isPaused={isPaused}
                        isMuted={isMuted}
                        speechRate={speechRate}
                        autoAdvance={autoAdvance}
                        onToggleAutoAdvance={setAutoAdvance}
                        onPlay={() => !isMuted && currentStage?.voiceNarration && speak(currentStage.voiceNarration)}
                        onPause={pause}
                        onResume={resume}
                        onStop={stop}
                        onToggleMute={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                        onSpeedChange={setSpeechRate}
                        onReExplain={handleReExplain}
                        onReExplainMethod={handleReExplainMethod}
                        isReExplaining={isReExplaining}
                    />
                </div>
            )}

            {/* ── Live Doubts Panel (Floating — ONLY in Live Teaching mode) ── */}
            {activeViewMode === 'live_teacher' && (
                <DoubtsChat
                    sessionId={sessionId}
                    currentStageIndex={currentStageIndex}
                    stageTitle={currentStage?.title}
                />
            )}

            {/* ── Analytics Modal ── */}
            <StudentAnalyticsModal
                isOpen={showAnalytics}
                onClose={() => { setShowAnalytics(false); navigate('/edusync'); }}
                session={session}
                mcqResults={mcqResults}
                topic={topic}
            />

            {/* ── Keyboard Shortcuts Modal ── */}
            <AnimatePresence>
                {showShortcutsModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white rounded-3xl border-2 border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
                        >
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <Keyboard size={18} className="text-[#ea580c]" />
                                    <h3 className="text-sm font-black text-slate-900">EduSync Presentation Shortcuts</h3>
                                </div>
                                <button
                                    onClick={() => setShowShortcutsModal(false)}
                                    className="p-1 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Next Stage</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">→ / L</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Prev Stage</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">← / H</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Voice Play / Pause</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">Space</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Toggle Mute</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">M</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">ChatGPT Style</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">1</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Live Teaching</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">2</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Questions Arena</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">3</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Export Guide</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">E</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Whiteboard Undo</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">Ctrl+Z</kbd>
                                </div>
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="font-semibold text-slate-700">Whiteboard Redo</span>
                                    <kbd className="font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-slate-300 shadow-2xs">Ctrl+Y</kbd>
                                </div>
                            </div>

                            <button
                                onClick={() => setShowShortcutsModal(false)}
                                className="btn-kahoot-orange w-full py-3 text-xs"
                            >
                                Got It
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

// ── Helper Components & Formatters for Rich Multimodal EduSync ──

const KAHOOT_OPTION_THEMES = [
    { icon: Triangle, color: '#e21b3c', bg: 'bg-[#e21b3c]' },
    { icon: Diamond,  color: '#1368ce', bg: 'bg-[#1368ce]' },
    { icon: Circle,   color: '#d89e00', bg: 'bg-[#d89e00]' },
    { icon: Square,   color: '#26890c', bg: 'bg-[#26890c]' }
];

function MarkdownContent({ text = '' }) {
    if (!text) return null;

    // Split text into code blocks and prose
    const parts = text.split(/(```[\s\S]*?```)/g);

    return (
        <div className="space-y-3 text-slate-800 leading-relaxed text-xs sm:text-sm">
            {parts.map((part, pIdx) => {
                if (part.startsWith('```')) {
                    const firstLineEnd = part.indexOf('\n');
                    const lang = part.substring(3, firstLineEnd).trim().toLowerCase();
                    const code = part.substring(firstLineEnd + 1, part.length - 3).trim();

                    if (lang === 'mermaid') {
                        return (
                            <div key={pIdx} className="my-3 rounded-2xl overflow-hidden border border-slate-200 bg-white p-2">
                                <DiagramViewer mermaidCode={code} caption="Visual Architecture Model" />
                            </div>
                        );
                    }

                    return (
                        <div key={pIdx} className="my-3 rounded-2xl overflow-hidden border border-slate-800 shadow-sm">
                            <CodeSnippetViewer
                                code={code}
                                language={lang || 'python'}
                                title={lang ? `${lang.toUpperCase()} Implementation` : 'Code Block'}
                            />
                        </div>
                    );
                }

                // Process prose lines
                const lines = part.split('\n');
                return (
                    <div key={pIdx} className="space-y-1.5">
                        {lines.map((line, lIdx) => {
                            const trimmed = line.trim();
                            if (!trimmed) return <div key={lIdx} className="h-1" />;

                            if (trimmed.startsWith('### ')) {
                                return (
                                    <h3 key={lIdx} className="text-sm sm:text-base font-black text-slate-900 pt-2 border-b border-slate-100 pb-1">
                                        {trimmed.slice(4)}
                                    </h3>
                                );
                            }
                            if (trimmed.startsWith('#### ')) {
                                return (
                                    <h4 key={lIdx} className="text-xs sm:text-sm font-black text-[#ea580c] pt-1">
                                        {trimmed.slice(5)}
                                    </h4>
                                );
                            }
                            if (trimmed.startsWith('## ')) {
                                return (
                                    <h2 key={lIdx} className="text-base sm:text-lg font-black text-slate-950 pt-2 border-b border-slate-200 pb-1">
                                        {trimmed.slice(3)}
                                    </h2>
                                );
                            }
                            if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                                return (
                                    <div key={lIdx} className="flex items-start gap-2 ml-2">
                                        <span className="text-[#ea580c] font-black mt-0.5">•</span>
                                        <span className="flex-1 font-medium text-slate-800">
                                            {renderFormattedSpan(trimmed.slice(2))}
                                        </span>
                                    </div>
                                );
                            }
                            if (/^\d+\.\s/.test(trimmed)) {
                                const match = trimmed.match(/^(\d+)\.\s(.*)/);
                                return (
                                    <div key={lIdx} className="flex items-start gap-2 ml-2">
                                        <span className="text-[#ea580c] font-black">{match[1]}.</span>
                                        <span className="flex-1 font-medium text-slate-800">
                                            {renderFormattedSpan(match[2])}
                                        </span>
                                    </div>
                                );
                            }

                            return (
                                <p key={lIdx} className="font-medium text-slate-800">
                                    {renderFormattedSpan(line)}
                                </p>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
}

function renderFormattedSpan(text) {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*|`.*?`|\$\$.*?\$\$|\$.*?\$)/g);
    return parts.map((chunk, idx) => {
        if (chunk.startsWith('**') && chunk.endsWith('**')) {
            return <strong key={idx} className="font-black text-slate-950">{chunk.slice(2, -2)}</strong>;
        }
        if (chunk.startsWith('`') && chunk.endsWith('`')) {
            return (
                <code key={idx} className="px-1.5 py-0.5 rounded-md bg-slate-100 text-orange-950 font-mono text-[11px] font-bold border border-slate-200">
                    {chunk.slice(1, -1)}
                </code>
            );
        }
        if (chunk.startsWith('$$') && chunk.endsWith('$$')) {
            return (
                <span key={idx} className="block my-2 p-2 bg-slate-900 text-emerald-300 font-mono text-center rounded-xl font-bold shadow-xs">
                    {chunk.slice(2, -2)}
                </span>
            );
        }
        if (chunk.startsWith('$') && chunk.endsWith('$')) {
            return (
                <span key={idx} className="px-1 py-0.5 bg-amber-50 text-amber-950 font-mono font-bold rounded-sm border border-amber-200 text-[11px]">
                    {chunk.slice(1, -1)}
                </span>
            );
        }
        return chunk;
    });
}

export default LiveTeachingSession;
