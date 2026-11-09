import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
    PenTool, Highlighter, Eraser, RotateCcw, Download,
    Eye, EyeOff, Palette, Check, Minimize2, Maximize2
} from 'lucide-react';

const COLORS = [
    { label: 'Saffron', value: '#ea580c' },
    { label: 'Blue', value: '#2563eb' },
    { label: 'Emerald', value: '#059669' },
    { label: 'Purple', value: '#7c3aed' },
    { label: 'Dark', value: '#0f172a' },
];

const HIGHLIGHTER_COLORS = [
    { label: 'Yellow', value: 'rgba(250, 204, 21, 0.38)' },
    { label: 'Orange', value: 'rgba(249, 115, 22, 0.35)' },
    { label: 'Green', value: 'rgba(34, 197, 94, 0.32)' },
    { label: 'Cyan', value: 'rgba(6, 182, 212, 0.32)' },
];

/**
 * WhiteboardCanvas — Responsive layered annotation canvas for the virtual teaching board.
 * Enables students and teachers to draw freehand diagrams, highlight syntax/trace lines,
 * and save whiteboard snapshots.
 */
export default function WhiteboardCanvas({ containerRef, stageId = 'global' }) {
    const canvasRef = useRef(null);
    const contextRef = useRef(null);
    const strokesRef = useRef([]); // History of completed strokes for re-rendering
    const currentStrokeRef = useRef(null);
    const prevStageIdRef = useRef(stageId);

    const [isDrawingMode, setIsDrawingMode] = useState(false);
    const [currentTool, setCurrentTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser'
    const [selectedColor, setSelectedColor] = useState(COLORS[0].value);
    const [highlighterColor, setHighlighterColor] = useState(HIGHLIGHTER_COLORS[0].value);
    const [lineWidth, setLineWidth] = useState(3);
    const [isVisible, setIsVisible] = useState(true);
    const [isDrawing, setIsDrawing] = useState(false);
    const [strokeCount, setStrokeCount] = useState(0);

    // Initialize & resize canvas to match container
    const syncCanvasSize = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const container = containerRef?.current || canvas.parentElement;
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        // Save current canvas content before resize
        const prevWidth = canvas.width;
        const prevHeight = canvas.height;

        canvas.width = rect.width * dpr;
        canvas.height = Math.max(rect.height, 600) * dpr;
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${Math.max(rect.height, 600)}px`;

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        contextRef.current = ctx;

        // Redraw all saved strokes
        redrawAllStrokes();
    }, [containerRef]);

    useEffect(() => {
        syncCanvasSize();
        window.addEventListener('resize', syncCanvasSize);
        return () => window.removeEventListener('resize', syncCanvasSize);
    }, [syncCanvasSize]);

    // Redraw all stored strokes from history
    const redrawAllStrokes = useCallback(() => {
        const canvas = canvasRef.current;
        const ctx = contextRef.current;
        if (!canvas || !ctx) return;

        const dpr = window.devicePixelRatio || 1;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();

        if (!isVisible) return;

        strokesRef.current.forEach(stroke => {
            if (!stroke.points || stroke.points.length < 2) return;

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

            if (stroke.tool === 'eraser') {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.lineWidth = stroke.width || 20;
            } else if (stroke.tool === 'highlighter') {
                ctx.globalCompositeOperation = 'source-over';
                ctx.strokeStyle = stroke.color;
                ctx.lineWidth = stroke.width || 16;
            } else {
                ctx.globalCompositeOperation = 'source-over';
                ctx.strokeStyle = stroke.color;
                ctx.lineWidth = stroke.width || 3;
            }

            for (let i = 1; i < stroke.points.length; i++) {
                ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            ctx.stroke();
            ctx.restore();
        });
    }, [isVisible]);

    // Per-stage stroke persistence & clean separation across slides
    useEffect(() => {
        if (prevStageIdRef.current && prevStageIdRef.current !== stageId) {
            try {
                sessionStorage.setItem(`ecosync_board_${prevStageIdRef.current}`, JSON.stringify(strokesRef.current));
            } catch (_) {}
        }
        prevStageIdRef.current = stageId;

        try {
            const saved = sessionStorage.getItem(`ecosync_board_${stageId}`);
            if (saved) {
                strokesRef.current = JSON.parse(saved);
            } else {
                strokesRef.current = [];
            }
        } catch (_) {
            strokesRef.current = [];
        }
        setStrokeCount(strokesRef.current.length);
        redrawAllStrokes();
    }, [stageId, redrawAllStrokes]);

    useEffect(() => {
        redrawAllStrokes();
    }, [isVisible, redrawAllStrokes]);

    // Get coordinates relative to canvas
    const getCoordinates = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();

        let clientX = e.clientX;
        let clientY = e.clientY;

        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }

        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    // Drawing Event Handlers
    const startDrawing = (e) => {
        if (!isDrawingMode || !isVisible) return;
        const { x, y } = getCoordinates(e);

        setIsDrawing(true);
        const strokeColor = currentTool === 'highlighter' ? highlighterColor : selectedColor;
        const strokeW = currentTool === 'eraser' ? 24 : currentTool === 'highlighter' ? 16 : lineWidth;

        currentStrokeRef.current = {
            tool: currentTool,
            color: strokeColor,
            width: strokeW,
            points: [{ x, y }]
        };

        const ctx = contextRef.current;
        if (!ctx) return;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, y);

        if (currentTool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineWidth = strokeW;
        } else if (currentTool === 'highlighter') {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = strokeW;
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = strokeW;
        }
    };

    const draw = (e) => {
        if (!isDrawing || !currentStrokeRef.current || !isDrawingMode || !isVisible) return;
        const { x, y } = getCoordinates(e);

        currentStrokeRef.current.points.push({ x, y });

        const ctx = contextRef.current;
        if (!ctx) return;

        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        setIsDrawing(false);

        const ctx = contextRef.current;
        if (ctx) ctx.restore();

        if (currentStrokeRef.current && currentStrokeRef.current.points.length > 1) {
            strokesRef.current.push(currentStrokeRef.current);
            setStrokeCount(strokesRef.current.length);
            try {
                sessionStorage.setItem(`ecosync_board_${stageId}`, JSON.stringify(strokesRef.current));
            } catch (_) {}
        }
        currentStrokeRef.current = null;
    };

    const clearCanvas = () => {
        strokesRef.current = [];
        setStrokeCount(0);
        try {
            sessionStorage.removeItem(`ecosync_board_${stageId}`);
        } catch (_) {}
        const canvas = canvasRef.current;
        const ctx = contextRef.current;
        if (canvas && ctx) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
        }
    };

    const downloadSnapshot = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `ecosync-whiteboard-${Date.now()}.png`;
        a.click();
    };

    return (
        <>
            {/* ── Floating Whiteboard Controls Header ── */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-2 sm:p-2.5 rounded-2xl bg-white/95 backdrop-blur-md border-2 border-slate-200 shadow-sm mb-4 sticky top-1 z-30">
                <div className="flex items-center gap-1 sm:gap-2">
                    {/* Mode Toggle Button */}
                    <button
                        type="button"
                        onClick={() => setIsDrawingMode(!isDrawingMode)}
                        className={`px-3 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border ${
                            isDrawingMode
                                ? 'bg-[#ea580c] text-white border-[#ea580c] shadow-xs'
                                : 'bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-900 border-slate-200'
                        }`}
                        style={isDrawingMode ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                    >
                        <PenTool size={13} />
                        <span>{isDrawingMode ? 'Drawing On' : 'Annotate Board'}</span>
                    </button>

                    {/* Tool Selectors (when Drawing Mode is active) */}
                    {isDrawingMode && (
                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                            <button
                                type="button"
                                title="Pen Tool"
                                onClick={() => setCurrentTool('pen')}
                                className={`p-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                    currentTool === 'pen'
                                        ? 'bg-[#ea580c] text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                                style={currentTool === 'pen' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <PenTool size={14} />
                            </button>

                            <button
                                type="button"
                                title="Highlighter Tool"
                                onClick={() => setCurrentTool('highlighter')}
                                className={`p-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                    currentTool === 'highlighter'
                                        ? 'bg-[#ea580c] text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                                style={currentTool === 'highlighter' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <Highlighter size={14} />
                            </button>

                            <button
                                type="button"
                                title="Eraser Tool"
                                onClick={() => setCurrentTool('eraser')}
                                className={`p-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                    currentTool === 'eraser'
                                        ? 'bg-[#ea580c] text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                                style={currentTool === 'eraser' ? { backgroundColor: '#ea580c', color: '#ffffff' } : {}}
                            >
                                <Eraser size={14} />
                            </button>
                        </div>
                    )}

                    {/* Color Swatches */}
                    {isDrawingMode && currentTool === 'pen' && (
                        <div className="flex items-center gap-1 ml-1">
                            {COLORS.map(c => (
                                <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => setSelectedColor(c.value)}
                                    className={`w-5 h-5 rounded-full cursor-pointer transition-transform border border-white shadow-2xs ${
                                        selectedColor === c.value ? 'scale-125 ring-2 ring-orange-500' : 'hover:scale-110'
                                    }`}
                                    style={{ backgroundColor: c.value }}
                                    title={c.label}
                                />
                            ))}
                        </div>
                    )}

                    {isDrawingMode && currentTool === 'highlighter' && (
                        <div className="flex items-center gap-1 ml-1">
                            {HIGHLIGHTER_COLORS.map(c => (
                                <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => setHighlighterColor(c.value)}
                                    className={`w-5 h-5 rounded-md cursor-pointer transition-transform border border-slate-300 shadow-2xs ${
                                        highlighterColor === c.value ? 'scale-125 ring-2 ring-orange-500' : 'hover:scale-110'
                                    }`}
                                    style={{ backgroundColor: c.value }}
                                    title={c.label}
                                />
                            ))}
                        </div>
                    )}
                </div>

                {/* Right side utility buttons: Clear, Show/Hide, Snapshot */}
                <div className="flex items-center gap-1.5 ml-auto">
                    {strokeCount > 0 && (
                        <>
                            <button
                                type="button"
                                title={isVisible ? 'Hide Annotations' : 'Show Annotations'}
                                onClick={() => setIsVisible(!isVisible)}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black transition-all cursor-pointer border border-slate-200"
                            >
                                {isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                            </button>

                            <button
                                type="button"
                                title="Save Whiteboard Snapshot"
                                onClick={downloadSnapshot}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-900 text-xs font-black transition-all cursor-pointer border border-slate-200"
                            >
                                <Download size={14} />
                            </button>

                            <button
                                type="button"
                                title="Clear All Drawings"
                                onClick={clearCanvas}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-black transition-all cursor-pointer border border-slate-200"
                            >
                                <RotateCcw size={14} />
                            </button>
                        </>
                    )}

                    {isDrawingMode && (
                        <span className="text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-900 border border-orange-200 px-2 py-0.5 rounded-full">
                            Draw Anywhere
                        </span>
                    )}
                </div>
            </div>

            {/* ── The Overlay Canvas ── */}
            <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className={`absolute inset-0 z-20 w-full h-full touch-none ${
                    isDrawingMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
                }`}
                style={{
                    display: isVisible ? 'block' : 'none'
                }}
            />
        </>
    );
}

