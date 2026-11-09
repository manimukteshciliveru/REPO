import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import { 
    FileText, Type, Book, Cpu, Sparkles, Mic, ArrowRight,
    Activity, Radio, Play, Brain, Target, Zap, GraduationCap,
    Layers, CheckCircle2
} from 'lucide-react';
import { motion } from 'framer-motion';
import api from '../utils/api';
import toast from 'react-hot-toast';

export default function TeacherDashboard() {
    const [activeLiveQuiz, setActiveLiveQuiz] = useState(null);
    const navigate = useNavigate();

    // Check for any currently active live quiz hosted by this teacher
    useEffect(() => {
        const fetchActive = async () => {
            try {
                const res = await api.get('/quiz/live/active-teacher');
                if (res.data?.activeQuiz) {
                    setActiveLiveQuiz(res.data.activeQuiz);
                }
            } catch (err) {
                console.error('Error fetching active live quiz:', err);
            }
        };
        fetchActive();
    }, []);


    return (
        <DashboardLayout role="teacher">
            <div className="w-full relative space-y-6">

                {/* ── ACTIVE LIVE CLASSROOM REVISIT BANNER ── */}
                {activeLiveQuiz && (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="w-full bg-gradient-to-r from-orange-50/70 via-white to-amber-50/40 rounded-[2rem] p-6 sm:p-7 text-[#0f172a] shadow-[0_8px_30px_rgba(234,88,12,0.08)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-2 border-orange-200/90 relative overflow-hidden"
                    >
                        <div className="flex items-center gap-4 z-10">
                            <div className="w-14 h-14 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-500/25 border border-orange-400/40">
                                <Radio size={28} className="text-white animate-pulse" />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 bg-orange-100/90 text-[#c2410c] border border-orange-200/90 font-black text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full shadow-2xs">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#ea580c] animate-ping" />
                                        ⚡ Live Classroom In Progress
                                    </span>
                                    <span className="font-mono text-xs font-black bg-slate-900 text-white px-3 py-1 rounded-lg border border-slate-800 tracking-wider shadow-2xs">
                                        PIN: {activeLiveQuiz.joinCode}
                                    </span>
                                </div>
                                <h3 className="text-xl sm:text-2xl font-black mt-1 text-[#0f172a] tracking-tight">
                                    {activeLiveQuiz.title}
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-600 font-semibold max-w-xl leading-relaxed mt-1">
                                    You have a live room active right now! If you navigated back by mistake, click below to immediately resume question control, view student responses, or advance questions.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center w-full md:w-auto shrink-0 z-10">
                            <button
                                onClick={() => navigate(`/live-room-teacher/${activeLiveQuiz.joinCode}`)}
                                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer border-none"
                            >
                                <Play size={16} className="fill-white text-white" />
                                <span>Revisit Live Room</span>
                            </button>
                        </div>
                    </motion.div>
                )}

                                {/* ── CARD 1: UNIFIED AI ASSESSMENT & LECTURE DEPTH STUDIO ── */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2.5 px-2">
                        <Cpu className="text-[var(--text-accent)]" size={18} />
                        <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                            AI Assessment & Lecture Depth Studio
                        </h2>
                    </div>

                    <div className="bg-gradient-to-br from-white via-slate-50 to-[var(--accent-sand)]/50 border-2 border-[var(--border-color)] rounded-[2.5rem] p-8 sm:p-10 shadow-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 relative overflow-hidden">
                        <div className="space-y-4 max-w-3xl z-10">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="p-3.5 rounded-2xl bg-[var(--bg-saffron)] text-white shadow-md">
                                    <Sparkles size={26} className="!text-white" style={{ color: '#ffffff', stroke: '#ffffff' }} />
                                </div>
                                <span className="px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-[var(--accent-sand)] text-[var(--text-accent)] border border-[var(--border-color)]">
                                    Unified Assessment & Pedagogical Depth Engine
                                </span>
                                <span className="px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-orange-100 text-orange-900 border border-orange-200">
                                    10-Dimension AI Scoring
                                </span>
                            </div>

                            <div className="space-y-2">
                                <h3 className="text-2xl sm:text-3xl font-black text-[#0f172a] italic tracking-tight" style={{ color: '#0f172a' }}>
                                    AI Assessment & <span className="text-[var(--text-accent)]">Lecture Depth Studio</span>
                                </h3>
                                <p className="text-sm font-bold text-[#334155] leading-relaxed" style={{ color: '#334155' }}>
                                    All-in-one assessment generation and lecture depth analysis. Generate diagnostic quizzes from syllabus topics, PDFs, and code prompts — OR upload your lecture audio and transcripts to assess clarity, pacing, and prerequisite coverage while automatically generating grounded assessments directly from what was taught.
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-2 pt-2">
                                {[
                                    { label: 'Topics & Concepts', icon: Book },
                                    { label: 'PDFs & Documents', icon: FileText },
                                    { label: 'Raw Text & Code', icon: Type },
                                    { label: 'Voice & Lecture Audio', icon: Mic },
                                    { label: 'Pacing & Clarity Audit', icon: Activity },
                                    { label: 'Auto-Grounded Quizzes', icon: Sparkles }
                                ].map((inputItem, i) => (
                                    <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white border border-slate-300 text-[#0f172a] shadow-2xs">
                                        <inputItem.icon size={14} className="text-[var(--text-accent)]" />
                                        <span>{inputItem.label}</span>
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 z-10 w-full sm:w-auto">
                            <button
                                onClick={() => navigate('/create-quiz')}
                                className="bg-[var(--bg-saffron)] hover:bg-[var(--bg-saffron-hover)] text-white-force flex items-center justify-center gap-3 px-8 py-4.5 rounded-2xl active:scale-95 shadow-lg hover:shadow-xl transition-all shrink-0 cursor-pointer group border-none outline-none"
                                style={{ color: '#ffffff' }}
                            >
                                <span className="font-black text-sm tracking-wider uppercase" style={{ color: '#ffffff' }}>Create Quiz Now</span>
                                <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform !text-white" style={{ color: '#ffffff' }} />
                            </button>
                            <button
                                onClick={() => navigate('/teacher-depth')}
                                className="bg-[#ea580c] hover:bg-[#c2410c] text-white flex items-center justify-center gap-3 px-8 py-4.5 rounded-2xl active:scale-95 shadow-lg hover:shadow-xl transition-all cursor-pointer group border-none outline-none"
                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                            >
                                <Mic size={18} className="text-white" />
                                <span className="font-black text-sm tracking-wider uppercase text-white" style={{ color: '#ffffff' }}>Analyze Lecture Depth</span>
                            </button>
                            <button
                                onClick={() => navigate('/teacher-depth/history')}
                                className="bg-white hover:bg-orange-50 text-orange-700 border-2 border-orange-200 flex items-center justify-center gap-2 px-6 py-3 rounded-2xl active:scale-95 transition-all cursor-pointer font-black text-xs uppercase tracking-wider outline-none shadow-2xs"
                            >
                                <Activity size={16} className="text-[#ea580c]" />
                                <span>Depth History & Ledger</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* ── CARD 2: EDUSYNC AI ADAPTIVE TEACHING & PEDAGOGICAL COACH ── */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2.5 px-2">
                        <Brain className="text-[#ea580c]" size={18} />
                        <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                            EduSync AI Adaptive Teaching & Pedagogical Coach
                        </h2>
                    </div>

                    <div className="bg-gradient-to-br from-amber-50/60 via-white to-orange-50/40 border-2 border-amber-300/80 rounded-[2.5rem] p-8 sm:p-10 shadow-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 relative overflow-hidden">
                        <div className="space-y-4 max-w-3xl z-10">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="p-3.5 rounded-2xl bg-amber-600 text-white shadow-md flex items-center justify-center shrink-0">
                                    <GraduationCap size={26} className="text-white" />
                                </div>
                                <span className="px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-100 text-amber-900 border border-amber-200">
                                    Account-Tracked Knowledge Ledger
                                </span>
                                <span className="px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-100 text-emerald-900 border border-emerald-200">
                                    Prerequisite Gap Forensics
                                </span>
                            </div>

                            <div className="space-y-2">
                                <h3 className="text-2xl sm:text-3xl font-black text-[#0f172a] italic tracking-tight">
                                    EduSync: <span className="text-[#ea580c]">Adaptive AI Teacher & Faculty Coach</span>
                                </h3>
                                <p className="text-sm font-bold text-[#334155] leading-relaxed">
                                    EduSync is your dedicated, continuous teaching engine. Built on persistent database telemetry for every account — tracking what students and teachers have submitted, what they know, retention decay, and prerequisite gaps. For faculty, it highlights exactly where your class is lagging and delivers 10-minute targeted remediation plans.
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-2 pt-2">
                                {[
                                    { label: 'Database Cognitive Memory', icon: Brain },
                                    { label: 'Prerequisite Gap Detection', icon: Target },
                                    { label: '10-Min Remediation Plans', icon: Zap },
                                    { label: 'Feynman Visual Analogies', icon: Layers },
                                    { label: 'Real-Time Doubt Interruption', icon: Sparkles }
                                ].map((item, i) => (
                                    <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white border border-amber-200 text-[#0f172a] shadow-2xs">
                                        <item.icon size={14} className="text-[#ea580c]" />
                                        <span>{item.label}</span>
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 z-10 w-full sm:w-auto">
                            <button
                                onClick={() => navigate('/edusync')}
                                className="bg-[#ea580c] hover:bg-[#c2410c] text-white flex items-center justify-center gap-3 px-8 py-5 rounded-2xl active:scale-95 shadow-lg hover:shadow-xl transition-all cursor-pointer group border-none outline-none"
                                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                            >
                                <span className="font-black text-sm tracking-wider uppercase text-white" style={{ color: '#ffffff' }}>Open EduSync AI Tutor</span>
                                <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform text-white" style={{ color: '#ffffff' }} />
                            </button>
                            <button
                                onClick={() => navigate('/edusync/profile')}
                                className="bg-white hover:bg-amber-50 text-amber-900 border-2 border-amber-300 flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl active:scale-95 transition-all cursor-pointer font-black text-xs uppercase tracking-wider outline-none shadow-2xs"
                            >
                                <Target size={16} className="text-[#ea580c]" />
                                <span>Class Telemetry & Gaps</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
