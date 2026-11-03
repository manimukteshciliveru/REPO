import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RefreshCw, Maximize2 } from 'lucide-react';

/**
 * DiagramViewer — Renders Mermaid SVG diagrams with zoom/pan controls.
 * Falls back to a clean code block if Mermaid is unavailable.
 */
function DiagramViewer({ mermaidCode = '', caption = '', className = '' }) {
    const containerRef = useRef(null);
    const [zoom, setZoom] = useState(1);
    const [error, setError] = useState(null);
    const [rendered, setRendered] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);

    useEffect(() => {
        if (!mermaidCode || !containerRef.current) return;

        let cancelled = false;

        async function renderDiagram() {
            try {
                // Dynamic import so bundle stays lean
                const mermaid = (await import('mermaid')).default;
                mermaid.initialize({
                    startOnLoad: false,
                    theme: 'dark',
                    themeVariables: {
                        primaryColor: '#1e293b',
                        primaryTextColor: '#f1f5f9',
                        primaryBorderColor: '#3b82f6',
                        lineColor: '#64748b',
                        secondaryColor: '#0f172a',
                        tertiaryColor: '#1e293b',
                        background: '#0f172a',
                        mainBkg: '#1e293b',
                        nodeBorder: '#3b82f6',
                        clusterBkg: '#1e293b',
                        titleColor: '#f1f5f9',
                        edgeLabelBackground: '#1e293b',
                    },
                    fontFamily: 'Plus Jakarta Sans, Outfit, sans-serif',
                    fontSize: 13,
                });

                const id = `mermaid-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
                const { svg } = await mermaid.render(id, mermaidCode);

                if (cancelled) return;

                if (containerRef.current) {
                    containerRef.current.innerHTML = svg;
                    // Make SVG responsive
                    const svgEl = containerRef.current.querySelector('svg');
                    if (svgEl) {
                        svgEl.style.width = '100%';
                        svgEl.style.height = 'auto';
                        svgEl.style.maxHeight = fullscreen ? '80vh' : '420px';
                    }
                    setRendered(true);
                    setError(null);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(err.message || 'Diagram rendering failed.');
                    setRendered(false);
                }
            }
        }

        renderDiagram();
        return () => { cancelled = true; };
    }, [mermaidCode, fullscreen]);

    const handleZoomIn = () => setZoom(z => Math.min(z + 0.2, 2.5));
    const handleZoomOut = () => setZoom(z => Math.max(z - 0.2, 0.4));
    const handleReset = () => setZoom(1);

    const Wrapper = fullscreen ? 'div' : 'div';

    return (
        <>
            {fullscreen && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
                    onClick={() => setFullscreen(false)}
                >
                    <div
                        className="bg-[#0f172a] border border-slate-700 rounded-2xl p-6 w-full max-w-5xl max-h-[90vh] overflow-auto"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center mb-4">
                            <span className="text-slate-300 text-sm font-medium">{caption}</span>
                            <button onClick={() => setFullscreen(false)} className="text-slate-400 hover:text-white text-xs border border-slate-600 rounded px-3 py-1">✕ Close</button>
                        </div>
                        <div
                            ref={containerRef}
                            style={{ transform: `scale(${zoom})`, transformOrigin: 'top center', transition: 'transform 0.2s ease' }}
                        />
                    </div>
                </div>
            )}

            <div className={`rounded-xl border border-slate-700 bg-[#0f172a] overflow-hidden ${className}`}>
                {/* Toolbar */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-[#0f172a]">
                    <span className="text-xs text-slate-500 font-medium uppercase tracking-wider">
                        📊 Interactive Diagram
                    </span>
                    <div className="flex items-center gap-2">
                        <button onClick={handleZoomOut} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors" title="Zoom out">
                            <ZoomOut size={14} />
                        </button>
                        <span className="text-xs text-slate-500 min-w-[36px] text-center">{Math.round(zoom * 100)}%</span>
                        <button onClick={handleZoomIn} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors" title="Zoom in">
                            <ZoomIn size={14} />
                        </button>
                        <button onClick={handleReset} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors" title="Reset">
                            <RefreshCw size={14} />
                        </button>
                        <button onClick={() => setFullscreen(true)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors" title="Fullscreen">
                            <Maximize2 size={14} />
                        </button>
                    </div>
                </div>

                {/* Diagram Canvas */}
                <div className="p-4 overflow-auto" style={{ maxHeight: '420px' }}>
                    {error ? (
                        <div className="text-xs text-slate-400 bg-slate-800/50 rounded-lg p-4">
                            <div className="text-amber-400 font-semibold mb-2">⚠️ Diagram Preview Unavailable</div>
                            <pre className="whitespace-pre-wrap text-slate-300 leading-relaxed">{mermaidCode}</pre>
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
                            className="flex justify-center"
                        />
                    )}
                </div>

                {/* Caption */}
                {caption && (
                    <div className="px-4 py-2 border-t border-slate-800 bg-slate-900/40">
                        <p className="text-xs text-slate-500 italic text-center">{caption}</p>
                    </div>
                )}
            </div>
        </>
    );
}

export default DiagramViewer;

