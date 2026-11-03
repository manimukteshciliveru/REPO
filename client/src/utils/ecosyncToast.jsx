import toast from 'react-hot-toast';

export const ecosyncToast = {
    prerequisiteWarning: (message) => {
        toast((t) => (
            <div className="flex items-start gap-3 p-1">
                <span className="text-xl">⚠️</span>
                <div>
                    <p className="font-semibold text-amber-900 text-sm">Prerequisite Advisory</p>
                    <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{message}</p>
                </div>
            </div>
        ), {
            duration: 6000,
            style: {
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '12px',
                boxShadow: '0 8px 24px -4px rgba(245, 158, 11, 0.15)'
            }
        });
    },

    conceptMastered: (topic) => {
        toast((t) => (
            <div className="flex items-center gap-3 p-1">
                <span className="text-2xl">🎓</span>
                <div>
                    <p className="font-bold text-emerald-900 text-sm">Concept Mastery Achieved!</p>
                    <p className="text-xs text-emerald-700 mt-0.5">Completed 10 stages for "{topic}".</p>
                </div>
            </div>
        ), {
            duration: 5000,
            style: {
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '12px',
                boxShadow: '0 8px 24px -4px rgba(16, 185, 129, 0.2)'
            }
        });
    },

    misconceptionDiagnosed: (trap) => {
        toast((t) => (
            <div className="flex items-start gap-3 p-1">
                <span className="text-xl">💡</span>
                <div>
                    <p className="font-bold text-indigo-900 text-sm">Cognitive Forensic Insight</p>
                    <p className="text-xs text-indigo-800 mt-0.5 leading-relaxed">{trap}</p>
                </div>
            </div>
        ), {
            duration: 7000,
            style: {
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
                borderRadius: '12px',
                boxShadow: '0 8px 24px -4px rgba(99, 102, 241, 0.15)'
            }
        });
    },

    doubtResolved: () => {
        toast.success('Live faculty answered your doubt!', {
            icon: '🎙️',
            style: {
                borderRadius: '10px',
                background: '#0f172a',
                color: '#f8fafc'
            }
        });
    }
};

export default ecosyncToast;
