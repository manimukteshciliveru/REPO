import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    Brain, Target, Sparkles, CheckCircle2, AlertTriangle, ArrowRight,
    TrendingUp, Award, Zap, BookOpen, Layers, RefreshCw, ChevronRight,
    Compass, Clock, Check
} from 'lucide-react';
import api from '../../utils/api';
import AuthContext from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';
import { ecosyncToast } from '../../utils/ecosyncToast';

const PREFERRED_METHODS = [
    { id: 'visual', label: 'Visual Diagrams', icon: '📐', desc: 'Mermaid charts, memory flow, AST diagrams' },
    { id: 'analogy', label: 'Feynman Analogies', icon: '💡', desc: 'Real-world physical models and metaphors' },
    { id: 'simple', label: 'Simple / ELI5', icon: '🔬', desc: 'Plain language, fundamental first principles' },
    { id: 'code', label: 'Polyglot Code', icon: '💻', desc: 'Multi-language implementation traces' },
    { id: 'examples', label: 'Real-World Examples', icon: '📝', desc: 'Concrete industrial use cases and apps' },
];

export default function StudentCognitiveProfile() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState(null);
    const [recommendations, setRecommendations] = useState(null);
    const [recentSessions, setRecentSessions] = useState([]);
    const [updatingPref, setUpdatingPref] = useState(false);
    const [error, setError] = useState(null);

    const role = user?.role === 'teacher' ? 'teacher' : 'student';

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get('/edusync/profile');
            if (res.data?.success) {
                setProfile(res.data.profile);
                setRecommendations(res.data.recommendations);
                setRecentSessions(res.data.recentSessions || []);
            } else {
                throw new Error(res.data?.error || 'Failed to load profile');
            }
        } catch (err) {
            setError(err.message || 'Error fetching cognitive profile');
        } finally {
            setLoading(false);
        }
    };

    const handleSelectPreference = async (methodId) => {
        setUpdatingPref(true);
        try {
            const res = await api.post('/edusync/profile/preference', { preferredMethod: methodId });
            if (res.data?.success) {
                setProfile(prev => ({ ...prev, preferredMethod: methodId }));
                ecosyncToast.success('Learning strategy updated!');
            }
        } catch (_) {
            ecosyncToast.error('Could not save preference');
        } finally {
            setUpdatingPref(false);
        }
    };

    const launchTopicSession = (topicName, mode = 'live_teacher') => {
        navigate('/edusync', {
            state: { initialQuery: topicName, initialMode: mode }
        });
    };

    if (loading) {
        return (
            <DashboardLayout role={role}>
                <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
                    <div className="w-10 h-10 border-4 border-orange-200 border-t-[#ea580c] rounded-full animate-spin" />
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Synthesizing Cognitive Profile & Roadmap...
                    </p>
                </div>
            </DashboardLayout>
        );
    }

    const mastered = profile?.topicsMastered || [];
    const weaknesses = profile?.weaknesses || [];
    const misconceptions = profile?.misconceptions || [];
    const studyPlan = recommendations?.studyPlan || [];

    return (
        <DashboardLayout role={role}>
            <div className="w-full relative space-y-8 pb-12 max-w-5xl mx-auto">

                {/* ── Hero Banner ── */}
                <div className="bg-gradient-to-br from-orange-50 via-amber-50/40 to-white border-2 border-orange-200 rounded-[2.5rem] p-6 sm:p-8 shadow-sm relative overflow-hidden">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                        <div className="space-y-3 max-w-2xl">
                            <div className="inline-flex items-center gap-2 bg-orange-100 text-orange-900 border border-orange-200 px-3.5 py-1 rounded-full shadow-2xs">
                                <Brain size={14} className="text-[#ea580c]" />
                                <span className="text-[10px] font-black uppercase tracking-widest">
                                    EcoSync Cognitive Memory
                                </span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight">
                                Personalized Cognitive <span className="text-[#ea580c]">Profile & Study Plan</span>
                            </h1>

                            <p className="text-xs sm:text-sm text-slate-600 font-semibold leading-relaxed">
                                Continuous evaluation of your conceptual mastery, diagnosed misconceptions, and an adaptive roadmap tailored to your cognitive trajectory.
                            </p>
                        </div>

                        {/* Quick Stats Grid */}
                        <div className="grid grid-cols-2 gap-3 shrink-0">
                            <div className="bg-white border-2 border-slate-200 p-4 rounded-2xl shadow-2xs text-center">
                                <p className="text-2xl font-black text-[#ea580c]">{mastered.length}</p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mt-0.5">Mastered</p>
                            </div>
                            <div className="bg-white border-2 border-slate-200 p-4 rounded-2xl shadow-2xs text-center">
                                <p className="text-2xl font-black text-rose-600">{weaknesses.length}</p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mt-0.5">Weaknesses</p>
                            </div>
                            <div className="bg-white border-2 border-slate-200 p-4 rounded-2xl shadow-2xs text-center">
                                <p className="text-2xl font-black text-amber-600">{misconceptions.length}</p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mt-0.5">Misconceptions</p>
                            </div>
                            <div className="bg-white border-2 border-slate-200 p-4 rounded-2xl shadow-2xs text-center">
                                <p className="text-2xl font-black text-emerald-600">{profile?.totalSessionsCompleted || 0}</p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mt-0.5">Sessions</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── 3-Step Actionable Study Roadmap ── */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                        <Compass size={16} className="text-[#ea580c]" />
                        <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                            Actionable Personalized Study Roadmap
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {studyPlan.map((step, idx) => (
                            <div
                                key={idx}
                                className="bg-white border-2 border-slate-200 hover:border-orange-300 rounded-3xl p-5 shadow-sm transition-all flex flex-col justify-between space-y-4 group"
                            >
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="w-8 h-8 rounded-xl bg-orange-100 text-[#ea580c] font-black text-xs flex items-center justify-center">
                                            0{step.step}
                                        </span>
                                        <span className="text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-full">
                                            {step.action}
                                        </span>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-black text-[#0f172a] group-hover:text-orange-600 transition-colors">
                                            {step.topic}
                                        </h3>
                                        <p className="text-xs text-slate-500 font-semibold leading-relaxed mt-1">
                                            {step.goal}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => launchTopicSession(step.topic, step.method)}
                                    className="w-full py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer border-none"
                                    style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                >
                                    <span>Start {step.action.split(' ')[0]}</span>
                                    <ArrowRight size={13} className="text-white" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── Preferred Learning Strategy (Feynman / Visual / Code / ELI5) ── */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                            <Layers size={16} className="text-[#ea580c]" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                Cognitive Learning Style Preference
                            </h2>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                            Adapts AI Narration & Whiteboard
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {PREFERRED_METHODS.map((method) => {
                            const isSelected = profile?.preferredMethod === method.id;
                            return (
                                <button
                                    key={method.id}
                                    type="button"
                                    onClick={() => handleSelectPreference(method.id)}
                                    disabled={updatingPref}
                                    className={`p-4 rounded-3xl transition-all cursor-pointer flex flex-col justify-between text-left space-y-3 ${
                                        isSelected
                                            ? 'bg-orange-50/80 border-2 border-[#ea580c] shadow-md ring-2 ring-[#ea580c]/20'
                                            : 'bg-white border-2 border-slate-200 hover:border-orange-200 hover:bg-slate-50 shadow-2xs'
                                    }`}
                                >
                                    <div className="flex items-center justify-between w-full">
                                        <span className="text-xl">{method.icon}</span>
                                        {isSelected && (
                                            <span className="p-1 rounded-full bg-[#ea580c] text-white">
                                                <Check size={10} />
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-[#0f172a]">{method.label}</p>
                                        <p className="text-[11px] text-slate-500 font-semibold leading-snug mt-1">{method.desc}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ── Cognitive Misconceptions Diagnosed ── */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                            <AlertTriangle size={16} className="text-amber-600" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                Diagnosed Cognitive Misconceptions ({misconceptions.length})
                            </h2>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-full">
                            Forensic Log
                        </span>
                    </div>

                    {misconceptions.length === 0 ? (
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-8 text-center space-y-2">
                            <CheckCircle2 size={32} className="text-emerald-500 mx-auto" />
                            <h3 className="text-sm font-black text-[#0f172a]">No Cognitive Traps Detected</h3>
                            <p className="text-xs text-slate-500 font-semibold max-w-sm mx-auto">
                                You haven't triggered any recurring conceptual traps in recent sessions. Great conceptual hygiene!
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {misconceptions.map((m, i) => (
                                <div
                                    key={i}
                                    className="bg-white border-2 border-amber-200 rounded-3xl p-5 shadow-2xs space-y-3 flex flex-col justify-between"
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2 py-0.5 rounded-full">
                                                {m.topic}
                                            </span>
                                            <span className="text-[11px] font-black text-rose-600">
                                                Triggered {m.count || 1}x
                                            </span>
                                        </div>

                                        <h4 className="text-xs font-black text-[#0f172a] leading-relaxed">
                                            Trap: {m.trap}
                                        </h4>

                                        {m.context && (
                                            <p className="text-[11px] text-slate-500 font-medium italic bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                                                "{m.context}"
                                            </p>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => launchTopicSession(m.topic, 'live_teacher')}
                                        className="w-full py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>Targeted Re-Teaching</span>
                                        <ArrowRight size={12} className="text-orange-900" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* ── Recent History & Mastered Topics ── */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Mastered Topics */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 px-1">
                            <Award size={15} className="text-[#ea580c]" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                Verified Mastered Topics ({mastered.length})
                            </h2>
                        </div>
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-5 shadow-2xs min-h-[140px] space-y-2">
                            {mastered.length === 0 ? (
                                <p className="text-xs text-slate-500 font-semibold italic text-center py-6">
                                    Complete classroom stages and MCQ assessments to register mastered concepts.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {mastered.map((t, idx) => (
                                        <span
                                            key={idx}
                                            className="px-3.5 py-1.5 rounded-full text-xs font-black bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-1.5 shadow-2xs"
                                        >
                                            <CheckCircle2 size={12} className="text-emerald-600" />
                                            <span>{t}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Identified Weaknesses */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 px-1">
                            <Target size={15} className="text-rose-600" />
                            <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                Concepts Flagged for Review ({weaknesses.length})
                            </h2>
                        </div>
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-5 shadow-2xs min-h-[140px] space-y-2">
                            {weaknesses.length === 0 ? (
                                <p className="text-xs text-slate-500 font-semibold italic text-center py-6">
                                    No weak concepts recorded. All evaluated checkpoints are clear!
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {weaknesses.map((w, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => launchTopicSession(w, 'live_teacher')}
                                            className="px-3.5 py-1.5 rounded-full text-xs font-black bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
                                        >
                                            <AlertTriangle size={12} className="text-rose-600" />
                                            <span>{w}</span>
                                            <ArrowRight size={10} className="text-rose-600" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

            </div>
        </DashboardLayout>
    );
}
