import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Brain,
  BookOpen,
  LayoutList,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Calendar,
  Layers,
  ChevronRight,
  Zap,
  Target,
  Sparkles,
  ArrowRight,
  Activity
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../utils/api';
import GenerateQuizModal from '../../components/edusync/GenerateQuizModal';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (isNaN(d)) return raw;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function scoreColor(score) {
  if (score >= 80) return 'text-emerald-700';
  if (score >= 60) return 'text-[#ea580c]';
  return 'text-red-700';
}

function scoreBg(score) {
  if (score >= 80) return 'bg-emerald-50/80 border-emerald-200';
  if (score >= 60) return 'bg-orange-50/80 border-orange-200';
  return 'bg-red-50/80 border-red-200';
}

// ─── Skeletons ───────────────────────────────────────────────────────────────

function Skeleton({ className = '' }) {
  return (
    <div className={`animate-pulse bg-slate-200/80 rounded-2xl ${className}`} />
  );
}

function SessionSkeleton() {
  return (
    <div className="bg-white rounded-3xl shadow-sm p-6 space-y-4 border-2 border-slate-200">
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-10 w-full mt-2" />
    </div>
  );
}

// ─── Custom Tooltip for Recharts ─────────────────────────────────────────────

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border-2 border-slate-200 rounded-2xl shadow-md px-4 py-2.5 text-xs">
      <p className="font-bold text-[#0f172a] mb-0.5 truncate max-w-[180px]">{label}</p>
      <p className="font-black text-sm text-[#ea580c]">
        Score: {payload[0].value}
        <span className="text-[10px] font-bold text-slate-400 ml-1">/ 100</span>
      </p>
    </div>
  );
}

// ─── Inline Error Banner ─────────────────────────────────────────────────────

function ErrorBanner({ message }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 bg-red-50 border-2 border-red-200 text-red-700 rounded-2xl px-5 py-3 text-xs font-bold"
    >
      <XCircle size={18} className="shrink-0" />
      <span>{message}</span>
    </motion.div>
  );
}

// ─── Tab 1: Session History ──────────────────────────────────────────────────

function SessionHistory() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get('/teacher-depth/sessions')
      .then((res) => {
        if (!cancelled) {
          setSessions(res.data?.sessions ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.response?.data?.message || 'Failed to load sessions. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const chartData = sessions.map((s, i) => ({
    name: s.topic ? (s.topic.length > 18 ? s.topic.slice(0, 16) + '…' : s.topic) : `#${i + 1}`,
    score: s.overallScore ?? 0,
    fullTopic: s.topic,
  }));

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[220px] w-full rounded-3xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <SessionSkeleton key={k} />
          ))}
        </div>
      </div>
    );
  }

  if (error) return <ErrorBanner message={error} />;

  if (sessions.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border-2 border-slate-200 rounded-[2.5rem] p-12 text-center flex flex-col items-center justify-center gap-4 shadow-sm"
      >
        <div className="w-16 h-16 rounded-2xl bg-orange-100 text-[#ea580c] flex items-center justify-center">
          <Brain size={32} />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-black text-[#0f172a]">No Analysis Sessions Yet</h3>
          <p className="text-xs font-semibold text-slate-500 max-w-sm mx-auto">
            Run your first teaching analysis to unlock automated pedagogical depth scores and class metrics.
          </p>
        </div>
        <button
          onClick={() => navigate('/teacher-depth')}
          className="px-6 py-3.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center gap-2 cursor-pointer border-none"
          style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
        >
          <PlusCircle size={16} className="text-white" />
          <span>Start First Analysis</span>
        </button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Chart */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="bg-white rounded-3xl shadow-sm border-2 border-slate-200 p-6 sm:p-7"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-[#ea580c]" />
            <h3 className="text-xs font-black uppercase tracking-widest text-[#334155]">
              Pedagogical Quality Score Trend
            </h3>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2.5 py-0.5 rounded-full">
            {sessions.length} Lectures Analyzed
          </span>
        </div>

        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<CustomTooltip />} />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#ea580c"
              strokeWidth={3}
              dot={{ r: 5, fill: '#ea580c', strokeWidth: 2, stroke: '#fff' }}
              activeDot={{ r: 7, fill: '#c2410c' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Session Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sessions.map((session, i) => (
          <motion.div
            key={session.sessionId ?? i}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.04 }}
            className="bg-white rounded-3xl shadow-sm hover:shadow-md border-2 border-slate-200 hover:border-orange-300 p-6 flex flex-col justify-between gap-4 transition-all group"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-black text-[#0f172a] text-base leading-snug line-clamp-2 group-hover:text-orange-600 transition-colors">
                  {session.topic || 'Untitled Lecture'}
                </h4>
                <span className="shrink-0 text-[10px] font-black uppercase tracking-wider bg-orange-50 text-orange-800 border border-orange-200 rounded-full px-2.5 py-0.5">
                  {session.className || 'General'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-slate-500 font-bold text-xs">
                <Calendar size={13} className="text-[#ea580c]" />
                <span>{formatDate(session.date)}</span>
              </div>

              {/* Score + Grade Box */}
              <div className={`flex items-center gap-4 rounded-2xl border-2 px-4 py-3 ${scoreBg(session.overallScore)}`}>
                <span className={`font-black text-3xl leading-none ${scoreColor(session.overallScore)}`}>
                  {session.overallScore ?? '—'}
                </span>
                <div className="flex flex-col">
                  <span className={`text-xs font-black uppercase tracking-wider ${scoreColor(session.overallScore)}`}>
                    Grade {session.grade || '—'}
                  </span>
                  {session.label && (
                    <span className="text-[11px] text-slate-600 font-bold">{session.label}</span>
                  )}
                </div>
              </div>
            </div>

            {/* View Report CTA */}
            <button
              type="button"
              onClick={() => navigate(`/teacher-depth/report/${session.sessionId}`)}
              className="w-full py-3 rounded-2xl font-black text-xs uppercase tracking-wider bg-[#ea580c] hover:bg-[#c2410c] text-white shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all border-none"
              style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
            >
              <span>View Full Report</span>
              <ChevronRight size={14} className="text-white" />
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Tab 2: Class Ledger ─────────────────────────────────────────────────────

function ClassLedger({ onGenerateQuiz }) {
  const [ledger, setLedger] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get('/teacher-depth/ledger')
      .then((res) => {
        if (!cancelled) {
          setLedger(res.data?.ledger ?? {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.response?.data?.message || 'Failed to load ledger. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((k) => (
          <div key={k} className="bg-white rounded-3xl shadow-sm p-6 space-y-4 border-2 border-slate-200">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (error) return <ErrorBanner message={error} />;

  const classNames = Object.keys(ledger);

  if (classNames.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border-2 border-slate-200 rounded-[2.5rem] p-12 text-center flex flex-col items-center justify-center gap-4 shadow-sm"
      >
        <div className="w-16 h-16 rounded-2xl bg-orange-100 text-[#ea580c] flex items-center justify-center">
          <Layers size={32} />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-black text-[#0f172a]">Class Ledger is Empty</h3>
          <p className="text-xs font-semibold text-slate-500 max-w-sm mx-auto">
            Complete analysis sessions with class names to automatically generate your per-section curriculum ledger.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      {classNames.map((className, i) => {
        const entry = ledger[className];
        const taught = entry?.taught ?? [];
        const missed = entry?.missed ?? [];
        const isEmpty = taught.length === 0 && missed.length === 0;

        return (
          <motion.div
            key={className}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.05 }}
            className="bg-white rounded-3xl shadow-sm hover:shadow-md border-2 border-slate-200 hover:border-orange-300 p-6 sm:p-7 space-y-5 transition-all"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-black text-[#0f172a] text-lg">{className}</h3>
                {entry?.lastSession && (
                  <p className="text-xs font-bold text-slate-500 mt-0.5 flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#ea580c]" />
                    <span>Last analyzed lecture: {formatDate(entry.lastSession)}</span>
                  </p>
                )}
              </div>
              <span className="text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full bg-orange-100 text-[#ea580c] border border-orange-200">
                {entry?.sessionCount ?? 0} Lecture{entry?.sessionCount !== 1 ? 's' : ''} Recorded
              </span>
            </div>

            {isEmpty ? (
              <p className="text-xs text-slate-400 font-semibold italic">No topics recorded yet for this class section.</p>
            ) : (
              <div className="space-y-4">
                {/* Taught Topics */}
                {taught.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <CheckCircle2 size={15} className="text-emerald-600" />
                      <span className="text-xs font-black text-emerald-800 uppercase tracking-wider">
                        Concepts Covered in Class ({taught.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {taught.map((topic, ti) => (
                        <span
                          key={ti}
                          className="text-xs font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-full px-3 py-1 shadow-2xs"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Missed Gaps */}
                {missed.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <AlertTriangle size={15} className="text-amber-600" />
                      <span className="text-xs font-black text-amber-900 uppercase tracking-wider">
                        Identified Syllabus Gaps ({missed.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {missed.map((topic, ti) => (
                        <span
                          key={ti}
                          className="text-xs font-bold bg-amber-50 text-amber-950 border border-amber-200 rounded-full px-3 py-1 shadow-2xs"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick Assessment Actions */}
            {!isEmpty && (
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                {taught.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onGenerateQuiz && onGenerateQuiz(className, 'covered', taught, missed)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer border-none"
                    style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                  >
                    <Zap size={14} className="text-white fill-white" />
                    <span>Create Quiz for {className}</span>
                  </button>
                )}
                {missed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onGenerateQuiz && onGenerateQuiz(className, 'missed', taught, missed)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white hover:bg-orange-50 text-orange-900 border-2 border-orange-200 text-xs font-black uppercase tracking-wider shadow-2xs transition-all cursor-pointer"
                  >
                    <Target size={14} className="text-[#ea580c]" />
                    <span>Create Gap-Fill Quiz ({missed.length} Gaps)</span>
                  </button>
                )}
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

const TABS = [
  { id: 'sessions', label: 'Session History', icon: LayoutList },
  { id: 'ledger', label: 'Class Curriculum Ledger', icon: BookOpen },
];

export default function TeacherDepthHistory() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('sessions');
  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    className: '',
    topic: '',
    mode: 'covered',
    availableCovered: [],
    availableMissed: []
  });

  const handleOpenQuizModal = (cls, mode, covered, missed) => {
    setModalConfig({
      isOpen: true,
      className: cls,
      topic: covered[0] || missed[0] || cls,
      mode,
      availableCovered: covered,
      availableMissed: missed
    });
  };

  return (
    <DashboardLayout role="teacher">
      <div className="w-full relative space-y-6 pb-16">

        {/* ── Page Hero Header (Kahoot Saffron Light Theme) ── */}
        <div className="bg-gradient-to-br from-orange-50/70 via-white to-amber-50/50 border-2 border-orange-200/90 rounded-[2.5rem] p-8 sm:p-10 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="space-y-3 z-10 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 bg-orange-100 text-[#ea580c] border border-orange-200 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-2xs">
                <Sparkles size={12} className="text-[#ea580c]" />
                Curriculum Ledger & Trends
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#0f172a] italic tracking-tight">
              Teacher <span className="text-[#ea580c]">Depth Ledger</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-semibold leading-relaxed">
              Review historical pedagogical scores across your lectures and audit what each class has covered up to what depth.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 z-10">
            <button
              onClick={() => navigate('/teacher-depth')}
              className="px-6 py-3.5 rounded-2xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center gap-2 cursor-pointer border-none"
              style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
            >
              <PlusCircle size={16} className="text-white" />
              <span>Analyze New Lecture</span>
            </button>
          </div>
        </div>

        {/* ── Kahoot Segmented Pill Tabs ── */}
        <div className="flex flex-wrap gap-2 p-1.5 bg-white border-2 border-slate-200 rounded-2xl shadow-2xs w-fit">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer border-none ${
                activeTab === id
                  ? 'bg-[#ea580c] text-white shadow-sm'
                  : 'bg-transparent text-slate-600 hover:text-[#0f172a] hover:bg-slate-50'
              }`}
              style={activeTab === id ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* ── Content Tab ── */}
        <div>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'sessions' ? (
                <SessionHistory />
              ) : (
                <ClassLedger onGenerateQuiz={handleOpenQuizModal} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <GenerateQuizModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
        topic={modalConfig.topic}
        className={modalConfig.className}
        defaultMode={modalConfig.mode}
        availableCovered={modalConfig.availableCovered}
        availableMissed={modalConfig.availableMissed}
      />
    </DashboardLayout>
  );
}
