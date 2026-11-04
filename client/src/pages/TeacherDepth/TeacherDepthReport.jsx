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
  Sparkles, Target, Award
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../utils/api';
import GenerateQuizModal from '../../components/ecosync/GenerateQuizModal';
import { UnverifiedEvidenceBadge, DisagreementBadge, FormativeDisclaimer, DisputeButton } from '../../components/ecosync/StatusBanners';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function scoreColor(score, max = 10) {
  const pct = (score / max) * 100;
  if (pct >= 80) return { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', bar: 'bg-emerald-500' };
  if (pct >= 60) return { text: 'text-[#ea580c]', bg: 'bg-orange-50', border: 'border-orange-200', bar: 'bg-[#ea580c]' };
  return { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', bar: 'bg-red-500' };
}

function priorityBadge(priority) {
  if (priority === 'high')   return 'bg-red-100 text-red-800 border border-red-200';
  if (priority === 'medium') return 'bg-amber-100 text-amber-800 border border-amber-200';
  return 'bg-slate-100 text-slate-700 border border-slate-200';
}

function gradeColor(grade) {
  if (['A+', 'A'].includes(grade)) return 'text-emerald-700';
  if (['B+', 'B'].includes(grade)) return 'text-[#ea580c]';
  if (['C+', 'C'].includes(grade)) return 'text-amber-700';
  return 'text-red-700';
}

// ─── Circular Score Gauge ────────────────────────────────────────────────────

function CircleGauge({ score }) {
  const radius = 54;
  const circ   = 2 * Math.PI * radius;
  const offset = circ - (score / 100) * circ;
  const col    = score >= 80 ? '#10b981' : score >= 60 ? '#ea580c' : '#ef4444';

  return (
    <div className="relative inline-flex items-center justify-center w-36 h-36">
      <svg className="rotate-[-90deg]" width="144" height="144" viewBox="0 0 144 144">
        <circle cx="72" cy="72" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="12" />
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
        <span className="text-3xl font-black text-[#0f172a]">{score}</span>
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">out of 100</span>
      </span>
    </div>
  );
}

// ─── Dimension Card ──────────────────────────────────────────────────────────

function DimensionCard({ dim, index }) {
  const [open, setOpen] = useState(false);
  const col = scoreColor(dim.score);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="bg-white rounded-3xl shadow-sm hover:shadow-md p-6 flex flex-col justify-between gap-4 border-2 border-slate-200 hover:border-orange-300 transition-all"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h4 className="font-black text-[#0f172a] text-sm leading-snug">{dim.name}</h4>
          <span className={`text-base font-black px-2.5 py-0.5 rounded-xl border ${col.bg} ${col.border} ${col.text}`}>
            {dim.score}<span className="text-xs font-bold text-slate-400">/10</span>
          </span>
        </div>

        {/* Score bar */}
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${(dim.score / 10) * 100}%` }}
            transition={{ delay: index * 0.04 + 0.2, duration: 0.6, ease: 'easeOut' }}
            className={`h-full rounded-full ${col.bar}`}
          />
        </div>

        <p className="text-xs text-slate-600 font-semibold leading-relaxed">{dim.rationale}</p>
      </div>

      {dim.keyQuote && (
        <blockquote className="border-l-4 border-orange-400 pl-3 italic text-xs text-slate-700 bg-orange-50/70 py-2 pr-3 rounded-r-xl font-medium">
          "{dim.keyQuote}"
        </blockquote>
      )}

      {dim.suggestions?.length > 0 && (
        <div className="pt-2 border-t border-slate-100">
          <button
            onClick={() => setOpen(o => !o)}
            className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#ea580c] hover:text-[#c2410c] transition-colors cursor-pointer"
          >
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>{open ? 'Hide' : 'Show'} {dim.suggestions.length} Recommendation{dim.suggestions.length !== 1 ? 's' : ''}</span>
          </button>
          <AnimatePresence>
            {open && (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-2.5 space-y-1.5 overflow-hidden"
              >
                {dim.suggestions.map((s, i) => (
                  <li key={i} className="flex gap-2 text-xs text-slate-700 font-medium">
                    <span className="text-[#ea580c] font-black shrink-0">•</span>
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

// ─── Section Wrapper ─────────────────────────────────────────────────────────

function Section({ icon: Icon, title, children, accent = false }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.35 }}
      className="bg-white rounded-3xl shadow-sm border-2 border-slate-200 overflow-hidden"
    >
      <div className={`flex items-center justify-between px-6 py-4.5 border-b-2 border-slate-100 ${accent ? 'bg-orange-50/60' : 'bg-slate-50/70'}`}>
        <div className="flex items-center gap-2.5">
          {Icon && <Icon size={18} className="text-[#ea580c] shrink-0" />}
          <h3 className="text-xs font-black uppercase tracking-widest text-[#334155]">{title}</h3>
        </div>
      </div>
      <div className="p-6 sm:p-7">{children}</div>
    </motion.section>
  );
}

// ─── Custom Radar Tooltip ────────────────────────────────────────────────────

function RadarTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div className="bg-white border-2 border-slate-200 rounded-2xl px-4 py-2.5 shadow-md text-xs">
      <p className="font-black text-[#0f172a]">{d.payload.fullName || d.payload.name}</p>
      <p className="text-[#ea580c] font-bold mt-0.5">Score: {d.value}/10</p>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function TeacherDepthReport() {
  const { id }   = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [report, setReport] = useState(location.state?.report || null);
  const [loading, setLoading] = useState(!report);
  const [error, setError] = useState(null);

  // Quiz generator modal state
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizModalMode, setQuizModalMode] = useState('covered');

  const openQuizModal = (mode = 'covered') => {
    setQuizModalMode(mode);
    setQuizModalOpen(true);
  };

  useEffect(() => {
    if (report) return;
    setLoading(true);
    api.get(`/teacher-depth/session/${id}`)
      .then(res => setReport(res.data))
      .catch(err => setError(err?.response?.data?.message || 'Failed to load report.'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleReanalyze = () => {
    navigate(`/teacher-depth/session/${id}/analyze`, { state: { reanalyze: true } });
  };

  if (loading) {
    return (
      <DashboardLayout role="teacher">
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
          <div className="w-12 h-12 border-4 border-[#ea580c] border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 font-black text-xs uppercase tracking-wider">Loading Pedagogical Report...</p>
        </div>
      </DashboardLayout>
    );
  }

  if (error || !report) {
    return (
      <DashboardLayout role="teacher">
        <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 p-8 text-center bg-white border-2 border-slate-200 rounded-3xl max-w-lg mx-auto my-12 shadow-sm">
          <AlertTriangle size={48} className="text-amber-500" />
          <h2 className="text-xl font-black text-[#0f172a]">Report Not Available</h2>
          <p className="text-slate-500 text-xs font-semibold max-w-sm">{error || 'No report data could be found for this session.'}</p>
          <button
            onClick={() => navigate('/teacher-depth/history')}
            className="px-6 py-3 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer border-none"
            style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
          >
            Back to History
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const radarData = (report.dimensions || []).map(d => ({
    name: d.name.split(' ').slice(0, 2).join(' '),
    score: d.score,
    fullName: d.name
  }));
  const gc = gradeColor(report.grade);

  return (
    <DashboardLayout role="teacher">
      <div className="w-full relative space-y-6 pb-16">

        {/* ── Top Navigation Bar ── */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-1">
          <button
            onClick={() => navigate('/teacher-depth/history')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 hover:text-[#ea580c] border-2 border-slate-200 font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-2xs group"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            <span>Back to History & Ledger</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={handleReanalyze}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white hover:bg-orange-50 text-[#ea580c] border-2 border-orange-200 font-black text-xs uppercase tracking-wider shadow-2xs hover:shadow-sm transition-all cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Re-Analyze</span>
            </button>
          </div>
        </div>

        {/* ── Hero Score Header (Kahoot Saffron Light Theme) ── */}
        <div className="bg-gradient-to-br from-orange-50/70 via-white to-amber-50/40 border-2 border-orange-200/90 rounded-[2.5rem] p-8 sm:p-10 shadow-md text-[#0f172a] relative overflow-hidden">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 relative z-10">

            {/* Left: Metadata & Topic */}
            <div className="flex-1 min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 bg-orange-100 text-[#ea580c] border border-orange-200 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-2xs">
                  <Sparkles size={12} className="text-[#ea580c]" />
                  Teacher Depth Forensics
                </span>
                <span className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border shadow-2xs ${
                  report.grade?.startsWith('A')
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : report.grade?.startsWith('B')
                    ? 'bg-orange-100 text-orange-800 border-orange-200'
                    : 'bg-amber-100 text-amber-800 border-amber-200'
                }`}>
                  {report.label || `Grade ${report.grade}`}
                </span>
                <span className="font-mono text-xs font-bold text-slate-500 bg-white border border-slate-200 px-2.5 py-0.5 rounded-lg">
                  {report.className || 'General Class'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-[#0f172a] italic tracking-tight">
                {report.topic}
              </h1>

              <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-600">
                <span className="flex items-center gap-1.5 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                  <BookOpen size={14} className="text-[#ea580c]" />
                  Class: {report.className}
                </span>
                <span className="flex items-center gap-1.5 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                  <Clock size={14} className="text-[#ea580c]" />
                  Analyzed: {new Date(report.date || Date.now()).toLocaleDateString('en-US', { dateStyle: 'long' })}
                </span>
              </div>

              {report.encouragement && (
                <div className="bg-white/95 border-l-4 border-[#ea580c] p-4 rounded-r-2xl shadow-2xs max-w-2xl">
                  <p className="text-slate-700 text-xs font-semibold leading-relaxed italic">
                    "{report.encouragement}"
                  </p>
                </div>
              )}
            </div>

            {/* Right: Score Gauge Card */}
            <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col items-center justify-center shrink-0 w-full sm:w-auto">
              <CircleGauge score={report.overallScore ?? 0} />
              <div className="text-center mt-3">
                <span className={`text-4xl font-black ${gc}`}>{report.grade || '—'}</span>
                <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-1">Teaching Rating</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Status Badges (evidence, disagreement, formative, dispute) ── */}
        <div className="flex flex-wrap gap-2 mb-3">
          <UnverifiedEvidenceBadge verified={report?.evidence_verified} />
          <DisagreementBadge disagreement={report?.disagreement} range={report?.score_range} />
        </div>
        <FormativeDisclaimer assessmentType={report?.assessment_type} />
        <div className="mt-2">
          <DisputeButton sessionId={report?.session_id || report?.id} />
        </div>

        {/* ── Auto-Assessment & Quiz Generator Banner ── */}
        <div className="bg-gradient-to-r from-orange-50/80 via-white to-amber-50/60 border-2 border-orange-200/90 rounded-[2.5rem] p-8 sm:p-10 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-orange-100 text-[#ea580c]">
                <Sparkles size={16} />
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider text-orange-900 bg-orange-100 px-2.5 py-0.5 rounded-full border border-orange-200">
                Assessment Generator
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-[#0f172a] italic tracking-tight">
              Turn This Lecture Into an Assessment
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-semibold leading-relaxed">
              Automatically generate a live Kahoot-style quiz from the concepts explained in this class ({report.coverageGaps?.covered?.length || 0} covered) or create a reinforcement quiz on missed topics ({report.coverageGaps?.missed?.length || 0} gaps).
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

        {/* ── Dimension Radar Section ── */}
        <Section icon={Activity} title="Dimension Radar" accent>
          <div className="w-full h-80 sm:h-96">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis
                  dataKey="name"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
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

        {/* ── Dimension Breakdown Grid ── */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 px-1">
            <Zap size={18} className="text-[#ea580c]" />
            <h3 className="text-xs font-black uppercase tracking-widest text-[#334155]">
              10-Dimension Breakdown
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(report.dimensions || []).map((dim, i) => (
              <DimensionCard key={dim.name} dim={dim} index={i} />
            ))}
          </div>
        </div>

        {/* ── Stuck Moments ── */}
        {report.stuckMoments?.length > 0 && (
          <Section icon={AlertTriangle} title="Stuck Moments Detected">
            <div className="flex flex-col gap-4">
              {report.stuckMoments.map((m, i) => (
                <div
                  key={i}
                  className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-500 text-white text-[11px] font-black uppercase px-2.5 py-0.5 rounded-lg">{m.timestamp}</span>
                  </div>
                  <blockquote className="text-xs text-slate-700 italic border-l-4 border-amber-400 pl-3 font-semibold">
                    "{m.segment}"
                  </blockquote>
                  <p className="text-xs text-slate-800 font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="text-amber-600 mt-0.5 shrink-0" />
                    <span>Issue: {m.issue}</span>
                  </p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* ── Under-Explained Concepts ── */}
        {report.underExplainedSegments?.length > 0 && (
          <Section icon={MessageSquare} title="Under-Explained Concepts">
            <div className="flex flex-col gap-3">
              {report.underExplainedSegments.map((seg, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 p-4 rounded-2xl bg-white border-2 border-slate-200 shadow-2xs"
                >
                  <span className={`shrink-0 mt-0.5 text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${priorityBadge(seg.priority)}`}>
                    {seg.priority}
                  </span>
                  <div>
                    <p className="font-black text-[#0f172a] text-sm">{seg.concept}</p>
                    <p className="text-xs text-slate-600 font-semibold mt-1">{seg.reason}</p>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* ── Syllabus Coverage Report ── */}
        {report.coverageGaps && (
          <Section icon={BookOpen} title="Syllabus Coverage Audit">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Covered */}
              <div className="bg-emerald-50/50 border-2 border-emerald-200 rounded-2xl p-5 space-y-3">
                <h4 className="font-black text-emerald-800 text-xs uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle size={15} /> Concepts Covered in Class
                </h4>
                <ul className="space-y-2">
                  {report.coverageGaps.covered?.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs font-bold text-slate-800">
                      <CheckCircle size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Missed */}
              <div className="bg-red-50/50 border-2 border-red-200 rounded-2xl p-5 space-y-3">
                <h4 className="font-black text-red-800 text-xs uppercase tracking-wider flex items-center gap-2">
                  <XCircle size={15} /> Missed Concepts (Gaps)
                </h4>
                <ul className="space-y-2">
                  {report.coverageGaps.missed?.map((m, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs font-bold text-slate-800">
                      <XCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
                      <span>{m}</span>
                    </li>
                  ))}
                  {(!report.coverageGaps.missed || report.coverageGaps.missed.length === 0) && (
                    <li className="text-xs text-slate-500 font-bold italic">No missed topics — complete coverage!</li>
                  )}
                </ul>
              </div>
            </div>
          </Section>
        )}

        {/* ── Pacing Audit ── */}
        {report.pacingAudit && (
          <Section icon={Activity} title="Pacing & Speech Audit">
            <div className="flex items-center gap-4 mb-6 p-4 rounded-2xl bg-white border-2 border-slate-200 shadow-2xs">
              <div className="flex flex-col items-center justify-center w-20 h-20 rounded-2xl bg-orange-50 border-2 border-orange-200 shrink-0">
                <span className={`text-2xl font-black ${
                  report.pacingAudit.avgWpm > 160 ? 'text-red-600'
                  : report.pacingAudit.avgWpm > 120 ? 'text-emerald-700'
                  : 'text-[#ea580c]'
                }`}>{report.pacingAudit.avgWpm}</span>
                <span className="text-[10px] font-black uppercase text-slate-400">WPM</span>
              </div>
              <div>
                <p className="font-black text-[#0f172a] text-sm">Average Delivery Tempo</p>
                <p className="text-xs text-slate-600 font-semibold mt-1">
                  {report.pacingAudit.avgWpm > 160
                    ? 'Pacing is fast — consider adding pause checkpoints.'
                    : report.pacingAudit.avgWpm < 100
                    ? 'Pacing is slightly slow — pick up the rhythm.'
                    : 'Balanced rhythm — within standard pedagogical range (100–160 WPM).'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Filler words */}
              {report.pacingAudit.fillerWords?.length > 0 && (
                <div>
                  <h4 className="font-black text-slate-700 text-xs uppercase tracking-wider mb-3">Filler Words</h4>
                  <table className="w-full text-xs rounded-2xl overflow-hidden border-2 border-slate-200">
                    <thead className="bg-slate-100 text-[#0f172a] font-black uppercase">
                      <tr>
                        <th className="text-left px-3.5 py-2.5">Word</th>
                        <th className="text-right px-3.5 py-2.5">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.pacingAudit.fillerWords.map((fw, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                          <td className="px-3.5 py-2 text-slate-700 font-semibold">{fw.word}</td>
                          <td className="px-3.5 py-2 text-right">
                            <span className="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg">
                              {fw.count}
                            </span>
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
                  <h4 className="font-black text-slate-700 text-xs uppercase tracking-wider mb-3">Repeated Phrases</h4>
                  <table className="w-full text-xs rounded-2xl overflow-hidden border-2 border-slate-200">
                    <thead className="bg-slate-100 text-[#0f172a] font-black uppercase">
                      <tr>
                        <th className="text-left px-3.5 py-2.5">Phrase</th>
                        <th className="text-right px-3.5 py-2.5">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.pacingAudit.repetitions.map((rp, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                          <td className="px-3.5 py-2 text-slate-700 font-semibold italic">"{rp.phrase}"</td>
                          <td className="px-3.5 py-2 text-right">
                            <span className="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg">
                              {rp.count}
                            </span>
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

        {/* ── Improvement Action Plan ── */}
        {report.improvementPlan && (
          <Section icon={TrendingUp} title="Actionable Improvement Plan" accent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Immediate */}
              <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 space-y-3">
                <h4 className="font-black text-[#ea580c] text-xs uppercase tracking-wider flex items-center gap-2">
                  <Zap size={14} /> Immediate Actions
                </h4>
                <ol className="space-y-2">
                  {report.improvementPlan.immediateActions?.map((a, i) => (
                    <li key={i} className="flex gap-2 text-xs font-semibold text-slate-700">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-[#ea580c] text-white text-[10px] flex items-center justify-center font-black">{i + 1}</span>
                      <span>{a}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Short-Term */}
              <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 space-y-3">
                <h4 className="font-black text-amber-700 text-xs uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp size={14} /> Short-Term Goals
                </h4>
                <ol className="space-y-2">
                  {report.improvementPlan.shortTermGoals?.map((g, i) => (
                    <li key={i} className="flex gap-2 text-xs font-semibold text-slate-700">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] flex items-center justify-center font-black">{i + 1}</span>
                      <span>{g}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Next lecture outline */}
              <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 space-y-3">
                <h4 className="font-black text-emerald-800 text-xs uppercase tracking-wider flex items-center gap-2">
                  <BookOpen size={14} /> Next Lecture Outline
                </h4>
                <ol className="space-y-2">
                  {report.improvementPlan.nextLectureOutline?.map((step, i) => (
                    <li key={i} className="flex gap-2 text-xs font-semibold text-slate-700">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center font-black">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Section>
        )}

      </div>

      {/* ── Generate Quiz Modal ── */}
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
