import { useState, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Upload, Mic, MicOff, Send, Loader2, Brain, BarChart3,
    BookOpen, ChevronRight, FileText, Layers, GraduationCap, Info,
    Sparkles, Activity, History, ArrowRight, ShieldCheck, CheckCircle2
} from 'lucide-react';
import api from '../../utils/api';
import AuthContext from '../../context/AuthContext';
import DashboardLayout from '../../components/DashboardLayout';

const LEVEL_OPTIONS = [
    { value: 'beginner',     label: 'Beginner',     desc: '1st year / Foundation' },
    { value: 'intermediate', label: 'Intermediate',  desc: '2nd–3rd year / Core CS' },
    { value: 'advanced',     label: 'Advanced',      desc: 'Final year / PG / Research' },
];

const SCORING_PREVIEW = [
    { icon: '🎯', label: 'Concept Coverage', desc: 'Syllabus depth & key topic fulfillment' },
    { icon: '🔬', label: 'Depth Adequacy', desc: 'Rigor & technical detail of explanations' },
    { icon: '⚓', label: 'Prerequisite Anchoring', desc: 'Foundational grounding & readiness checks' },
    { icon: '🔄', label: 'Logical Flow & Pacing', desc: 'Smooth conceptual transitions & rhythm' },
    { icon: '💡', label: 'Analogy Quality', desc: 'Real-world physical mental models' },
    { icon: '📋', label: 'Example Richness', desc: 'Worked problems from basic to edge cases' },
    { icon: '🛡️', label: 'Misconception Forensics', desc: 'Anticipation of common student traps' },
    { icon: '🎙️', label: 'Clarity & Vocal Habits', desc: 'WPM, pause points, and filler words' },
    { icon: '⚡', label: 'Invariant Preservation', desc: 'Algorithmic guarantees & state integrity' },
    { icon: '🗺️', label: 'Synthesis & Next Steps', desc: 'Summary blueprints & cheat sheets' },
];

export default function TeacherDepthUpload() {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    // Form state
    const [transcript, setTranscript] = useState('');
    const [topic, setTopic] = useState('');
    const [className, setClassName] = useState('');
    const [level, setLevel] = useState('intermediate');
    const [durationMin, setDurationMin] = useState('');
    const [audioTitle, setAudioTitle] = useState('');

    // UI state
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isListening, setIsListening] = useState(false);
    const [inputMode, setInputMode] = useState('paste'); // 'paste' | 'voice'
    const [dragOver, setDragOver] = useState(false);

    const recognitionRef = useRef(null);
    const fileInputRef = useRef(null);

    // ── Voice Capture ──
    const startVoice = () => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) { alert('Voice not supported. Use Chrome.'); return; }

        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.continuous = true;
        rec.interimResults = true;

        let finalTranscript = transcript;

        rec.onstart = () => setIsListening(true);
        rec.onend = () => { setIsListening(false); setTranscript(finalTranscript); };
        rec.onerror = () => setIsListening(false);

        rec.onresult = (event) => {
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const t = event.results[i][0].transcript;
                if (event.results[i].isFinal) finalTranscript += ' ' + t;
                else interim = t;
            }
            setTranscript(finalTranscript + (interim ? ' ' + interim : ''));
        };

        recognitionRef.current = rec;
        rec.start();
    };

    const stopVoice = () => {
        recognitionRef.current?.stop();
        setIsListening(false);
    };

    // ── File Upload (.txt) ──
    const handleFileRead = (file) => {
        if (!file) return;
        setAudioTitle(file.name.replace(/\.[^.]+$/, ''));
        const reader = new FileReader();
        reader.onload = (e) => setTranscript(e.target.result || '');
        reader.readAsText(file);
    };

    const handleFileDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file && (file.type === 'text/plain' || file.name.endsWith('.txt'))) {
            handleFileRead(file);
        }
    };

    // ── Submit ──
    const handleAnalyze = async () => {
        if (!transcript.trim()) { setError('Please paste or record a transcript.'); return; }
        if (!topic.trim())      { setError('Please enter the lecture topic.'); return; }
        if (!className.trim())  { setError('Please enter the class name.'); return; }

        setLoading(true);
        setError(null);

        try {
            const res = await api.post('/teacher-depth/analyze', {
                transcript,
                topic: topic.trim(),
                className: className.trim(),
                level,
                durationSec: durationMin ? Math.round(parseFloat(durationMin) * 60) : 0,
                audioTitle: audioTitle.trim()
            });

            if (!res.data?.success) throw new Error(res.data?.error || 'Analysis failed');

            navigate(`/teacher-depth/report/${res.data.sessionId}`, {
                state: { report: res.data }
            });
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Analysis pipeline error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <DashboardLayout role="teacher">
            <div className="w-full relative space-y-6 pb-12">

                {/* ── Page Header Banner ── */}
                <div className="bg-gradient-to-r from-orange-50/70 via-white to-amber-50/40 border-2 border-orange-200/90 rounded-[2rem] p-6 sm:p-8 text-[#0f172a] shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
                    <div className="space-y-3 z-10 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 bg-orange-100 text-orange-800 border border-orange-200 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-2xs">
                                <Sparkles size={12} className="text-orange-600" />
                                AI Pedagogical Coaching
                            </span>
                            <span className="bg-amber-100 text-amber-900 border border-amber-200 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-2xs">
                                10-Dimension Analysis
                            </span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black text-[#0f172a] italic tracking-tight">
                            Teacher <span className="text-[#ea580c]">Depth Analysis</span>
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-600 font-semibold leading-relaxed">
                            Upload or record your lecture transcript. Get deep forensic scoring across clarity, prerequisite grounding, stuck moments, pacing, and per-class syllabus coverage.
                        </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 z-10">
                        <button
                            onClick={() => navigate('/teacher-depth/history')}
                            className="px-5 py-3 rounded-2xl bg-white hover:bg-orange-50 text-orange-700 border-2 border-orange-200 font-black text-xs uppercase tracking-wider shadow-sm hover:shadow-md active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                        >
                            <History size={16} />
                            <span>View History & Ledger</span>
                        </button>
                    </div>
                </div>

                {/* ── Main Grid ── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* Left Form: Details & Transcript */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* Lecture Meta Card */}
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
                            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                                <FileText size={18} className="text-[#ea580c]" />
                                <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                    Lecture Metadata
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5 block">
                                        Topic / Concept *
                                    </label>
                                    <input
                                        value={topic}
                                        onChange={e => setTopic(e.target.value)}
                                        placeholder="e.g. Linked Lists, Binary Search Trees"
                                        className="w-full px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-semibold placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5 block">
                                        Class / Section *
                                    </label>
                                    <input
                                        value={className}
                                        onChange={e => setClassName(e.target.value)}
                                        placeholder="e.g. CS-3A, B.Tech 3rd Year"
                                        className="w-full px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-semibold placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5 block">
                                        Depth Level
                                    </label>
                                    <select
                                        value={level}
                                        onChange={e => setLevel(e.target.value)}
                                        className="w-full px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-semibold focus:outline-none focus:border-orange-500 focus:bg-white transition-all cursor-pointer"
                                    >
                                        {LEVEL_OPTIONS.map(o => (
                                            <option key={o.value} value={o.value}>
                                                {o.label} — {o.desc}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5 block">
                                        Approx Duration (Minutes)
                                    </label>
                                    <input
                                        type="number"
                                        value={durationMin}
                                        onChange={e => setDurationMin(e.target.value)}
                                        placeholder="e.g. 45"
                                        min={1}
                                        className="w-full px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-semibold placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5 block">
                                    Recording / Session Title (Optional)
                                </label>
                                <input
                                    value={audioTitle}
                                    onChange={e => setAudioTitle(e.target.value)}
                                    placeholder="e.g. Lecture_Week04_LinkedLists_Operations"
                                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-semibold placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                                />
                            </div>
                        </div>

                        {/* Transcript Studio Card */}
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 sm:p-7 shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <Mic size={18} className="text-[#ea580c]" />
                                    <h2 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                        Lecture Transcript Content *
                                    </h2>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setInputMode('paste')}
                                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border cursor-pointer ${
                                            inputMode === 'paste'
                                                ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-2xs'
                                                : 'bg-white text-slate-600 border-slate-200 hover:border-orange-300'
                                        }`}
                                    >
                                        Text / Paste
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setInputMode('voice')}
                                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border cursor-pointer ${
                                            inputMode === 'voice'
                                                ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-2xs'
                                                : 'bg-white text-slate-600 border-slate-200 hover:border-orange-300'
                                        }`}
                                    >
                                        Live Voice Mic
                                    </button>
                                </div>
                            </div>

                            {/* Drop Zone */}
                            <div
                                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={handleFileDrop}
                                onClick={() => fileInputRef.current?.click()}
                                className={`flex items-center justify-center gap-3 px-4 py-4 rounded-2xl border-2 border-dashed cursor-pointer transition-all text-xs font-bold ${
                                    dragOver
                                        ? 'border-orange-500 bg-orange-100/70 text-orange-900'
                                        : 'border-orange-200 bg-orange-50/40 text-orange-800 hover:bg-orange-50 hover:border-orange-300'
                                }`}
                            >
                                <Upload size={16} className="text-orange-600" />
                                <span>Drop a .txt transcript file here, or click to upload</span>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".txt,text/plain"
                                    className="hidden"
                                    onChange={e => handleFileRead(e.target.files?.[0])}
                                />
                            </div>

                            {/* Textarea */}
                            <div className="relative">
                                <textarea
                                    value={transcript}
                                    onChange={e => setTranscript(e.target.value)}
                                    placeholder={inputMode === 'voice'
                                        ? 'Click "Start Recording" below to speak. Your lecture will transcribe here in real time...'
                                        : 'Paste your lecture transcript here (from Zoom, Teams, Google Meet, Whisper, Otter.ai, or notes)...'}
                                    rows={10}
                                    className="w-full resize-none p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 text-sm text-[#0f172a] font-medium placeholder-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-all leading-relaxed"
                                />
                            </div>

                            <div className="flex items-center justify-between pt-1">
                                <span className="text-xs font-bold text-slate-500">
                                    {transcript.trim().split(/\s+/).filter(Boolean).length} words detected
                                </span>
                                {inputMode === 'voice' && (
                                    <button
                                        type="button"
                                        onClick={isListening ? stopVoice : startVoice}
                                        className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm ${
                                            isListening
                                                ? 'bg-red-500 text-white animate-pulse'
                                                : 'bg-[#ea580c] hover:bg-[#c2410c] text-white'
                                        }`}
                                    >
                                        {isListening ? (
                                            <><MicOff size={14} /> Stop Recording</>
                                        ) : (
                                            <><Mic size={14} /> Start Recording</>
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Error Banner */}
                        {error && (
                            <motion.div
                                initial={{ opacity: 0, y: 5 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-xs font-bold text-red-700 flex items-center gap-2"
                            >
                                <span>⚠️</span>
                                <span>{error}</span>
                            </motion.div>
                        )}

                        {/* Analyze Submit Button */}
                        <button
                            type="button"
                            onClick={handleAnalyze}
                            disabled={loading}
                            className="w-full bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl shadow-md hover:shadow-xl hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-3 cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed" style={{ backgroundColor: '#ea580c', color: '#ffffff', opacity: 1 }}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={18} className="animate-spin text-white" />
                                    <span>Synthesizing 10-Dimension Forensics...</span>
                                </>
                            ) : (
                                <>
                                    <Brain size={18} className="text-white" />
                                    <span>Run Teacher Depth Analysis</span>
                                    <ArrowRight size={18} className="text-white" />
                                </>
                            )}
                        </button>
                    </div>

                    {/* Right Column: 10-Dimension Rubric Card */}
                    <div className="space-y-6">
                        <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
                            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                                <Activity size={18} className="text-[#ea580c]" />
                                <h3 className="text-xs font-black uppercase tracking-widest text-[#334155]">
                                    Evaluation Rubric
                                </h3>
                            </div>
                            <p className="text-xs text-slate-500 font-semibold leading-relaxed">
                                Our AI engine assesses each lecture against 10 gold-standard pedagogical criteria:
                            </p>

                            <div className="space-y-2.5">
                                {SCORING_PREVIEW.map((item, i) => (
                                    <div
                                        key={i}
                                        className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-orange-300 hover:bg-orange-50/40 transition-all flex items-start gap-3"
                                    >
                                        <span className="text-base shrink-0 mt-0.5">{item.icon}</span>
                                        <div>
                                            <p className="text-xs font-black text-[#0f172a]">{item.label}</p>
                                            <p className="text-[11px] text-slate-500 font-semibold leading-tight mt-0.5">{item.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Quick Tips */}
                        <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200 rounded-3xl p-6 shadow-2xs space-y-2">
                            <div className="flex items-center gap-2 text-amber-900 font-black text-xs uppercase tracking-wider">
                                <Sparkles size={14} className="text-amber-700" />
                                <span>Best Practices for Analysis</span>
                            </div>
                            <p className="text-xs text-amber-950/80 font-semibold leading-relaxed">
                                Include student questions and interactions if possible. The AI automatically audits interactive checkpoints and cognitive doubt resolution.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
