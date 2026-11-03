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
  ChevronRight,
  Layers,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../utils/api';
import GenerateQuizModal from '../../components/ecosync/GenerateQuizModal';
import { Zap, Target, Sparkles } from 'lucide-react';

// ─── helpers ────────────────────────────────────────────────────────────────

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
  if (score >= 80) return 'text-emerald-600';
  if (score >= 60) return 'text-amber-500';
  return 'text-red-500';
}

function scoreBg(score) {
  if (score >= 80) return 'bg-emerald-50 border-emerald-200';
  if (score >= 60) return 'bg-amber-50 border-amber-200';
  return 'bg-red-50 border-red-200';
}

// ─── skeleton ────────────────────────────────────────────────────────────────

function Skeleton({ className = '' }) {
  return (
    <div className={`animate-pulse bg-slate-200 rounded-xl ${className}`} />
  );
}

function SessionSkeleton() {
  return (
    <div className="bg-white rounded-3xl shadow-md p-6 space-y-4 border border-slate-100">
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-10 w-16" />
      <Skeleton className="h-9 w-full mt-2" />
    </div>
  );
}

// ─── custom tooltip for recharts ─────────────────────────────────────────────

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-lg px-4 py-3 text-sm">
      <p className="font-semibold text-slate-700 mb-1 truncate max-w-[160px]">{label}</p>
      <p className="font-black text-lg" style={{ color: '#ea580c' }}>
        {payload[0].value}
        <span className="text-xs font-normal text-slate-400 ml-1">/ 100</span>
      </p>
    </div>
  );
}

// ─── inline error banner ──────────────────────────────────────────────────────

function ErrorBanner({ message }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl px-4 py-3 text-sm font-medium"
    >
      <XCircle size={18} className="shrink-0" />
      {message}
    </motion.div>
  );
}

// ─── Tab 1: Session History ────────────────────────────────────────────────────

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
          setError(
            err?.response?.data?.message ||
              'Failed to load sessions. Please try again.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // chart data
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
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center justify-center py-24 gap-5 text-center"
      >
        <div className="w-20 h-20 rounded-full bg-orange-50 flex items-center justify-center">
          <Brain size={40} style={{ color: '#ea580c' }} />
        </div>
        <div>
          <p className="font-black text-2xl text-slate-800">No analysis sessions yet</p>
          <p className="text-slate-500 mt-1 text-sm">
            Run your first teaching analysis to see results here.
          </p>
        </div>
        <button
          onClick={() => navigate('/teacher-depth')}
          className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-white text-sm shadow-md transition hover:opacity-90 active:scale-95"
          style={{ backgroundColor: '#ea580c' }}
        >
          <PlusCircle size={16} />
          Start First Analysis
        </button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Chart */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="bg-white rounded-3xl shadow-md border border-slate-100 p-6"
      >
        <p className="font-black text-slate-800 text-base mb-4">Score Trend</p>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<CustomTooltip />} />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#ea580c"
              strokeWidth={2.5}
              dot={{ r: 5, fill: '#ea580c', strokeWidth: 2, stroke: '#fff' }}
              activeDot={{ r: 7, fill: '#ea580c' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Session cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sessions.map((session, i) => (
          <motion.div
            key={session.sessionId ?? i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.05 }}
            className="bg-white rounded-3xl shadow-md border border-slate-100 p-6 flex flex-col gap-3 hover:shadow-lg transition-shadow"
          >
            {/* topic + class */}
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-black text-slate-800 text-base leading-snug line-clamp-2 flex-1">
                {session.topic || 'Untitled Session'}
              </h3>
              <span className="shrink-0 text-xs font-semibold bg-slate-100 text-slate-600 rounded-full px-3 py-1">
                {session.className || 'Class'}
              </span>
            </div>

            {/* date */}
            <div className="flex items-center gap-1.5 text-slate-400 text-xs">
              <Calendar size={13} />
              {formatDate(session.date)}
            </div>

            {/* score + grade */}
            <div className={`flex items-center gap-4 rounded-2xl border px-4 py-3 ${scoreBg(session.overallScore)}`}>
              <span className={`font-black text-4xl leading-none ${scoreColor(session.overallScore)}`}>
                {session.overallScore ?? '—'}
              </span>
              <div className="flex flex-col gap-1">
                <span className={`text-xs font-black uppercase tracking-wide ${scoreColor(session.overallScore)}`}>
                  Grade {session.grade || '—'}
                </span>
                {session.label && (
                  <span className="text-xs text-slate-500 font-medium">{session.label}</span>
                )}
              </div>
            </div>

            {/* view report */}
            <button
              onClick={() => navigate(`/teacher-depth/report/${session.sessionId}`)}
              className="mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl font-bold text-sm border-2 transition hover:text-white active:scale-95"
              style={{ borderColor: '#ea580c', color: '#ea580c' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#ea580c';
                e.currentTarget.style.color = '#fff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#ea580c';
              }}
            >
              View Report
              <ChevronRight size={15} />
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Tab 2: Class Ledger ───────────────────────────────────────────────────────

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
          setError(
            err?.response?.data?.message ||
              'Failed to load ledger. Please try again.'
          );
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
          <div key={k} className="bg-white rounded-3xl shadow-md p-6 space-y-4 border border-slate-100">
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
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center justify-center py-24 gap-5 text-center"
      >
        <div className="w-20 h-20 rounded-full bg-orange-50 flex items-center justify-center">
          <Layers size={40} style={{ color: '#ea580c' }} />
        </div>
        <div>
          <p className="font-black text-2xl text-slate-800">Ledger is empty</p>
          <p className="text-slate-500 mt-1 text-sm">
            Complete analysis sessions to build your class curriculum ledger.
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
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06 }}
            className="bg-white rounded-3xl shadow-md border border-slate-100 p-6 space-y-4"
          >
            {/* header */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-black text-slate-800 text-lg">{className}</h3>
                {entry?.lastSession && (
                  <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                    <Calendar size={12} />
                    Last session: {formatDate(entry.lastSession)}
                  </p>
                )}
              </div>
              <span
                className="text-xs font-black px-3 py-1 rounded-full text-white"
                style={{ backgroundColor: '#ea580c' }}
              >
                {entry?.sessionCount ?? 0} session{entry?.sessionCount !== 1 ? 's' : ''}
              </span>
            </div>

            {isEmpty ? (
              <p className="text-sm text-slate-400 italic">No data yet.</p>
            ) : (
              <div className="space-y-3">
                {/* Taught */}
                {taught.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <CheckCircle2 size={14} className="text-emerald-500" />
                      <span className="text-xs font-black text-emerald-700 uppercase tracking-wide">
                        Topics Taught
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {taught.map((topic, ti) => (
                        <span
                          key={ti}
                          className="text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-3 py-1"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Missed */}
                {missed.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <AlertTriangle size={14} className="text-red-500" />
                      <span className="text-xs font-black text-red-700 uppercase tracking-wide">
                        Topics Not Covered
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {missed.map((topic, ti) => (
                        <span
                          key={ti}
                          className="text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full px-3 py-1"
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
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                {taught.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onGenerateQuiz && onGenerateQuiz(cls, 'covered', taught, missed)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#ea580c] border border-orange-200 text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <Zap size={12} />
                    <span>Create Quiz for {cls}</span>
                  </button>
                )}
                {missed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onGenerateQuiz && onGenerateQuiz(cls, 'missed', taught, missed)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <Target size={12} />
                    <span>Create Gap-Fill Quiz</span>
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

// ─── Main Page ─────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'sessions', label: 'Session History', icon: LayoutList },
  { id: 'ledger', label: 'Class Ledger', icon: BookOpen },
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
      <div className="min-h-screen bg-slate-50">
        {/* Sticky header */}
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200 shadow-sm">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-black text-2xl text-slate-900 leading-tight">
                Teaching Analysis History
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Review past sessions and your curriculum coverage ledger.
              </p>
            </div>
            <button
              onClick={() => navigate('/teacher-depth')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-white text-sm shadow-md transition hover:opacity-90 active:scale-95 shrink-0"
              style={{ backgroundColor: '#ea580c' }}
            >
              <PlusCircle size={15} />
              New Analysis
            </button>
          </div>

          {/* Tab bar */}
          <div className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1 pb-0">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-t-xl border-b-2 transition-colors ${
                  activeTab === id
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {activeTab === 'sessions' ? <SessionHistory /> : <ClassLedger onGenerateQuiz={handleOpenQuizModal} />}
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
