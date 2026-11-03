import { useState, useEffect } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Tooltip,
} from 'recharts';
import {
  ArrowLeft, RefreshCw, ChevronDown, ChevronUp,
  CheckCircle, XCircle, AlertTriangle, Zap, BookOpen,
  MessageSquare, TrendingUp, Clock, Activity, List,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../utils/api';
import GenerateQuizModal from '../../components/ecosync/GenerateQuizModal';
import { Sparkles, Target } from 'lucide-react';

// ─── helpers ────────────────────────────────────────────────────────────────

function scoreColor(score, max = 10) {
  const pct = score / max;
  if (pct >= 0.7) return { bar: 'bg-emerald-500', text: 'text-emerald-600', badge: 'bg-emerald-100 text-emerald-700' };
  if (pct >= 0.5) return { bar: 'bg-amber-400',   text: 'text-amber-600',   badge: 'bg-amber-100 text-amber-700' };
  return               { bar: 'bg-red-500',        text: 'text-red-600',     badge: 'bg-red-100 text-red-700' };
}

function priorityBadge(priority) {
  if (priority === 'high')   return 'bg-red-100 text-red-700 border border-red-200';
  if (priority === 'medium') return 'bg-amber-100 text-amber-700 border border-amber-200';
  return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
}

function gradeColor(grade) {
  if (['A+', 'A'].includes(grade))  return 'text-emerald-600';
  if (['B+', 'B'].includes(grade))  return 'text-blue-600';
  if (['C+', 'C'].includes(grade))  return 'text-amber-600';
  return 'text-red-600';
}

// ─── Circular score gauge ────────────────────────────────────────────────────

function CircleGauge({ score }) {
  const radius = 54;
  const circ   = 2 * Math.PI * radius;
  const offset = circ - (score / 100) * circ;
  const col    = score >= 70 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444';

  return (
    <div className="relative inline-flex items-center justify-center w-36 h-36">
      <svg className="rotate-[-90deg]" width="144" height="144" viewBox="0 0 144 144">
        <circle cx="72" cy="72" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
        <circle
          cx="72" cy="72" r={radius}
          fill="none"
          stroke={col}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.2s ease' }}
        />
      </svg>
      <span className="absolute flex flex-col items-center">
        <span className="text-3xl font-black text-slate-800">{score}</span>
        <span className="text-xs text-slate-500 font-semibold">/100</span>
      </span>
    </div>
  );
}

// ─── Dimension card ──────────────────────────────────────────────────────────

function DimensionCard({ dim, index }) {
  const [open, setOpen] = useState(false);
  const col = scoreColor(dim.score);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="bg-white rounded-2xl shadow-md p-5 flex flex-col gap-3 border border-slate-100"
    >
      <div className="flex items-center justify-between">
        <h4 className="font-black text-slate-800 text-sm leading-tight">{dim.name}</h4>
        <span className={`text-lg font-black ${col.text}`}>{dim.score}<span className="text-xs font-normal text-slate-400">/10</span></span>
      </div>

      {/* score bar */}
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${(dim.score / 10) * 100}%` }}
          transition={{ delay: index * 0.05 + 0.3, duration: 0.7, ease: 'easeOut' }}
          className={`h-full rounded-full ${col.bar}`}
        />
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">{dim.rationale}</p>

      {dim.keyQuote && (
        <blockquote className="border-l-4 border-orange-400 pl-3 italic text-xs text-slate-500 bg-orange-50 py-1 pr-2 rounded-r-lg">
          "{dim.keyQuote}"
        </blockquote>
      )}

      {dim.suggestions?.length > 0 && (
        <div>
          <button
            onClick={() => setOpen(o => !o)}
            className="flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors"
          >
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {open ? 'Hide' : 'Show'} {dim.suggestions.length} suggestion{dim.suggestions.length !== 1 ? 's' : ''}
          </button>
          <AnimatePresence>
            {open && (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-2 space-y-1 overflow-hidden"
              >
                {dim.suggestions.map((s, i) => (
                  <li key={i} className="flex gap-2 text-xs text-slate-700">
                    <span className="text-orange-500 mt-0.5 shrink-0">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

// ─── Section wrapper ─────────────────────────────────────────────────────────

function Section({ icon: Icon, title, children, accent = false }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5 }}
      className="bg-white rounded-3xl shadow-md border border-slate-100 overflow-hidden"
    >
      <div className={`flex items-center gap-3 px-6 py-4 border-b border-slate-100 ${accent ? 'bg-orange-50' : 'bg-slate-50'}`}>
        {Icon && <Icon size={20} className="text-orange-500 shrink-0" />}
        <h3 className="font-black text-slate-800 text-base">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </motion.section>
  );
}

// ─── Custom radar tooltip ────────────────────────────────────────────────────

function RadarTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-lg text-xs">
      <p className="font-black text-slate-800">{d.payload.name}</p>
      <p className="text-orange-600 font-semibold">Score: {d.value}/10</p>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function TeacherDepthReport() {
  const { id }        = useParams();
  const location      = useLocation();
  const navigate      = useNavigate();

  const [report,   setReport]   = useState(location.state?.report || null);
  const [loading,  setLoading]  = useState(!report);
  const [error,    setError]    = useState(null);

  useEffect(() => {
    if (report) return;
    setLoading(true);
    api.get(`/teacher-depth/session/${id}`)
      .then(res => setReport(res.data))
      .catch(err => setError(err?.response?.data?.message || 'Failed to load report.'))
      .finally(() => setLoading(false));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleReanalyze = () => {
    navigate(`/teacher-depth/session/${id}/analyze`, { state: { reanalyze: true } });
  };

  // ── loading / error states ───────────────────────────────────────────────

  if (loading) {
    return (
      <DashboardLayout role="teacher">
        <div className="min-h-screen flex flex-col items-center justify-center gap-4">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-semibold">Loading report…</p>
        </div>
        <GenerateQuizModal
        isOpen={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        topic={report.topic}
        className={report.className}
        sessionId={report.sessionId}
        defaultMode={quizModalMode}
        availableCovered={report.coverageGaps?.covered || []}
        availableMissed={report.coverageGaps?.missed || []}
      />
    </DashboardLayout>
    );
  }

  if (error || !report) {
    return (
      <DashboardLayout role="teacher">
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-8 text-center">
          <AlertTriangle size={48} className="text-red-400" />
          <h2 className="text-2xl font-black text-slate-800">Report not found</h2>
          <p className="text-slate-500 max-w-sm">{error || 'No report data available.'}</p>
          <button
            onClick={() => navigate('/teacher-depth/history')}
            className="mt-2 px-5 py-2.5 rounded-xl bg-orange-500 text-white font-bold hover:bg-orange-600 transition-colors"
          >
            Back to History
          </button>
        </div>
      </DashboardLayout>
    );
  }

  // ── derived data ─────────────────────────────────────────────────────────

  const radarData = report.dimensions.map(d => ({ name: d.name.split(' ').slice(0, 2).join(' '), score: d.score, fullName: d.name }));
  const gc        = gradeColor(report.grade);

  return (
    <DashboardLayout role="teacher">
      <div className="min-h-screen bg-slate-50 pb-20">

        {/* ── Sticky top nav ── */}
        <div className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 shadow-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <button
              onClick={() => navigate('/teacher-depth/history')}
              className="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-600 transition-colors group"
            >
              <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
              Back to History
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:block text-slate-400 text-xs font-medium truncate max-w-xs">{report.topic}</span>
            </div>

            <button
              onClick={handleReanalyze}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-colors shadow-sm"
            >
              <RefreshCw size={14} />
              Re-analyze
            </button>
          </div>
        </div>

        {/* ── Hero header ── */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="flex flex-col lg:flex-row items-start lg:items-center gap-8">

              {/* Left: meta */}
              <div className="flex-1 min-w-0">
                <motion.div
                  initial={{ opacity: 0, y: -16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  className="flex flex-wrap items-center gap-2 mb-3"
                >
                  <span className="bg-orange-500/20 text-orange-300 text-xs font-bold px-3 py-1 rounded-full border border-orange-500/30">
                    TeacherDepth Report
                  </span>
                  <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                    report.grade?.startsWith('A')
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : report.grade?.startsWith('B')
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}>
                    {report.label}
                  </span>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: -16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.05 }}
                  className="text-3xl sm:text-4xl font-black leading-tight mb-3 text-white"
                >
                  {report.topic}
                </motion.h1>

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15 }}
                  className="flex flex-wrap gap-4 text-sm text-slate-400 mb-5"
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen size={14} className="text-orange-400" />
                    {report.className}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock size={14} className="text-orange-400" />
                    {new Date(report.date).toLocaleDateString('en-US', { dateStyle: 'long' })}
                  </span>
                </motion.div>

                {report.encouragement && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.25 }}
                    className="text-slate-300 text-sm leading-relaxed italic max-w-xl border-l-2 border-orange-500 pl-4"
                  >
                    {report.encouragement}
                  </motion.p>
                )}
              </div>

              {/* Right: score gauge */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 120 }}
                className="flex flex-col items-center gap-3 shrink-0"
              >
                <CircleGauge score={report.overallScore} />
                <div className="text-center">
                  <span className={`text-5xl font-black ${gc}`}>{report.grade}</span>
                  <p className="text-slate-400 text-xs font-semibold mt-1">Overall Grade</p>
                </div>
              </motion.div>
            </div>
          </div>
        </div>

        {/* ── Content ── */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-8">

          {/* ── Auto-Assessment & Quiz Generator ── */}
          <div className="bg-gradient-to-r from-orange-50/80 via-white to-amber-50/60 border-2 border-orange-200/90 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                  <Sparkles size={16} />
                </span>
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-800 bg-orange-100 px-2.5 py-0.5 rounded-full border border-orange-200">
                  Classroom Assessment Generator
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-[#0f172a] italic tracking-tight">
                Turn This Lecture Into an Assessment
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 font-semibold leading-relaxed">
                Automatically generate a live assessment from the concepts explained in this class ({report.coverageGaps?.covered?.length || 0} covered) or create a reinforcement quiz on missed topics ({report.coverageGaps?.missed?.length || 0} gaps).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={() => openQuizModal('covered')}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl transition-all cursor-pointer border-none"
                style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
              >
                <Zap size={16} className="text-white fill-white" />
                <span>Quiz on Taught Topics</span>
              </button>
              {report.coverageGaps?.missed?.length > 0 && (
                <button
                  type="button"
                  onClick={() => openQuizModal('missed')}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white hover:bg-orange-50 text-orange-800 border-2 border-orange-300 font-black text-xs uppercase tracking-wider shadow-2xs transition-all cursor-pointer"
                >
                  <Target size={16} className="text-[#ea580c]" />
                  <span>Catch-Up Quiz ({report.coverageGaps.missed.length} Gaps)</span>
                </button>
              )}
            </div>
          </div>

          {/* Radar chart */}
          <Section icon={Activity} title="Dimension Radar" accent>
            <div className="w-full h-80 sm:h-96">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis
                    dataKey="name"
                    tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 10]} tick={{ fontSize: 9, fill: '#94a3b8' }} tickCount={6} />
                  <Radar
                    name="Score"
                    dataKey="score"
                    stroke="#ea580c"
                    fill="#ea580c"
                    fillOpacity={0.25}
                    strokeWidth={2}
                    dot={{ fill: '#ea580c', r: 3 }}
                  />
                  <Tooltip content={<RadarTooltip />} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </Section>

          {/* Dimension cards grid */}
          <div>
            <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2">
              <Zap size={18} className="text-orange-500" />
              Dimension Breakdown
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.dimensions.map((dim, i) => (
                <DimensionCard key={dim.name} dim={dim} index={i} />
              ))}
            </div>
          </div>

          {/* Stuck moments */}
          {report.stuckMoments?.length > 0 && (
            <Section icon={AlertTriangle} title="Stuck Moments">
              <div className="flex flex-col gap-4">
                {report.stuckMoments.map((m, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.06 }}
                    className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="bg-amber-400 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">{m.timestamp}</span>
                    </div>
                    <blockquote className="text-sm text-slate-700 italic border-l-4 border-amber-400 pl-3">
                      "{m.segment}"
                    </blockquote>
                    <p className="text-xs text-slate-600 font-semibold flex gap-2">
                      <AlertTriangle size={13} className="text-amber-500 mt-0.5 shrink-0" />
                      {m.issue}
                    </p>
                  </motion.div>
                ))}
              </div>
            </Section>
          )}

          {/* Under-explained concepts */}
          {report.underExplainedSegments?.length > 0 && (
            <Section icon={MessageSquare} title="Under-Explained Concepts">
              <div className="flex flex-col gap-3">
                {report.underExplainedSegments.map((seg, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <span className={`shrink-0 mt-0.5 text-xs font-bold px-2.5 py-0.5 rounded-full ${priorityBadge(seg.priority)}`}>
                      {seg.priority}
                    </span>
                    <div>
                      <p className="font-black text-slate-800 text-sm">{seg.concept}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{seg.reason}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </Section>
          )}

          {/* Coverage report */}
          {report.coverageGaps && (
            <Section icon={BookOpen} title="Coverage Report">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Covered */}
                <div>
                  <h4 className="font-black text-emerald-700 text-sm mb-3 flex items-center gap-2">
                    <CheckCircle size={15} /> Covered Topics
                  </h4>
                  <ul className="space-y-1.5">
                    {report.coverageGaps.covered?.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <CheckCircle size={14} className="text-emerald-500 mt-0.5 shrink-0" />
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
                {/* Missed */}
                <div>
                  <h4 className="font-black text-red-700 text-sm mb-3 flex items-center gap-2">
                    <XCircle size={15} /> Missed Topics
                  </h4>
                  <ul className="space-y-1.5">
                    {report.coverageGaps.missed?.map((m, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <XCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
                        {m}
                      </li>
                    ))}
                    {(!report.coverageGaps.missed || report.coverageGaps.missed.length === 0) && (
                      <li className="text-sm text-slate-400 italic">No missed topics — great coverage!</li>
                    )}
                  </ul>
                </div>
              </div>

              {report.coverageGaps.unexpected?.length > 0 && (
                <div className="mt-6">
                  <h4 className="font-black text-slate-700 text-sm mb-3 flex items-center gap-2">
                    <AlertTriangle size={15} className="text-amber-500" /> Unexpected Tangents
                  </h4>
                  <ul className="space-y-1.5">
                    {report.coverageGaps.unexpected.map((u, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <span className="text-amber-500 mt-0.5 shrink-0">~</span>
                        {u}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
          )}

          {/* Pacing audit */}
          {report.pacingAudit && (
            <Section icon={Activity} title="Pacing Audit">
              {/* WPM */}
              <div className="flex items-center gap-4 mb-6 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="flex flex-col items-center justify-center w-20 h-20 rounded-2xl bg-white shadow border border-slate-100 shrink-0">
                  <span className={`text-2xl font-black ${
                    report.pacingAudit.avgWpm > 160 ? 'text-red-600'
                    : report.pacingAudit.avgWpm > 120 ? 'text-emerald-600'
                    : 'text-amber-600'
                  }`}>{report.pacingAudit.avgWpm}</span>
                  <span className="text-xs text-slate-400 font-semibold">WPM</span>
                </div>
                <div>
                  <p className="font-black text-slate-800 text-sm">Average Speaking Pace</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {report.pacingAudit.avgWpm > 160
                      ? 'Too fast — consider slowing down.'
                      : report.pacingAudit.avgWpm < 100
                      ? 'A bit slow — try to pick up the pace.'
                      : 'Good pace — within ideal range (100–160 WPM).'}
                  </p>
                  {report.pacingAudit.suggestion && (
                    <p className="text-xs text-slate-600 mt-2 italic">"{report.pacingAudit.suggestion}"</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Filler words */}
                {report.pacingAudit.fillerWords?.length > 0 && (
                  <div>
                    <h4 className="font-black text-slate-700 text-sm mb-3">Filler Words</h4>
                    <table className="w-full text-sm rounded-xl overflow-hidden border border-slate-100">
                      <thead className="bg-slate-100 text-slate-600 text-xs">
                        <tr>
                          <th className="text-left px-3 py-2 font-bold">Word</th>
                          <th className="text-right px-3 py-2 font-bold">Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.pacingAudit.fillerWords.map((fw, i) => (
                          <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                            <td className="px-3 py-2 text-slate-700 font-medium">{fw.word}</td>
                            <td className="px-3 py-2 text-right">
                              <span className={`inline-block font-bold px-2 py-0.5 rounded-full text-xs ${
                                fw.count > 10 ? 'bg-red-100 text-red-700' : fw.count > 5 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                              }`}>{fw.count}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Repetitions */}
                {report.pacingAudit.repetitions?.length > 0 && (
                  <div>
                    <h4 className="font-black text-slate-700 text-sm mb-3">Repeated Phrases</h4>
                    <table className="w-full text-sm rounded-xl overflow-hidden border border-slate-100">
                      <thead className="bg-slate-100 text-slate-600 text-xs">
                        <tr>
                          <th className="text-left px-3 py-2 font-bold">Phrase</th>
                          <th className="text-right px-3 py-2 font-bold">Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.pacingAudit.repetitions.map((rp, i) => (
                          <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                            <td className="px-3 py-2 text-slate-700 font-medium italic">"{rp.phrase}"</td>
                            <td className="px-3 py-2 text-right">
                              <span className={`inline-block font-bold px-2 py-0.5 rounded-full text-xs ${
                                rp.count > 5 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                              }`}>{rp.count}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Section>
          )}

          {/* Prerequisite handling */}
          {report.prerequisiteHandling && (
            <Section icon={List} title="Prerequisite Handling">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-5">
                <div>
                  <h4 className="font-black text-emerald-700 text-sm mb-3 flex items-center gap-2">
                    <CheckCircle size={14} /> Mentioned Prerequisites
                  </h4>
                  <ul className="space-y-1.5">
                    {report.prerequisiteHandling.mentioned?.map((p, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <CheckCircle size={13} className="text-emerald-500 mt-0.5 shrink-0" />
                        {p}
                      </li>
                    ))}
                    {!report.prerequisiteHandling.mentioned?.length && (
                      <li className="text-sm text-slate-400 italic">None mentioned</li>
                    )}
                  </ul>
                </div>
                <div>
                  <h4 className="font-black text-red-700 text-sm mb-3 flex items-center gap-2">
                    <XCircle size={14} /> Skipped Prerequisites
                  </h4>
                  <ul className="space-y-1.5">
                    {report.prerequisiteHandling.skipped?.map((p, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <XCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                        {p}
                      </li>
                    ))}
                    {!report.prerequisiteHandling.skipped?.length && (
                      <li className="text-sm text-slate-400 italic">No prerequisites skipped</li>
                    )}
                  </ul>
                </div>
              </div>
              {report.prerequisiteHandling.assessment && (
                <div className="bg-slate-50 rounded-2xl border border-slate-100 p-4 text-sm text-slate-700 leading-relaxed">
                  <span className="font-black text-slate-800 block mb-1">Assessment</span>
                  {report.prerequisiteHandling.assessment}
                </div>
              )}
            </Section>
          )}

          {/* Improvement plan */}
          {report.improvementPlan && (
            <Section icon={TrendingUp} title="Improvement Plan" accent>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                {/* Immediate */}
                <div>
                  <h4 className="font-black text-orange-600 text-sm mb-3 flex items-center gap-2">
                    <Zap size={14} /> Immediate Actions
                  </h4>
                  <ol className="space-y-2">
                    {report.improvementPlan.immediateActions?.map((a, i) => (
                      <li key={i} className="flex gap-2 text-sm text-slate-700">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-orange-500 text-white text-xs flex items-center justify-center font-bold">{i + 1}</span>
                        <span>{a}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Short-term */}
                <div>
                  <h4 className="font-black text-blue-600 text-sm mb-3 flex items-center gap-2">
                    <TrendingUp size={14} /> Short-Term Goals
                  </h4>
                  <ol className="space-y-2">
                    {report.improvementPlan.shortTermGoals?.map((g, i) => (
                      <li key={i} className="flex gap-2 text-sm text-slate-700">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-blue-500 text-white text-xs flex items-center justify-center font-bold">{i + 1}</span>
                        <span>{g}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Next lecture outline */}
                <div>
                  <h4 className="font-black text-emerald-600 text-sm mb-3 flex items-center gap-2">
                    <BookOpen size={14} /> Next Lecture Outline
                  </h4>
                  <ol className="space-y-2">
                    {report.improvementPlan.nextLectureOutline?.map((step, i) => (
                      <li key={i} className="flex gap-2 text-sm text-slate-700">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-emerald-500 text-white text-xs flex items-center justify-center font-bold">{i + 1}</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </Section>
          )}

        </div>
      </div>
    </DashboardLayout>
  );
}
