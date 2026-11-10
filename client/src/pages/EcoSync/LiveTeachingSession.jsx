import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, ArrowRight, Loader2, Trophy, RefreshCw, BookOpen, Sparkles,
    CheckCircle2, AlertTriangle, MessageSquare, Zap, Target, Send, Bot,
    Radio, Users, Copy, Check, Download, Keyboard, HelpCircle, X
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
                currentStageIndex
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

        stop(); // Stop current narration

        // If teacher is broadcasting, sync stage to all connected students
        if (isBroadcasting && broadcastPin && socket.connected) {
            socket.emit('edusync_stage_change', {
                pin: broadcastPin,
                stageIndex: targetIndex
            });
        }

        await persistStageProgress(currentStageIndex);

        setCurrentStageIndex(targetIndex);
        setAdaptiveReExplanation(null);

        if (targetIndex === stages.length - 1) {
            setTimeout(() => ecosyncToast.conceptMastered(topic), 800);
        }
    }, [currentStageIndex, stages.length, topic, stop, persistStageProgress, isBroadcasting, broadcastPin]);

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
                        className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                        style={{ color: '#ffffff' }}
                    >
                        <ArrowLeft size={16} className="text-white" /> Back to EduSync Hub
                    </button>
                </div>
            </div>
        );
    }

    const isFinalStage = currentStageIndex === stages.length - 1;

    return (
        <div className="min-h-screen bg-slate-50 text-[#0f172a]">

            {/* ── Top Bar ── */}
            <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-slate-200 shadow-2xs">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3 h-16">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            onClick={() => { stop(); navigate('/edusync'); }}
                            className="p-2.5 rounded-2xl text-slate-500 hover:text-orange-600 hover:bg-orange-50 border border-transparent hover:border-orange-200 transition-all cursor-pointer"
                            title="Back to EduSync Hub"
                        >
                            <ArrowLeft size={18} />
                        </button>

                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                                    <BookOpen size={14} />
                                </div>
                                <h1 className="text-sm sm:text-base font-black text-[#0f172a] truncate max-w-[140px] sm:max-w-xs">{topic}</h1>
                                <span className="hidden sm:inline text-xs text-slate-400">•</span>
                                <span className="hidden sm:inline text-[11px] font-black uppercase tracking-wider text-[#ea580c] bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full">
                                    {activeViewMode === 'practice' ? 'Diagnostic Arena' : activeViewMode === 'chatgpt' ? 'Conversational Tutor' : `Stage ${currentStageIndex + 1} of ${stages.length}`}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* ── Mode Tabs & Broadcast Center ── */}
                    <div className="flex items-center gap-2">
                        {/* 3 Mode Switcher Tabs */}
                        <div className="hidden md:flex items-center p-1 bg-slate-100 border-2 border-slate-200 rounded-2xl gap-1 shrink-0">
                            <button
                                type="button"
                                onClick={() => { setActiveViewMode('chatgpt'); stop(); }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                    activeViewMode === 'chatgpt' || activeViewMode === 'content'
                                        ? 'bg-[#ea580c] text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                                style={activeViewMode === 'chatgpt' || activeViewMode === 'content' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <MessageSquare size={13} />
                                <span>ChatGPT Style</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveViewMode('live_teacher'); }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                    activeViewMode === 'live_teacher'
                                        ? 'bg-[#ea580c] text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                                style={activeViewMode === 'live_teacher' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <Zap size={13} />
                                <span>Live Teaching</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveViewMode('practice');
                                    const practiceIdx = stages.findIndex(s => s.id === 'practice');
                                    if (practiceIdx !== -1) goToStage(practiceIdx);
                                    stop();
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                                    activeViewMode === 'practice'
                                        ? 'bg-[#ea580c] text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                }`}
                                style={activeViewMode === 'practice' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <Target size={13} />
                                <span>Questions Style</span>
                            </button>
                        </div>

                        {/* Broadcast Live Status or Trigger */}
                        {isBroadcasting ? (
                            <div className="flex items-center gap-1.5 bg-red-50 border-2 border-red-200 px-3 py-1.5 rounded-2xl">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                                <span className="text-[11px] font-black uppercase tracking-wider text-red-700 hidden lg:inline">Live Broadcast</span>
                                <button
                                    onClick={handleCopyPin}
                                    className="flex items-center gap-1 font-mono font-black text-xs text-red-900 bg-white px-2 py-0.5 rounded-lg border border-red-200 hover:bg-red-100 transition-all cursor-pointer"
                                    title="Click to copy PIN"
                                >
                                    <span>PIN: {broadcastPin}</span>
                                    {copiedPin ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                                </button>
                                <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600 ml-1">
                                    <Users size={12} /> {connectedStudentsCount}
                                </span>
                                <button
                                    onClick={handleEndBroadcast}
                                    className="ml-1 px-2 py-0.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-[10px] uppercase tracking-wider cursor-pointer"
                                >
                                    End
                                </button>
                            </div>
                        ) : isStudentSynced ? (
                            <div className="flex items-center gap-1.5 bg-emerald-50 border-2 border-emerald-200 px-3 py-1.5 rounded-2xl">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800">
                                    Synced: {hostTeacherName} (PIN: {broadcastPin})
                                </span>
                            </div>
                        ) : (
                            <button
                                onClick={handleStartBroadcast}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-orange-50 hover:bg-orange-100 border-2 border-orange-200 text-orange-900 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                                title="Broadcast live lecture to classroom students"
                            >
                                <Radio size={14} className="text-[#ea580c]" />
                                <span className="hidden sm:inline">Broadcast</span>
                            </button>
                        )}

                        {/* Export Study Guide Markdown */}
                        <button
                            onClick={handleExportStudyGuide}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-slate-100 hover:bg-orange-50 border-2 border-slate-200 hover:border-orange-300 text-slate-700 hover:text-orange-900 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                            title="Export full 10-stage Study Guide to Markdown (Ctrl+E)"
                        >
                            <Download size={14} />
                            <span className="hidden lg:inline">Export Guide</span>
                        </button>

                        {/* Shortcuts Modal Trigger */}
                        <button
                            onClick={() => setShowShortcutsModal(true)}
                            className="p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-200 text-slate-700 transition-all cursor-pointer"
                            title="Keyboard Shortcuts (?)"
                        >
                            <HelpCircle size={15} />
                        </button>

                        {/* Finish Session */}
                        <button
                            onClick={handleFinishSession}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-200 text-amber-900 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs"
                        >
                            <Trophy size={14} className="text-amber-700" />
                            <span>Finish</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* ── Main Layout ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
                <div className="flex gap-6 items-start">

                    {/* ── Left: Concept Radar (hidden on mobile) ── */}
                    <div className="hidden lg:block w-72 shrink-0 sticky top-20">
                        <ConceptRadar radar={session?.prerequisites} />
                    </div>

                    {/* ── Center: Mode-Aware Content Renderer ── */}
                    <div className="flex-1 min-w-0 space-y-5">

                        {/* ── MODE 1: CHATGPT STYLE (CONVERSATIONAL TUTOR & BLUEPRINTS) ── */}
                        {(activeViewMode === 'chatgpt' || activeViewMode === 'content') && (
                            <div className="space-y-5">
                                {/* Mode Banner */}
                                <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                            <MessageSquare size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">ChatGPT Style: Conversational Tutor & Blueprints</h3>
                                            <p className="text-xs text-slate-600 font-semibold">Instant blueprints, polyglot code traces, and interactive real-time Q&A</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveViewMode('live_teacher')}
                                        className="text-xs font-black uppercase tracking-wider text-[#ea580c] hover:underline cursor-pointer flex items-center gap-1"
                                    >
                                        <span>Switch to 10-Stage Lecture</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>

                                {/* Full Architecture & Code Blueprint */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm">
                                    <TeachingBoard
                                        stage={stages[0] || currentStage}
                                        sessionId={sessionId}
                                        topic={topic}
                                        adaptiveReExplanation={adaptiveReExplanation}
                                        onMCQComplete={handleMCQComplete}
                                        onWhiteboardStroke={isBroadcasting ? handleTeacherWhiteboardStroke : null}
                                        onWhiteboardClear={isBroadcasting ? handleTeacherWhiteboardClear : null}
                                        syncedStroke={syncedStroke}
                                        remoteClearSignal={remoteClearSignal}
                                    />
                                </div>

                                {/* Interactive Conversational Tutor Chat Panel */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-4">
                                    <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                                        <Bot size={18} className="text-[#ea580c]" />
                                        <h3 className="text-sm font-black text-slate-900">Ask Your Personal AI Tutor Anything</h3>
                                    </div>

                                    {/* Quick Socratic Prompt Chips */}
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            "Explain this to me like I'm 5",
                                            "Show a line-by-line dry run with numbers",
                                            "What are the top 3 interview gotchas?",
                                            "Give me an intuitive physical analogy"
                                        ].map((chip, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => sendTutorQuestion(chip)}
                                                disabled={tutorLoading}
                                                className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-900 border border-slate-200 hover:border-orange-300 transition-all cursor-pointer"
                                            >
                                                <span className="inline-flex items-center gap-1.5"><Sparkles size={12} className="text-amber-500" /> {chip}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* Q&A Chat History */}
                                    {tutorMessages.length > 0 && (
                                        <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-slate-50 rounded-2xl border border-slate-200">
                                            {tutorMessages.map((m, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`p-3.5 rounded-2xl text-xs ${
                                                        m.role === 'user'
                                                            ? 'bg-[#ea580c] text-white ml-8 font-bold'
                                                            : 'bg-white text-slate-800 mr-8 font-medium border border-slate-200 shadow-2xs leading-relaxed whitespace-pre-line'
                                                    }`}
                                                >
                                                    {m.role === 'ai' && (
                                                        <span className="font-black text-[#ea580c] block mb-1">EduSync Tutor:</span>
                                                    )}
                                                    {m.text}
                                                </div>
                                            ))}
                                            {tutorLoading && (
                                                <div className="flex items-center gap-2 p-3 text-xs font-bold text-[#ea580c]">
                                                    <Loader2 size={14} className="animate-spin" />
                                                    <span>Tutor is formulating pedagogical answer...</span>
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
                                            placeholder={`Ask anything about ${topic}... (e.g. "Why is this better than an array?")`}
                                            className="flex-1 bg-slate-50 border-2 border-slate-200 focus:border-[#ea580c] focus:bg-white rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none transition-all"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => sendTutorQuestion()}
                                            disabled={tutorLoading || !tutorInput.trim()}
                                            className="px-5 py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                                            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                        >
                                            {tutorLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                                            <span className="hidden sm:inline">Ask</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── MODE 2: QUESTIONS BASED STYLE (SOCRATIC DIAGNOSTIC ARENA) ── */}
                        {activeViewMode === 'practice' && (
                            <div className="space-y-5">
                                {/* Mode Banner */}
                                <div className="p-4 rounded-3xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-xs">
                                            <Target size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">Questions Based Style: Socratic Diagnostic Arena</h3>
                                            <p className="text-xs text-slate-600 font-semibold">Targeted challenge questions with forensic misconception diagnosis</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveViewMode('live_teacher')}
                                        className="text-xs font-black uppercase tracking-wider text-[#ea580c] hover:underline cursor-pointer flex items-center gap-1"
                                    >
                                        <span>Switch to 10-Stage Lecture</span>
                                        <ArrowRight size={12} />
                                    </button>
                                </div>

                                {/* Diagnostic Question Arena Card */}
                                <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 shadow-sm">
                                    <TeachingBoard
                                        stage={stages.find(s => s.id === 'practice') || currentStage}
                                        sessionId={sessionId}
                                        topic={topic}
                                        adaptiveReExplanation={adaptiveReExplanation}
                                        onMCQComplete={handleMCQComplete}
                                        onWhiteboardStroke={isBroadcasting ? handleTeacherWhiteboardStroke : null}
                                        onWhiteboardClear={isBroadcasting ? handleTeacherWhiteboardClear : null}
                                        syncedStroke={syncedStroke}
                                        remoteClearSignal={remoteClearSignal}
                                    />
                                </div>
                            </div>
                        )}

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
                                            onMCQComplete={handleMCQComplete}
                                            onWhiteboardStroke={isBroadcasting ? handleTeacherWhiteboardStroke : null}
                                            onWhiteboardClear={isBroadcasting ? handleTeacherWhiteboardClear : null}
                                            syncedStroke={syncedStroke}
                                            remoteClearSignal={remoteClearSignal}
                                        />
                                    </motion.div>
                                </AnimatePresence>

                                {/* ── Navigation Footer ── */}
                                <div className="flex items-center justify-between gap-3 pt-2">
                                    <button
                                        onClick={handlePrevStage}
                                        disabled={currentStageIndex === 0}
                                        className="flex items-center gap-2 px-5 py-3 rounded-2xl border-2 border-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                                    >
                                        <ArrowLeft size={15} /> Previous Stage
                                    </button>

                                    {isFinalStage ? (
                                        <button
                                            onClick={handleFinishSession}
                                            className="flex items-center gap-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                                            style={{ color: '#ffffff' }}
                                        >
                                            <Trophy size={16} className="text-white" /> Complete Session
                                        </button>
                                    ) : (
                                        <button
                                            onClick={handleNextStage}
                                            className="flex items-center gap-2 px-7 py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                                            style={{ color: '#ffffff' }}
                                        >
                                            <span>Next Stage</span>
                                            <ArrowRight size={15} className="text-white" />
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* ── Right: Student Controls (Desktop) ── */}
                    <div className="hidden xl:block w-72 shrink-0 sticky top-20">
                        <StudentControls
                            stages={stages}
                            currentStageIndex={currentStageIndex}
                            onGoToStage={goToStage}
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
                </div>
            </div>

            {/* ── Mobile Controls Bar ── */}
            <div className="xl:hidden fixed bottom-6 left-4 right-4 z-30">
                <StudentControls
                    stages={stages}
                    currentStageIndex={currentStageIndex}
                    onGoToStage={goToStage}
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

            {/* ── Live Doubts Panel ── */}
            <DoubtsChat
                sessionId={sessionId}
                currentStageIndex={currentStageIndex}
                stageTitle={currentStage?.title}
            />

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
                                className="w-full py-2.5 rounded-2xl bg-[#ea580c] text-white font-black text-xs uppercase tracking-wider hover:bg-[#c2410c] transition-all cursor-pointer"
                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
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

export default LiveTeachingSession;
