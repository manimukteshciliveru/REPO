import { CheckCircle, AlertCircle, ArrowRight, Star, Compass } from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * ConceptRadar — Prerequisite and downstream next-concept radar widget.
 * Displays:
 *  - Current Concept focus with Golden Rule
 *  - Foundational Prerequisites (✅ ready / ⚠️ anchor needed)
 *  - Downstream Next Concepts to explore
 *  - Common Misconceptions catalog
 */
function ConceptRadar({ radar = {}, className = '' }) {
    if (!radar || !radar.currentConcept) {
        return null;
    }

    const {
        currentConcept,
        prerequisitesStatus = [],
        warnings = [],
        nextConcepts = [],
        commonMisconceptions = [],
    } = radar;

    return (
        <div className={`rounded-2xl border border-slate-700 bg-gradient-to-b from-slate-900 to-[#0a0f1a] p-5 space-y-5 ${className}`}>
            {/* Header */}
            <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-orange-500/10 border border-orange-500/20">
                    <Compass size={18} className="text-orange-400" />
                </div>
                <div>
                    <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Concept Radar</p>
                    <h3 className="text-white font-bold text-sm mt-0.5">{currentConcept.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{currentConcept.category}</p>
                </div>
            </div>

            {/* Golden Rule */}
            {currentConcept.goldenRule && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3">
                    <div className="flex items-center gap-2 mb-1">
                        <Star size={13} className="text-amber-400" />
                        <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Golden Rule</span>
                    </div>
                    <p className="text-xs text-amber-100 leading-relaxed">{currentConcept.goldenRule}</p>
                </div>
            )}

            {/* Warnings */}
            {warnings.length > 0 && (
                <div className="space-y-2">
                    {warnings.map((w, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.1 }}
                            className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 flex gap-3"
                        >
                            <AlertCircle size={14} className="text-red-400 mt-0.5 shrink-0" />
                            <p className="text-xs text-red-200 leading-relaxed">{w}</p>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* Prerequisite Status */}
            {prerequisitesStatus.length > 0 && (
                <div>
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">
                        Foundational Prerequisites
                    </p>
                    <div className="space-y-2">
                        {prerequisitesStatus.map((prereq, i) => (
                            <div
                                key={i}
                                className={`rounded-xl px-3 py-2.5 flex items-start gap-3 border ${
                                    prereq.status === 'ready'
                                        ? 'border-emerald-800/50 bg-emerald-900/20'
                                        : 'border-amber-800/50 bg-amber-900/20'
                                }`}
                            >
                                {prereq.status === 'ready' ? (
                                    <CheckCircle size={14} className="text-emerald-400 mt-0.5 shrink-0" />
                                ) : (
                                    <AlertCircle size={14} className="text-amber-400 mt-0.5 shrink-0" />
                                )}
                                <div>
                                    <p className={`text-xs font-semibold ${prereq.status === 'ready' ? 'text-emerald-300' : 'text-amber-300'}`}>
                                        {prereq.name}
                                    </p>
                                    <p className="text-xs text-slate-500 leading-relaxed mt-0.5">{prereq.message}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Common Misconceptions */}
            {commonMisconceptions.length > 0 && (
                <div>
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">
                        🧠 Common Cognitive Traps
                    </p>
                    <div className="space-y-1.5">
                        {commonMisconceptions.map((m, i) => (
                            <div key={i} className="flex items-start gap-2 px-3 py-2 rounded-lg bg-purple-900/20 border border-purple-800/30">
                                <span className="text-purple-400 text-xs mt-0.5 shrink-0">⚠️</span>
                                <p className="text-xs text-purple-200 leading-relaxed">{m}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Next Concepts */}
            {nextConcepts.length > 0 && (
                <div>
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">
                        🚀 What to Learn Next
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {nextConcepts.slice(0, 5).map((next, i) => (
                            <span
                                key={i}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-800 border border-slate-700 text-slate-300 hover:border-orange-500/50 hover:text-orange-300 transition-colors cursor-default"
                            >
                                <ArrowRight size={10} className="text-orange-400" />
                                {next.name || next}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default ConceptRadar;

