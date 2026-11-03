import { useState, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Upload, Mic, MicOff, Send, Loader2, Brain, BarChart3,
    BookOpen, ChevronRight, FileText, Layers, GraduationCap, Info
} from 'lucide-react';
import api from '../../utils/api';
import AuthContext from '../../context/AuthContext';

const LEVEL_OPTIONS = [
    { value: 'beginner',     label: 'Beginner',     desc: '1st year / Foundation' },
    { value: 'intermediate', label: 'Intermediate',  desc: '2nd–3rd year / Core CS' },
    { value: 'advanced',     label: 'Advanced',      desc: 'Final year / PG / Research' },
];

const SCORING_PREVIEW = [
    { icon: '📚', label: 'Concept Coverage' },
    { icon: '🔬', label: 'Depth Adequacy' },
    { icon: '🔗', label: 'Prerequisite Anchoring' },
    { icon: '📐', label: 'Logical Flow' },
    { icon: '🌉', label: 'Analogy Quality' },
    { icon: '✏️', label: 'Example Richness' },
    { icon: '⚠️', label: 'Misconception Prevention' },
    { icon: '🎙️', label: 'Clarity & Pacing' },
    { icon: '🤝', label: 'Student Engagement' },
    { icon: '🏁', label: 'Summary Completeness' },
];

function TeacherDepthUpload() {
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
        <div className="min-h-screen bg-[#050b14] text-white">
            {/* Ambient */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-1/3 w-[500px] h-[250px] bg-blue-600/6 rounded-full blur-[100px]" />
                <div className="absolute bottom-0 left-0 w-[350px] h-[350px] bg-indigo-600/5 rounded-full blur-[90px]" />
            </div>

            <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10">

                {/* ── Header ── */}
                <motion.div initial={{ opacity: 0, y: -15 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-10">
                    <div className="flex items-center justify-center gap-3 mb-4">
                        <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                            <Brain size={26} className="text-blue-400" />
                        </div>
                        <div className="text-left">
                            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                Teacher <span className="text-blue-400">Depth</span> Analysis
                            </h1>
                            <p className="text-xs text-slate-500">AI-powered pedagogical coaching for educators</p>
                        </div>
                    </div>
                    <p className="text-slate-400 text-sm max-w-lg mx-auto">
                        Upload or record your lecture transcript. Get a 10-dimension AI evaluation with personalized improvement coaching.
                    </p>
                </motion.div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* ── Left Form ── */}
                    <div className="lg:col-span-2 space-y-5">

                        {/* Lecture Details */}
                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                            className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
                            <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                                <FileText size={15} className="text-blue-400" /> Lecture Details
                            </h2>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-slate-400 mb-1 block">Topic *</label>
                                    <input
                                        value={topic}
                                        onChange={e => setTopic(e.target.value)}
                                        placeholder="e.g. Linked Lists, Binary Search"
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-slate-400 mb-1 block">Class / Batch *</label>
                                    <input
                                        value={className}
                                        onChange={e => setClassName(e.target.value)}
                                        placeholder="e.g. CS301, 3rd Year B.Tech"
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-slate-400 mb-1 block">Class Level</label>
                                    <select
                                        value={level}
                                        onChange={e => setLevel(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 focus:outline-none focus:border-blue-500 transition-colors"
                                    >
                                        {LEVEL_OPTIONS.map(o => (
                                            <option key={o.value} value={o.value} className="bg-slate-800">
                                                {o.label} — {o.desc}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs text-slate-400 mb-1 block">Duration (minutes, optional)</label>
                                    <input
                                        type="number"
                                        value={durationMin}
                                        onChange={e => setDurationMin(e.target.value)}
                                        placeholder="e.g. 45"
                                        min={1}
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-xs text-slate-400 mb-1 block">Audio / Recording Title (optional)</label>
                                <input
                                    value={audioTitle}
                                    onChange={e => setAudioTitle(e.target.value)}
                                    placeholder="e.g. DS_Lecture_Week4_LinkedLists"
                                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                                />
                            </div>
                        </motion.div>

                        {/* Transcript Input */}
                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                            className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                                    <Mic size={15} className="text-blue-400" /> Lecture Transcript *
                                </h2>
                                <div className="flex gap-2">
                                    {['paste', 'voice'].map(mode => (
                                        <button key={mode}
                                            onClick={() => setInputMode(mode)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                                inputMode === mode
                                                    ? 'bg-blue-500 text-white'
                                                    : 'bg-slate-800 border border-slate-700 text-slate-400 hover:text-white'
                                            }`}>
                                            {mode === 'paste' ? '📋 Paste' : '🎤 Live Voice'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Drop Zone */}
                            <div
                                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={handleFileDrop}
                                onClick={() => fileInputRef.current?.click()}
                                className={`relative flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-dashed cursor-pointer transition-all text-xs ${
                                    dragOver
                                        ? 'border-blue-500 bg-blue-500/10 text-blue-300'
                                        : 'border-slate-700 text-slate-500 hover:border-slate-600 hover:text-slate-400'
                                }`}
                            >
                                <Upload size={14} />
                                Drop a .txt transcript file here, or click to browse
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".txt,text/plain"
                                    className="hidden"
                                    onChange={e => handleFileRead(e.target.files?.[0])}
                                />
                            </div>

                            {/* Textarea */}
                            <textarea
                                value={transcript}
                                onChange={e => setTranscript(e.target.value)}
                                placeholder={inputMode === 'voice'
                                    ? 'Click "Live Voice" to start recording. Transcript will appear here live…'
                                    : 'Paste your lecture transcript here. Can be auto-generated from Whisper, Otter.ai, Google transcription, or typed manually…'}
                                rows={10}
                                className="w-full resize-none px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors leading-relaxed"
                            />

                            <div className="flex items-center justify-between">
                                <span className="text-xs text-slate-600">
                                    {transcript.trim().split(/\s+/).filter(Boolean).length} words
                                </span>
                                {inputMode === 'voice' && (
                                    <button
                                        onClick={isListening ? stopVoice : startVoice}
                                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                                            isListening
                                                ? 'bg-red-500/20 border border-red-500/40 text-red-400 animate-pulse'
                                                : 'bg-blue-500 text-white hover:bg-blue-600'
                                        }`}
                                    >
                                        {isListening ? <><MicOff size={13} /> Stop Recording</> : <><Mic size={13} /> Start Recording</>}
                                    </button>
                                )}
                            </div>
                        </motion.div>

                        {/* Error */}
                        {error && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                className="px-4 py-3 rounded-xl bg-red-900/20 border border-red-800/40 text-xs text-red-300">
                                ⚠️ {error}
                            </motion.div>
                        )}

                        {/* Submit */}
                        <motion.button
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
                            onClick={handleAnalyze}
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-base transition-all shadow-xl shadow-blue-600/20 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
                        >
                            {loading ? (
                                <><Loader2 size={18} className="animate-spin" /> Analyzing your lecture…</>
                            ) : (
                                <><Brain size={18} /> Analyze Teaching Depth</>
                            )}
                        </motion.button>

                        {loading && (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                className="text-center space-y-2">
                                <div className="flex justify-center gap-1.5">
                                    {SCORING_PREVIEW.map((_, i) => (
                                        <motion.div key={i}
                                            animate={{ opacity: [0.3, 1, 0.3] }}
                                            transition={{ duration: 1.2, delay: i * 0.1, repeat: Infinity }}
                                            className="w-1.5 h-5 rounded-full bg-blue-500"
                                        />
                                    ))}
                                </div>
                                <p className="text-xs text-slate-500">
                                    Scoring 10 pedagogical dimensions with AI forensics…
                                </p>
                            </motion.div>
                        )}
                    </div>

                    {/* ── Right Panel: Scoring Dimensions Preview ── */}
                    <div className="space-y-4">
                        <motion.div initial={{ opacity: 0, x: 15 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }}
                            className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
                            <h3 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
                                <BarChart3 size={15} className="text-blue-400" /> 10 Scoring Dimensions
                            </h3>
                            <div className="space-y-2">
                                {SCORING_PREVIEW.map((dim, i) => (
                                    <div key={i} className="flex items-center gap-2.5">
                                        <span className="text-base">{dim.icon}</span>
                                        <span className="text-xs text-slate-400">{dim.label}</span>
                                        <div className="flex-1 h-1.5 bg-slate-800 rounded-full" />
                                        <span className="text-xs text-slate-600 font-mono">/10</span>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, x: 15 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}
                            className="bg-gradient-to-br from-blue-900/20 to-indigo-900/20 border border-blue-800/30 rounded-2xl p-5">
                            <div className="flex items-center gap-2 mb-3">
                                <Info size={14} className="text-blue-400" />
                                <h3 className="text-xs font-bold text-blue-300">What You'll Get</h3>
                            </div>
                            <ul className="space-y-2 text-xs text-slate-400">
                                {[
                                    'Scored radar across 10 pedagogical dimensions',
                                    'Exact moments where you were stuck or unclear',
                                    'Coverage gap detection (what you missed)',
                                    'Prerequisite anchoring analysis',
                                    'Pacing & filler word audit',
                                    'Personalized 3-step improvement plan',
                                    'Per-class curriculum progress ledger',
                                    'Session-over-session rolling trend'
                                ].map((item, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                        <ChevronRight size={11} className="text-blue-500 mt-0.5 shrink-0" />
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        </motion.div>

                        {/* Navigation to history */}
                        <motion.button
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}
                            onClick={() => navigate('/teacher-depth/history')}
                            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-700 bg-slate-800/50 text-slate-400 hover:text-white text-sm font-medium hover:border-slate-600 transition-all"
                        >
                            <Layers size={15} /> View Past Reports
                        </motion.button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default TeacherDepthUpload;

