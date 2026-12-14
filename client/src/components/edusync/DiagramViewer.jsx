import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RefreshCw, Maximize2, X, Tag, StickyNote } from 'lucide-react';

/**
 * DiagramViewer — Renders Mermaid SVG labeled diagrams with zoom/pan controls,
 * structured part labels (`diagramLabels`), and key revision `notePoints`.
 */
function DiagramViewer({
    mermaidCode = '',
    caption = '',
    diagramLabels = [],
    notePoints = [],
    className = ''
}) {
    const containerRef = useRef(null);
    const fullscreenContainerRef = useRef(null);
    const [zoom, setZoom] = useState(1);
    const [error, setError] = useState(null);
    const [fullscreen, setFullscreen] = useState(false);

    useEffect(() => {
        if (!mermaidCode || !containerRef.current) return;
        let cancelled = false;
        setError(null);

        async function renderDiagram() {
            try {
                const mermaid = (await import('mermaid')).default;
                mermaid.initialize({
                    startOnLoad: false,
                    theme: 'neutral',
                    themeVariables: {
                        primaryColor: '#fff7ed',
                        primaryTextColor: '#0f172a',
                        primaryBorderColor: '#ea580c',
                        lineColor: '#ea580c',
                        secondaryColor: '#f8fafc',
                        tertiaryColor: '#ffffff',
                        background: '#ffffff',
                        mainBkg: '#fff7ed',
                        nodeBorder: '#ea580c',
                        clusterBkg: '#f8fafc',
                        titleColor: '#0f172a',
                        edgeLabelBackground: '#ffffff',
                    },
                    fontFamily: 'Plus Jakarta Sans, Outfit, sans-serif',
                    fontSize: 13,
                });

                const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const { svg } = await mermaid.render(id, mermaidCode);

                if (cancelled) return;

                if (containerRef.current) {
                    containerRef.current.innerHTML = svg;
                    const svgEl = containerRef.current.querySelector('svg');
                    if (svgEl) {
                        svgEl.style.width = '100%';
                        svgEl.style.height = 'auto';
                        svgEl.style.maxWidth = '100%';
                    }
                }
            } catch (err) {
                if (!cancelled) setError(err.message || 'Diagram syntax error');
            }
        }

        renderDiagram();
        return () => { cancelled = true; };
    }, [mermaidCode]);

    const handleZoomIn = () => setZoom(z => Math.min(z + 0.2, 2.5));
    const handleZoomOut = () => setZoom(z => Math.max(z - 0.2, 0.4));
    const handleReset = () => setZoom(1);

    return (
        <>
            {fullscreen && (
                <div
                    className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-6"
                    onClick={() => setFullscreen(false)}
                >
                    <div
                        className="bg-white border-2 border-slate-200 rounded-3xl p-6 w-full max-w-5xl max-h-[90vh] overflow-auto shadow-2xl space-y-4"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                            <span className="text-[#0f172a] font-black text-sm">{caption || 'Labeled Visual Diagram'}</span>
                            <button
                                onClick={() => setFullscreen(false)}
                                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div
                            ref={fullscreenContainerRef}
                            dangerouslySetInnerHTML={{ __html: containerRef.current?.innerHTML || '' }}
                            style={{ transform: `scale(${zoom})`, transformOrigin: 'top center', transition: 'transform 0.2s ease' }}
                        />
                    </div>
                </div>
            )}

            <div className={`rounded-2xl border-2 border-slate-200 bg-white overflow-hidden shadow-2xs ${className}`}>
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 bg-slate-50/80">
                    <span className="text-[10px] text-[#334155] font-black uppercase tracking-wider">
                        Interactive Labeled Diagram
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={handleZoomOut}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-orange-600 hover:bg-orange-50 transition-all cursor-pointer"
                            title="Zoom out"
                        >
                            <ZoomOut size={13} />
                        </button>
                        <span className="text-xs font-black text-slate-700 min-w-[36px] text-center">{Math.round(zoom * 100)}%</span>
                        <button
                            onClick={handleZoomIn}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-orange-600 hover:bg-orange-50 transition-all cursor-pointer"
                            title="Zoom in"
                        >
                            <ZoomIn size={13} />
                        </button>
                        <button
                            onClick={handleReset}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-orange-600 hover:bg-orange-50 transition-all cursor-pointer"
                            title="Reset"
                        >
                            <RefreshCw size={13} />
                        </button>
                        <button
                            onClick={() => setFullscreen(true)}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-orange-600 hover:bg-orange-50 transition-all cursor-pointer"
                            title="Fullscreen"
                        >
                            <Maximize2 size={13} />
                        </button>
                    </div>
                </div>

                <div className="p-5 overflow-auto bg-white" style={{ maxHeight: '440px' }}>
                    {error ? (
                        <div className="text-xs text-slate-600 bg-slate-50 border-2 border-slate-200 rounded-2xl p-4">
                            <div className="text-amber-800 font-black mb-1">Diagram Preview</div>
                            <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-700">{mermaidCode}</pre>
                        </div>
                    ) : (
                        <div
                            ref={containerRef}
                            style={{
                                transform: `scale(${zoom})`,
                                transformOrigin: 'top center',
                                transition: 'transform 0.2s ease',
                                minHeight: '120px'
                            }}
                        />
                    )}
                </div>

                {caption && (
                    <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/50 text-[11px] font-bold text-slate-600 text-center">
                        {caption}
                    </div>
                )}

                {/* Diagram Labels & Functions Legend */}
                {Array.isArray(diagramLabels) && diagramLabels.length > 0 && (
                    <div className="px-4 py-3.5 border-t border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#ea580c]">
                            <Tag size={12} />
                            <span>Labeled Parts & Key Roles</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {diagramLabels.map((lbl, idx) => (
                                <div key={idx} className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-black text-slate-900">{lbl.label}</span>
                                        {lbl.part && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200 shrink-0">
                                                {lbl.part}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-600 font-medium mt-0.5 leading-snug">{lbl.role}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Companion Note Points */}
                {Array.isArray(notePoints) && notePoints.length > 0 && (
                    <div className="px-4 py-3 border-t border-amber-200 bg-amber-50/60 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-800">
                            <StickyNote size={12} />
                            <span>Diagram Note Points</span>
                        </div>
                        <ul className="space-y-1">
                            {notePoints.map((pt, idx) => (
                                <li key={idx} className="text-xs font-semibold text-amber-950 flex items-start gap-2">
                                    <span className="text-[#ea580c] font-black">•</span>
                                    <span>{pt}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </>
    );
}

export default DiagramViewer;
