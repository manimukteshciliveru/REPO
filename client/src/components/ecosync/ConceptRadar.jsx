import { CheckCircle, AlertCircle, ArrowRight, Star, Compass } from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * ConceptRadar — Prerequisite and downstream next-concept radar widget.
 * Displays:
 *  - Current Concept focus with Golden Rule
 *  - Foundational Prerequisites (ready / anchor needed)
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
        <div className={`rounded-3xl border-2 border-slate-200 bg-white p-5 space-y-5 shadow-sm ${className}`}>
            {/* Header */}
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
                <div className="p-2.5 rounded-2xl bg-orange-100 text-[#ea580c] shrink-0">
                    <Compass size={18} />
                </div>
                <div>
                    <p className="text-[10px] text-[#ea580c] font-black uppercase tracking-wider">Concept Radar</p>
                    <h3 className="text-[#0f172a] font-black text-sm mt-0.5">{currentConcept.name}</h3>
                    <p className="text-xs text-slate-500 font-semibold">{currentConcept.category}</p>
                </div>
            </div>

            {/* Golden Rule */}
            {currentConcept.goldenRule && (
                <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 px-4 py-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 mb-1 text-amber-800">
                        <Star size={13} className="fill-amber-500 text-amber-500" />
                        <span className="text-[10px] font-black uppercase tracking-wider">Golden Rule</span>
                    </div>
                    <p className="text-xs text-amber-950 font-bold leading-relaxed">{currentConcept.goldenRule}</p>
                </div>
            )}

            {/* Warnings */}
            {warnings.length > 0 && (
                <div className="space-y-2">
                    {warnings.map((w, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="rounded-2xl bg-red-50 border-2 border-red-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-900 font-bold"
                        >
                            <AlertCircle size={15} className="text-red-600 shrink-0 mt-0.5" />
                            <span>{w}</span>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* Prerequisites */}
            {prerequisitesStatus.length > 0 && (
                <div className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#334155]">Foundations</p>
                    <div className="space-y-1.5">
                        {prerequisitesStatus.map((p, i) => (
                            <div
                                key={i}
                                className="flex items-center justify-between text-xs px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 font-semibold"
                            >
                                <span className="text-slate-800 truncate mr-2">{p.name}</span>
                                {p.status === 'ready' ? (
                                    <span className="flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                                        <CheckCircle size={10} /> Ready
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 shrink-0">
                                        Anchor
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Downstream Next Concepts */}
            {nextConcepts.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#334155]">Next Concepts</p>
                    <div className="space-y-1.5">
                        {nextConcepts.map((c, i) => (
                            <div
                                key={typeof c === 'string' ? c : c.id || i}
                                className="flex items-center justify-between text-xs px-3 py-2 rounded-2xl bg-orange-50/50 hover:bg-orange-50 border border-orange-200/80 transition-all"
                            >
                                <span className="text-[#0f172a] font-bold truncate mr-2">
                                    {typeof c === 'string' ? c : c.name || c.id || 'Related concept'}
                                </span>
                                <ArrowRight size={12} className="text-orange-600 shrink-0" />
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default ConceptRadar;
