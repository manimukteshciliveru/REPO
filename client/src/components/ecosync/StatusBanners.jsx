import React from 'react';
import { AlertTriangle, Info, CheckCircle, AlertCircle, XCircle, Shield } from 'lucide-react';

/**
 * DegradedModeBanner - shown when server is in file-fallback mode
 * Props: { active: bool, message?: string }
 */
export function DegradedModeBanner({ active, message }) {
  if (!active) return null;
  return (
    <div role="alert" aria-live="polite" className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400 text-sm font-medium mb-3">
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>⚠ Degraded mode — using local file storage. Some features may be limited.</span>
      {message && <span className="text-amber-400/70 ml-1 text-xs">{message}</span>}
    </div>
  );
}

/**
 * UnverifiedEvidenceBadge - for teacher depth evidence_verified: false
 * Props: { verified: bool }
 */
export function UnverifiedEvidenceBadge({ verified }) {
  if (verified !== false) return null;
  return (
    <span role="status" aria-label="Evidence not yet verified" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-medium">
      <AlertCircle className="w-3 h-3" aria-hidden="true" />
      Unverified evidence
    </span>
  );
}

/**
 * DisagreementBadge - for teacher depth disagreement: true
 * Props: { disagreement: bool, range?: number }
 */
export function DisagreementBadge({ disagreement, range }) {
  if (!disagreement) return null;
  return (
    <span role="status" aria-label="Rater disagreement detected" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-medium">
      <XCircle className="w-3 h-3" aria-hidden="true" />
      {range != null ? `Disagreement (range ${range})` : 'Rater disagreement'}
    </span>
  );
}

/**
 * FormativeDisclaimer - shown when assessment_type is 'formative'
 * Props: { assessmentType: string }
 */
export function FormativeDisclaimer({ assessmentType }) {
  if (assessmentType !== 'formative') return null;
  return (
    <div role="note" className="flex items-start gap-2 px-3 py-2 bg-blue-500/10 border border-blue-500/20 rounded-lg text-blue-300 text-xs mt-2">
      <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
      <span>This is a <strong>formative</strong> assessment. Scores are diagnostic and not for grading purposes.</span>
    </div>
  );
}

/**
 * DisputeButton - fires POST /api/teacher-depth/sessions/:sessionId/dispute
 * Props: { sessionId: string, onDisputed?: (result) => void }
 */
export function DisputeButton({ sessionId, onDisputed }) {
  const [loading, setLoading] = React.useState(false);
  const [disputed, setDisputed] = React.useState(false);
  const [error, setError] = React.useState(null);

  const handleDispute = async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/teacher-depth/sessions/${sessionId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason: 'Flagged by teacher for review', sessionId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDisputed(true);
      onDisputed && onDisputed(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (disputed) {
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500/15 border border-green-500/30 text-green-400 text-xs font-medium">
        <CheckCircle className="w-3 h-3" aria-hidden="true" />
        Dispute submitted
      </span>
    );
  }

  return (
    <button
      onClick={handleDispute}
      disabled={loading || !sessionId}
      aria-label="Dispute this evaluation"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-400 hover:bg-orange-500/20 transition-colors text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
      {loading ? 'Submitting…' : 'Dispute result'}
      {error && <span className="text-red-400 ml-1">({error})</span>}
    </button>
  );
}

/**
 * AuditAccessBadge - for teacher/admin view of student data
 * Props: { accessorRole: 'teacher'|'admin', studentId: string, timestamp?: string }
 */
export function AuditAccessBadge({ accessorRole, studentId, timestamp }) {
  if (!accessorRole || !studentId) return null;
  return (
    <div role="note" aria-label="Audit notice" className="flex items-center gap-1.5 px-2 py-1 bg-purple-500/10 border border-purple-500/20 rounded text-purple-400 text-xs">
      <Shield className="w-3 h-3" aria-hidden="true" />
      <span>Access by {accessorRole} logged</span>
      {timestamp && <span className="text-purple-400/60">• {new Date(timestamp).toLocaleString()}</span>}
    </div>
  );
}

export default {
  DegradedModeBanner,
  UnverifiedEvidenceBadge,
  DisagreementBadge,
  FormativeDisclaimer,
  DisputeButton,
  AuditAccessBadge,
};
