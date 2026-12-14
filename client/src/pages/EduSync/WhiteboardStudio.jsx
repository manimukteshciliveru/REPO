import React, { useRef, useState, useEffect, useCallback, useContext } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft, PenTool, MoveRight, Square, Circle, Type, Eraser,
    RotateCcw, RotateCw, Trash2, Download, Play, Pause, Volume2,
    VolumeX, Sparkles, Check, ChevronRight, Layers, Brain, BookOpen,
    Compass, HelpCircle
} from 'lucide-react';
import api from '../../utils/api';
import { useAiVoice } from '../../hooks/useAiVoice';
import { edusyncToast } from '../../utils/edusyncToast';

const KAHOOT_PALETTE = [
    { name: 'Orange', hex: '#ea580c', border: '#9a3412' },
    { name: 'Red',    hex: '#e21b3c', border: '#8e0e22' },
    { name: 'Blue',   hex: '#1368ce', border: '#0c4488' },
    { name: 'Yellow', hex: '#ffa602', border: '#a86c00' },
    { name: 'Green',  hex: '#26890c', border: '#185507' },
    { name: 'Purple', hex: '#46178f', border: '#2c0e5a' },
    { name: 'Slate',  hex: '#0f172a', border: '#020617' }
];

const STROKE_WIDTHS = [
    { label: 'Fine', width: 2 },
    { label: 'Medium', width: 4 },
    { label: 'Bold', width: 8 }
];

/**
 * Generate conceptual AI teaching steps based on the topic.
 * Each step contains visual drawing instructions and pedagogical voice narration.
 */
function getAiTeachingScript(topic = 'Computer Science') {
    const t = topic.toLowerCase();

    if (t.includes('heart') || t.includes('cardiac') || t.includes('circulat')) {
        return [
            {
                title: 'Step 1: Right Side (Receives O2-Poor Blood)',
                narration: 'Deoxygenated blood from the body enters the Right Atrium via the Vena Cava, flows through the Tricuspid Valve into the Right Ventricle, and goes cleanly to the Lungs.',
                draw: (ctx, w) => {
                    drawRectBox(ctx, w / 2 - 280, 110, 220, 100, '#1d4ed8', '#ffffff', 'Right Atrium (RA)\nVena Cava Entry');
                    drawArrow(ctx, w / 2 - 170, 220, w / 2 - 170, 290, '#60a5fa', 3);
                    drawRectBox(ctx, w / 2 - 280, 300, 220, 100, '#1e3a8a', '#ffffff', 'Right Ventricle (RV)\nPumps -> Lungs');
                }
            },
            {
                title: 'Step 2: Lungs Gas Exchange',
                narration: 'Inside delicate lung capillaries, blood drops off carbon dioxide and picks up fresh oxygen, returning via Pulmonary Veins.',
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2 - 50, 350, w / 2 + 50, 250, '#14b8a6', 3);
                    drawCircleNode(ctx, w / 2, 200, 52, 'LUNGS', '#0d9488', 'O2 Pickup');
                }
            },
            {
                title: 'Step 3: Left Side & Aorta (Pumps to Whole Body)',
                narration: 'Oxygen-rich blood fills the Left Atrium, crosses the Bicuspid Valve into the thick Left Ventricle, and launches through the Aorta to the entire body.',
                draw: (ctx, w) => {
                    drawRectBox(ctx, w / 2 + 70, 110, 220, 100, '#dc2626', '#ffffff', 'Left Atrium (LA)\nPulmonary Veins In');
                    drawArrow(ctx, w / 2 + 180, 220, w / 2 + 180, 290, '#f87171', 3);
                    drawRectBox(ctx, w / 2 + 70, 300, 220, 100, '#991b1b', '#ffffff', 'Left Ventricle (LV)\nThickest Wall -> Aorta');
                    drawAnnotationBox(ctx, w / 2 - 280, 460, 570, 70, '#0f172a', 'Key Rule: Right Side = To Lungs (Deoxygenated) | Left Side = To Body (Oxygenated)');
                }
            }
        ];
    } else if (/(bio|cell|lung|kidney|brain|plant|photosynth|history|econom|physics|chem|math|market)/.test(t)) {
        return [
            {
                title: 'Step 1: Inputs & Primary Structures',
                narration: `Let us map the key labeled inputs and structures of ${topic}.`,
                draw: (ctx, w) => {
                    drawRectBox(ctx, w / 2 - 170, 110, 340, 95, '#1d4ed8', '#ffffff', `1. Input & Core Parts\n(${topic})`);
                }
            },
            {
                title: 'Step 2: Mechanism & Checkpoint',
                narration: 'Watch how signals or materials move across the main regulatory step.',
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 215, w / 2, 285, '#94a3b8', 3);
                    drawRectBox(ctx, w / 2 - 190, 295, 380, 95, '#ea580c', '#ffffff', `2. Core Process & Regulation`);
                }
            },
            {
                title: 'Step 3: Outcome & Key Note Point',
                narration: `Review the primary outcome and feedback rule that keeps ${topic} balanced.`,
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 400, w / 2, 465, '#94a3b8', 3);
                    drawAnnotationBox(ctx, w / 2 - 260, 475, 520, 75, '#15803d', `3. Key Outcome & Study Takeaway for ${topic}`);
                }
            }
        ];
    } else if (t.includes('tree') || t.includes('bst') || t.includes('binary')) {
        return [
            {
                title: 'Step 1: The Root Node & Invariant Origin',
                narration: 'We begin with the Root Node, containing value 10. In a Binary Search Tree, this node establishes the universal boundary condition for all descendants.',
                draw: (ctx, w, h) => {
                    const cx = w / 2, cy = 120;
                    drawCircleNode(ctx, cx, cy, 38, '10', '#ea580c', 'Root: 10');
                }
            },
            {
                title: 'Step 2: The Left Subtree (Values < Root)',
                narration: 'Now we insert value 5. Because 5 is strictly less than 10, the BST contract commands that it must reside in the Left Subtree.',
                draw: (ctx, w, h) => {
                    const cx = w / 2, cy = 120;
                    const lx = cx - 180, ly = 260;
                    drawArrow(ctx, cx - 25, cy + 25, lx + 20, ly - 25, '#94a3b8', 3);
                    drawCircleNode(ctx, lx, ly, 34, '5', '#1368ce', 'Left < 10');
                }
            },
            {
                title: 'Step 3: The Right Subtree (Values > Root)',
                narration: 'Next, we place value 15. Because 15 is strictly greater than 10, it branches into the Right Subtree.',
                draw: (ctx, w, h) => {
                    const cx = w / 2, cy = 120;
                    const rx = cx + 180, ry = 260;
                    drawArrow(ctx, cx + 25, cy + 25, rx - 20, ry - 25, '#94a3b8', 3);
                    drawCircleNode(ctx, rx, ry, 34, '15', '#1368ce', 'Right > 10');
                }
            },
            {
                title: 'Step 4: Leaf Subtrees & Sub-branch Recursion',
                narration: 'Recursively repeating the rule: 2 and 8 branch under 5, while 12 and 20 branch under 15, yielding logarithmic search depth.',
                draw: (ctx, w, h) => {
                    const cx = w / 2;
                    const lx = cx - 180, ly = 260;
                    const rx = cx + 180, ry = 260;

                    // Leaves under 5
                    drawArrow(ctx, lx - 15, ly + 25, lx - 80 + 15, 400 - 20, '#cbd5e1', 2);
                    drawCircleNode(ctx, lx - 80, 400, 28, '2', '#26890c', 'Leaf');

                    drawArrow(ctx, lx + 15, ly + 25, lx + 80 - 15, 400 - 20, '#cbd5e1', 2);
                    drawCircleNode(ctx, lx + 80, 400, 28, '8', '#26890c', 'Leaf');

                    // Leaves under 15
                    drawArrow(ctx, rx - 15, ry + 25, rx - 80 + 15, 400 - 20, '#cbd5e1', 2);
                    drawCircleNode(ctx, rx - 80, 400, 28, '12', '#26890c', 'Leaf');

                    drawArrow(ctx, rx + 15, ry + 25, rx + 80 - 15, 400 - 20, '#cbd5e1', 2);
                    drawCircleNode(ctx, rx + 80, 400, 28, '20', '#26890c', 'Leaf');
                }
            },
            {
                title: 'Step 5: Master Invariant & Complexity Guarantee',
                narration: 'Observe the mathematical invariant: All Left descendants are less than Root, which are less than all Right descendants. This guarantees O of log N search time.',
                draw: (ctx, w, h) => {
                    drawAnnotationBox(ctx, w / 2 - 280, 480, 560, 70, '#46178f', 'BST Invariant: Left (<10) < Root (10) < Right (>10) | Query Time: O(log N)');
                }
            }
        ];
    } else if (t.includes('deep') || t.includes('neural') || t.includes('cnn') || t.includes('learning')) {
        return [
            {
                title: 'Step 1: Input Tensor Matrix',
                narration: 'The neural network ingests an input image tensor with Height, Width, and Color channels, represented as raw numerical pixel intensities.',
                draw: (ctx, w, h) => {
                    drawRectBox(ctx, 80, 160, 120, 160, '#0f172a', '#1368ce', 'Input Tensor\n[H x W x C]');
                }
            },
            {
                title: 'Step 2: Convolutional Kernel (Feature Extraction)',
                narration: 'A sliding 3x3 convolution filter multiplies localized receptive fields to detect fundamental edges, textures, and gradient patterns.',
                draw: (ctx, w, h) => {
                    drawArrow(ctx, 210, 240, 290, 240, '#94a3b8', 3);
                    drawRectBox(ctx, 300, 140, 130, 200, '#ea580c', '#ffffff', 'Conv Layer\n(Kernel 3x3)\nFeature Maps');
                }
            },
            {
                title: 'Step 3: Non-Linear Activation (ReLU)',
                narration: 'The Rectified Linear Unit clamps negative values to zero while preserving positive activations, injecting non-linearity into the network.',
                draw: (ctx, w, h) => {
                    drawArrow(ctx, 440, 240, 510, 240, '#94a3b8', 3);
                    drawRectBox(ctx, 520, 170, 100, 140, '#ffa602', '#0f172a', 'ReLU Act.\nmax(0, x)');
                }
            },
            {
                title: 'Step 4: Spatial Pooling (Downsampling)',
                narration: 'Max Pooling downsamples the feature dimensions by half, discarding redundant spatial data while preserving translational invariance.',
                draw: (ctx, w, h) => {
                    drawArrow(ctx, 630, 240, 690, 240, '#94a3b8', 3);
                    drawRectBox(ctx, 700, 190, 100, 100, '#26890c', '#ffffff', 'Max Pool\n(2x2 Stride)');
                }
            },
            {
                title: 'Step 5: Dense Linear Layer & Softmax Classification',
                narration: 'Finally, flattened features feed into a Dense Fully-Connected Layer with Softmax to output normalized posterior class probabilities.',
                draw: (ctx, w, h) => {
                    drawArrow(ctx, 810, 240, 880, 240, '#94a3b8', 3);
                    drawRectBox(ctx, 890, 130, 130, 220, '#46178f', '#ffffff', 'Dense Layer\n&\nSoftmax Output');
                    drawAnnotationBox(ctx, 80, 440, 940, 65, '#0f172a', 'Mathematical Flow: Y = Softmax(W * Pool(ReLU(Conv(X))) + B)');
                }
            }
        ];
    } else if (/(sort|search|recursion|algorithm|code|stack|queue|linked|dp|hash|array|program)/.test(t)) {
        return [
            {
                title: 'Step 1: Inputs & Starting State',
                narration: `We start by setting up the initial inputs and state for ${topic}.`,
                draw: (ctx, w) => {
                    drawRectBox(ctx, w / 2 - 160, 120, 320, 90, '#1368ce', '#ffffff', `1. Starting State\n${topic}`);
                }
            },
            {
                title: 'Step 2: Step-by-Step Transition',
                narration: 'Next, trace how each element updates cleanly as we move through the logic.',
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 220, w / 2, 290, '#94a3b8', 3);
                    drawRectBox(ctx, w / 2 - 190, 300, 380, 100, '#ea580c', '#ffffff', '2. Core Transition Step\nCompare, Update & Advance');
                }
            },
            {
                title: 'Step 3: Base Case & Final Result',
                narration: 'When the stopping condition is met, the final output is returned reliably.',
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 410, w / 2, 470, '#94a3b8', 3);
                    drawAnnotationBox(ctx, w / 2 - 250, 480, 500, 75, '#26890c', `3. Stopping Condition & Final Output (${topic})`);
                }
            }
        ];
    } else {
        // Domain-Neutral Concept Visual Flow for any subject
        return [
            {
                title: 'Step 1: Core Idea & Key Inputs',
                narration: `Let us start with the main building blocks behind ${topic}.`,
                draw: (ctx, w) => {
                    drawRectBox(ctx, w / 2 - 170, 120, 340, 90, '#1368ce', '#ffffff', `1. Core Concept\n${topic}`);
                }
            },
            {
                title: 'Step 2: How It Works',
                narration: `Now trace the key process or cause-and-effect relationship inside ${topic}.`,
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 220, w / 2, 290, '#94a3b8', 3);
                    drawRectBox(ctx, w / 2 - 190, 300, 380, 100, '#ea580c', '#ffffff', '2. Main Process & Relationships');
                }
            },
            {
                title: 'Step 3: Real-World Outcome & Takeaway',
                narration: `Finally, review the real outcome and main study takeaway for ${topic}.`,
                draw: (ctx, w) => {
                    drawArrow(ctx, w / 2, 410, w / 2, 470, '#94a3b8', 3);
                    drawAnnotationBox(ctx, w / 2 - 250, 480, 500, 75, '#26890c', `3. Key Outcome & Takeaway (${topic})`);
                }
            }
        ];
    }
}

// ── Canvas Drawing Helpers ──
function drawCircleNode(ctx, x, y, radius, text, color, label = '') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Node text
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);

    // Label under or above
    if (label) {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.fillText(label, x, y + radius + 18);
    }
    ctx.restore();
}

function drawRectBox(ctx, x, y, width, height, bgColor, textColor, text) {
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.1)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 16);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = textColor;
    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = text.split('\n');
    const startY = y + height / 2 - ((lines.length - 1) * 16) / 2;
    lines.forEach((l, i) => {
        ctx.fillText(l, x + width / 2, startY + i * 18);
    });
    ctx.restore();
}

function drawAnnotationBox(ctx, x, y, width, height, strokeColor, text) {
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = strokeColor;
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = text.split('\n');
    const startY = y + height / 2 - ((lines.length - 1) * 16) / 2;
    lines.forEach((l, i) => {
        ctx.fillText(l, x + width / 2, startY + i * 18);
    });
    ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, color, width = 3) {
    const headLength = 14;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLength * Math.cos(angle - Math.PI / 6), y2 - headLength * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLength * Math.cos(angle + Math.PI / 6), y2 - headLength * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

/**
 * WhiteboardStudio — Dedicated full-screen AI Teaching Whiteboard.
 * The AI agent teaches visual & mathematical concepts on a clean, empty canvas
 * with step-by-step illustrations, Web Speech narration, and full tactile teacher tools.
 */
export default function WhiteboardStudio() {
    const { id: sessionId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const topic = location.state?.topic || location.state?.session?.topic || 'Concept Study';
    const initialStage = location.state?.stage || null;

    const canvasRef = useRef(null);
    const strokesRef = useRef([]); // User manual drawings
    const redoStackRef = useRef([]);
    const [isDrawing, setIsDrawing] = useState(false);
    const [currentTool, setCurrentTool] = useState('pen'); // 'pen' | 'arrow' | 'rect' | 'circle' | 'eraser'
    const [selectedColor, setSelectedColor] = useState(KAHOOT_PALETTE[0].hex);
    const [strokeWidth, setStrokeWidth] = useState(4);
    const [startPos, setStartPos] = useState(null);

    // AI Teaching Animation State
    const script = useRef(getAiTeachingScript(topic)).current;
    const [currentStepIdx, setCurrentStepIdx] = useState(0);
    const [isAutoPlaying, setIsAutoPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(false);

    // Voice Narration
    const { speak, stop, isSpeaking } = useAiVoice('en');

    // Canvas sizing
    const resizeCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        redrawAll();
    }, [currentStepIdx]);

    useEffect(() => {
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        return () => window.removeEventListener('resize', resizeCanvas);
    }, [resizeCanvas]);

    // Redraw AI steps + manual user strokes
    const redrawAll = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;

        ctx.clearRect(0, 0, w, h);

        // Subtle background grid dots
        ctx.fillStyle = '#f1f5f9';
        for (let x = 20; x < w; x += 30) {
            for (let y = 20; y < h; y += 30) {
                ctx.beginPath();
                ctx.arc(x, y, 1.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Draw AI teaching steps up to current step
        for (let i = 0; i <= currentStepIdx && i < script.length; i++) {
            script[i].draw(ctx, w, h);
        }

        // Draw user manual strokes
        strokesRef.current.forEach(s => {
            if (s.tool === 'pen' || s.tool === 'eraser') {
                ctx.save();
                ctx.strokeStyle = s.tool === 'eraser' ? '#ffffff' : s.color;
                ctx.lineWidth = s.tool === 'eraser' ? s.width * 3 : s.width;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                s.points.forEach((pt, pIdx) => {
                    if (pIdx === 0) ctx.moveTo(pt.x, pt.y);
                    else ctx.lineTo(pt.x, pt.y);
                });
                ctx.stroke();
                ctx.restore();
            } else if (s.tool === 'arrow') {
                drawArrow(ctx, s.x1, s.y1, s.x2, s.y2, s.color, s.width);
            } else if (s.tool === 'rect') {
                ctx.save();
                ctx.strokeStyle = s.color;
                ctx.lineWidth = s.width;
                ctx.beginPath();
                ctx.roundRect(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.abs(s.x2 - s.x1), Math.abs(s.y2 - s.y1), 8);
                ctx.stroke();
                ctx.restore();
            } else if (s.tool === 'circle') {
                const rx = Math.abs(s.x2 - s.x1) / 2;
                const ry = Math.abs(s.y2 - s.y1) / 2;
                const cx = Math.min(s.x1, s.x2) + rx;
                const cy = Math.min(s.y1, s.y2) + ry;
                ctx.save();
                ctx.strokeStyle = s.color;
                ctx.lineWidth = s.width;
                ctx.beginPath();
                ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        });
    }, [currentStepIdx, script]);

    useEffect(() => {
        redrawAll();
    }, [currentStepIdx, redrawAll]);

    // Speak step narration on step change
    useEffect(() => {
        const step = script[currentStepIdx];
        if (step && !isMuted) {
            stop();
            const timer = setTimeout(() => {
                speak(step.narration);
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [currentStepIdx, isMuted, script, speak, stop]);

    // Auto-play timer
    useEffect(() => {
        if (!isAutoPlaying) return;
        const interval = setInterval(() => {
            setCurrentStepIdx(idx => {
                if (idx < script.length - 1) {
                    return idx + 1;
                } else {
                    setIsAutoPlaying(false);
                    return idx;
                }
            });
        }, 5500);

        return () => clearInterval(interval);
    }, [isAutoPlaying, script.length]);

    // ── Mouse & Touch Drawing Handlers ──
    const getPos = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    const handlePointerDown = (e) => {
        const pos = getPos(e);
        setIsDrawing(true);
        setStartPos(pos);

        if (currentTool === 'pen' || currentTool === 'eraser') {
            strokesRef.current.push({
                tool: currentTool,
                color: selectedColor,
                width: strokeWidth,
                points: [pos]
            });
            redoStackRef.current = [];
        }
    };

    const handlePointerMove = (e) => {
        if (!isDrawing) return;
        const pos = getPos(e);

        if (currentTool === 'pen' || currentTool === 'eraser') {
            const currentStroke = strokesRef.current[strokesRef.current.length - 1];
            if (currentStroke) {
                currentStroke.points.push(pos);
                redrawAll();
            }
        }
    };

    const handlePointerUp = (e) => {
        if (!isDrawing) return;
        setIsDrawing(false);
        const endPos = getPos(e);

        if (currentTool === 'arrow' || currentTool === 'rect' || currentTool === 'circle') {
            strokesRef.current.push({
                tool: currentTool,
                color: selectedColor,
                width: strokeWidth,
                x1: startPos.x,
                y1: startPos.y,
                x2: endPos.x,
                y2: endPos.y
            });
            redoStackRef.current = [];
            redrawAll();
        }
    };

    const handleUndo = () => {
        if (strokesRef.current.length > 0) {
            const popped = strokesRef.current.pop();
            redoStackRef.current.push(popped);
            redrawAll();
        }
    };

    const handleRedo = () => {
        if (redoStackRef.current.length > 0) {
            const restored = redoStackRef.current.pop();
            strokesRef.current.push(restored);
            redrawAll();
        }
    };

    const handleClearCanvas = () => {
        strokesRef.current = [];
        redoStackRef.current = [];
        redrawAll();
        edusyncToast.conceptMastered('Whiteboard annotations cleared.');
    };

    const handleDownloadSnapshot = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `${topic.replace(/[^a-zA-Z0-9]/g, '_')}_Whiteboard_Studio.png`;
        link.href = url;
        link.click();
        edusyncToast.conceptMastered('Whiteboard snapshot saved!');
    };

    const handleNextAiStep = () => {
        if (currentStepIdx < script.length - 1) {
            setCurrentStepIdx(idx => idx + 1);
        } else {
            setCurrentStepIdx(0);
        }
    };

    const handleBackToLecture = () => {
        stop();
        if (sessionId) {
            navigate(`/edusync/session/${sessionId}`);
        } else {
            navigate('/edusync');
        }
    };

    const currentStep = script[currentStepIdx] || script[0];

    return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans select-none overflow-hidden">

            {/* ── Top Bar (Kahoot 3D Chunky Header) ── */}
            <div className="bg-[#46178f] border-b-4 border-[#2c0e5a] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shadow-lg z-20">
                <div className="flex items-center gap-3">
                    <button
                        onClick={handleBackToLecture}
                        className="btn-kahoot-white p-2.5 flex items-center gap-1.5 text-xs"
                    >
                        <ArrowLeft size={16} />
                        <span className="hidden sm:inline">Back to Classroom</span>
                    </button>

                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-[#46178f] text-white shadow-xs">
                            <PenTool size={16} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm sm:text-base font-black text-white truncate max-w-xs">{topic}</h1>
                                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 text-white border border-white/30 px-2.5 py-0.5 rounded-full">
                                    AI Studio Whiteboard
                                </span>
                            </div>
                            <p className="text-[11px] text-purple-200 font-semibold hidden sm:block">Step-by-step visual demonstration on clean canvas</p>
                        </div>
                    </div>
                </div>

                {/* AI Progression Controls — Kahoot Chunky Buttons */}
                <div className="flex items-center gap-2">
                    {/* Voice Mute Toggle */}
                    <button
                        type="button"
                        onClick={() => { setIsMuted(m => !m); if (isSpeaking) stop(); }}
                        className={`p-2.5 ${isMuted ? 'btn-kahoot-white' : 'btn-kahoot-orange'}`}
                        title={isMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
                    >
                        {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>

                    {/* Auto-Play Toggle */}
                    <button
                        type="button"
                        onClick={() => setIsAutoPlaying(p => !p)}
                        className={`flex items-center gap-1.5 px-4 py-2 ${isAutoPlaying ? 'btn-kahoot-green' : 'btn-kahoot-white'}`}
                    >
                        {isAutoPlaying ? <Pause size={14} /> : <Play size={14} />}
                        <span className="hidden sm:inline">{isAutoPlaying ? 'Pause' : 'Auto-Play'}</span>
                    </button>

                    {/* AI Next Step Button — Kahoot Blue 3D */}
                    <button
                        type="button"
                        onClick={handleNextAiStep}
                        className="btn-edusync-gradient flex items-center gap-1.5 px-5 py-2.5 text-xs text-white"
                    >
                        <Sparkles size={14} />
                        <span>AI Next Step ({currentStepIdx + 1}/{script.length})</span>
                    </button>

                    {/* Download Image */}
                    <button
                        type="button"
                        onClick={handleDownloadSnapshot}
                        className="btn-kahoot-white p-2.5"
                        title="Download Whiteboard PNG"
                    >
                        <Download size={16} />
                    </button>

                    {/* Clear Annotations */}
                    <button
                        type="button"
                        onClick={handleClearCanvas}
                        className="btn-kahoot-red flex items-center gap-1 px-3.5 py-2 text-xs"
                        title="Clear all manual annotations"
                    >
                        <Trash2 size={14} />
                        <span className="hidden md:inline">Clear</span>
                    </button>
                </div>
            </div>

            {/* ── Main Canvas Viewport with Floating Tool Palette ── */}
            <div className="flex-1 relative bg-white overflow-hidden flex flex-col">

                {/* Floating Tactile Tool Palette (Kahoot Chunky Design) */}
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center gap-2 bg-white/95 backdrop-blur-md p-2.5 rounded-3xl border-2 border-slate-300 border-b-4 border-b-slate-400 shadow-xl">

                    {/* Tool Selectors */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                        {[
                            { id: 'pen', label: 'Pen', icon: PenTool },
                            { id: 'arrow', label: 'Arrow', icon: MoveRight },
                            { id: 'rect', label: 'Box', icon: Square },
                            { id: 'circle', label: 'Circle', icon: Circle },
                            { id: 'eraser', label: 'Eraser', icon: Eraser },
                        ].map((t) => {
                            const Icon = t.icon;
                            const isActive = currentTool === t.id;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setCurrentTool(t.id)}
                                    className={`p-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                                        isActive
                                            ? 'bg-[#ea580c] text-white shadow-sm'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                                    }`}
                                    title={t.label}
                                >
                                    <Icon size={15} />
                                </button>
                            );
                        })}
                    </div>

                    {/* Stroke Width Selector */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                        {STROKE_WIDTHS.map((sw) => (
                            <button
                                key={sw.width}
                                type="button"
                                onClick={() => setStrokeWidth(sw.width)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                                    strokeWidth === sw.width
                                        ? 'bg-white text-slate-900 font-bold'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {sw.label}
                            </button>
                        ))}
                    </div>

                    {/* Kahoot Color Palette */}
                    <div className="flex items-center gap-1.5 pl-1">
                        {KAHOOT_PALETTE.map((c) => (
                            <button
                                key={c.hex}
                                type="button"
                                onClick={() => setSelectedColor(c.hex)}
                                className={`w-6 h-6 rounded-full border-2 transition-all cursor-pointer ${
                                    selectedColor === c.hex ? 'scale-125 border-white shadow-md' : 'border-slate-700 hover:scale-110'
                                }`}
                                style={{ backgroundColor: c.hex }}
                                title={c.name}
                            />
                        ))}
                    </div>

                    {/* Undo / Redo */}
                    <div className="flex items-center gap-1 pl-1 border-l border-slate-200">
                        <button
                            type="button"
                            onClick={handleUndo}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Undo (Ctrl+Z)"
                        >
                            <RotateCcw size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={handleRedo}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Redo (Ctrl+Y)"
                        >
                            <RotateCw size={15} />
                        </button>
                    </div>
                </div>

                {/* The Clean Whiteboard Surface */}
                <canvas
                    ref={canvasRef}
                    onMouseDown={handlePointerDown}
                    onMouseMove={handlePointerMove}
                    onMouseUp={handlePointerUp}
                    onTouchStart={handlePointerDown}
                    onTouchMove={handlePointerMove}
                    onTouchEnd={handlePointerUp}
                    className="w-full h-full cursor-crosshair touch-none"
                />

                {/* Floating Bottom AI Caption Pill */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 max-w-2xl w-full px-4 z-10">
                    <motion.div
                        key={currentStepIdx}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white border-2 border-slate-200 border-b-6 border-b-slate-300 p-4 sm:p-5 rounded-3xl shadow-2xl flex items-start gap-3.5"
                    >
                        <div className="w-10 h-10 rounded-2xl bg-[#46178f] text-white flex items-center justify-center shrink-0 shadow-md border-b-4 border-[#2c0e5a]">
                            <Sparkles size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs sm:text-sm font-black text-[#46178f] uppercase tracking-wider">{currentStep.title}</h3>
                                <span className="text-[11px] font-black uppercase text-slate-700 bg-purple-50 border border-purple-200 px-3 py-1 rounded-full">
                                    Step {currentStepIdx + 1} of {script.length}
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-800 font-semibold leading-relaxed mt-1.5 select-text">
                                {currentStep.narration}
                            </p>
                        </div>
                    </motion.div>
                </div>
            </div>
        </div>
    );
}
