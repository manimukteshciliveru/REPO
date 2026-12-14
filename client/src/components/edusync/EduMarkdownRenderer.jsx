import React, { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import {
    ResponsiveContainer,
    LineChart,
    Line,
    BarChart,
    Bar,
    ScatterChart,
    Scatter,
    ComposedChart,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend
} from 'recharts';
import {
    Play,
    Pause,
    SkipBack,
    SkipForward,
    RotateCcw,
    BarChart3,
    Layers,
    Sparkles
} from 'lucide-react';
import DiagramViewer from './DiagramViewer';
import CodeSnippetViewer from './CodeSnippetViewer';

const DEFAULT_CHART_COLORS = ['#ea580c', '#0284c7', '#16a34a', '#9333ea', '#e11d48'];

function renderKatexHtml(expr = '', displayMode = false) {
    try {
        return katex.renderToString(String(expr || '').trim(), {
            displayMode,
            throwOnError: false,
            strict: false,
            output: 'html'
        });
    } catch (_) {
        return null;
    }
}

export function EduChartBlock({ spec, rawCode, isStreaming = false }) {
    const parsed = useMemo(() => {
        if (spec && typeof spec === 'object') return spec;
        if (!rawCode || typeof rawCode !== 'string') return null;
        try {
            return JSON.parse(rawCode.trim());
        } catch (_) {
            return null;
        }
    }, [spec, rawCode]);

    if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) {
        if (isStreaming) {
            return (
                <div className="my-4 rounded-xl border border-orange-200 bg-orange-50/60 p-4 text-xs font-bold text-orange-700 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 animate-pulse" />
                    Plotting interactive mathematical/data visualization...
                </div>
            );
        }
        return rawCode ? (
            <CodeSnippetViewer code={rawCode} language="json" title="Chart Data" />
        ) : null;
    }

    const chartType = String(parsed.type || 'line').toLowerCase();
    const xKey = parsed.xKey || Object.keys(parsed.data[0])[0] || 'x';
    const rawSeries = Array.isArray(parsed.series) && parsed.series.length > 0
        ? parsed.series
        : Object.keys(parsed.data[0])
            .filter(k => k !== xKey)
            .map((k, idx) => ({
                key: k,
                name: k,
                color: DEFAULT_CHART_COLORS[idx % DEFAULT_CHART_COLORS.length]
            }));

    const scatterNormalized = useMemo(() => {
        if (chartType !== 'scatter') return parsed.data;
        const firstSeriesKey = rawSeries[0]?.key || 'y';
        return parsed.data.map(pt => ({
            ...pt,
            [xKey]: Number(pt[xKey]),
            [firstSeriesKey]: Number(pt[firstSeriesKey])
        }));
    }, [chartType, parsed.data, rawSeries, xKey]);

    const renderSeries = () => {
        if (chartType === 'bar') {
            return rawSeries.map((s, idx) => (
                <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.name || s.key}
                    fill={s.color || DEFAULT_CHART_COLORS[idx % DEFAULT_CHART_COLORS.length]}
                    radius={[6, 6, 0, 0]}
                />
            ));
        }
        if (chartType === 'scatter') {
            return rawSeries.map((s, idx) => (
                <Scatter
                    key={s.key}
                    name={s.name || s.key}
                    data={parsed.data.map(pt => ({
                        ...pt,
                        [xKey]: Number(pt[xKey]),
                        [s.key]: Number(pt[s.key])
                    }))}
                    fill={s.color || DEFAULT_CHART_COLORS[idx % DEFAULT_CHART_COLORS.length]}
                />
            ));
        }
        if (chartType === 'composed') {
            return rawSeries.map((s, idx) => {
                const color = s.color || DEFAULT_CHART_COLORS[idx % DEFAULT_CHART_COLORS.length];
                const sType = String(s.type || (idx === 0 ? 'scatter' : 'line')).toLowerCase();
                if (sType === 'bar') {
                    return <Bar key={s.key} dataKey={s.key} name={s.name || s.key} fill={color} radius={[4, 4, 0, 0]} />;
                }
                if (sType === 'scatter') {
                    return <Scatter key={s.key} dataKey={s.key} name={s.name || s.key} fill={color} />;
                }
                return <Line key={s.key} type="monotone" dataKey={s.key} name={s.name || s.key} stroke={color} strokeWidth={2.5} dot={{ r: 3 }} />;
            });
        }
        return rawSeries.map((s, idx) => (
            <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name || s.key}
                stroke={s.color || DEFAULT_CHART_COLORS[idx % DEFAULT_CHART_COLORS.length]}
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
            />
        ));
    };

    const ChartComponent =
        chartType === 'bar' ? BarChart
            : chartType === 'scatter' ? ScatterChart
                : chartType === 'composed' ? ComposedChart
                    : LineChart;

    return (
        <div className="my-5 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-orange-600" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                        {parsed.title || 'Interactive Visualization'}
                    </span>
                </div>
                {(parsed.xLabel || parsed.yLabel) && (
                    <span className="text-[11px] font-semibold text-slate-500">
                        {parsed.yLabel || 'Y'} vs {parsed.xLabel || 'X'}
                    </span>
                )}
            </div>
            <div className="p-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <ChartComponent data={scatterNormalized} margin={{ top: 10, right: 20, left: 6, bottom: 18 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                            dataKey={xKey}
                            type={chartType === 'scatter' ? 'number' : 'category'}
                            tick={{ fontSize: 11, fill: '#475569' }}
                            label={parsed.xLabel ? { value: parsed.xLabel, position: 'insideBottom', offset: -10, fontSize: 11, fill: '#475569' } : undefined}
                        />
                        <YAxis
                            dataKey={chartType === 'scatter' ? rawSeries[0]?.key : undefined}
                            type="number"
                            tick={{ fontSize: 11, fill: '#475569' }}
                            label={parsed.yLabel ? { value: parsed.yLabel, angle: -90, position: 'insideLeft', fontSize: 11, fill: '#475569' } : undefined}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: '#ffffff',
                                borderColor: '#cbd5e1',
                                borderRadius: '10px',
                                fontSize: '12px'
                            }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                        {renderSeries()}
                    </ChartComponent>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

export function AlgoStepVisualizer({ spec, rawCode, isStreaming = false }) {
    const parsed = useMemo(() => {
        if (spec && typeof spec === 'object') return spec;
        if (!rawCode || typeof rawCode !== 'string') return null;
        try {
            return JSON.parse(rawCode.trim());
        } catch (_) {
            return null;
        }
    }, [spec, rawCode]);

    const steps = Array.isArray(parsed?.steps) ? parsed.steps : [];
    const [activeIdx, setActiveIdx] = useState(0);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        setActiveIdx(0);
        setPlaying(false);
    }, [rawCode, spec]);

    useEffect(() => {
        if (!playing || steps.length <= 1) return undefined;
        const timer = setInterval(() => {
            setActiveIdx(prev => {
                if (prev + 1 >= steps.length) {
                    setPlaying(false);
                    return prev;
                }
                return prev + 1;
            });
        }, 1250);
        return () => clearInterval(timer);
    }, [playing, steps.length]);

    if (!parsed || steps.length === 0) {
        if (isStreaming) {
            return (
                <div className="my-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs font-bold text-indigo-700 flex items-center gap-2">
                    <Layers className="w-4 h-4 animate-pulse" />
                    Constructing step-by-step execution trace...
                </div>
            );
        }
        return rawCode ? (
            <CodeSnippetViewer code={rawCode} language="json" title="Algorithm Trace" />
        ) : null;
    }

    const safeIdx = Math.min(activeIdx, Math.max(0, steps.length - 1));
    const current = steps[safeIdx] || {};
    const values = Array.isArray(current.values) ? current.values : [];
    const highlighted = new Set(Array.isArray(current.highlight) ? current.highlight : []);
    const visualKind = String(parsed.type || 'array').toLowerCase();

    return (
        <div className="my-5 rounded-2xl border border-indigo-200 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white shadow-md overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-300" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-200">
                        {parsed.title || 'Step-by-Step Execution Trace'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-200">
                        {visualKind.toUpperCase()} • Step {safeIdx + 1}/{steps.length}
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => { setPlaying(false); setActiveIdx(0); }}
                        title="Reset"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => { setPlaying(false); setActiveIdx(i => Math.max(0, i - 1)); }}
                        disabled={safeIdx === 0}
                        title="Previous Step"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-slate-200 transition-colors cursor-pointer"
                    >
                        <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if (safeIdx >= steps.length - 1) setActiveIdx(0);
                            setPlaying(p => !p);
                        }}
                        title={playing ? 'Pause' : 'Play Trace'}
                        className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {playing ? 'Pause' : 'Play'}
                    </button>
                    <button
                        type="button"
                        onClick={() => { setPlaying(false); setActiveIdx(i => Math.min(steps.length - 1, i + 1)); }}
                        disabled={safeIdx >= steps.length - 1}
                        title="Next Step"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-slate-200 transition-colors cursor-pointer"
                    >
                        <SkipForward className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            <div className="p-5">
                {current.label && (
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-3">
                        {current.label}
                    </div>
                )}

                <div className={`flex ${visualKind === 'stack' ? 'flex-col-reverse items-start' : 'flex-wrap items-center'} gap-2.5 mb-4`}>
                    {values.map((val, idx) => {
                        const isHi = highlighted.has(idx);
                        const labelText = typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val);
                        return (
                            <div
                                key={`${idx}-${labelText}`}
                                className={`min-w-[56px] px-3 py-2.5 rounded-xl border text-center transition-all ${
                                    isHi
                                        ? 'bg-orange-500/25 border-orange-400 text-orange-100 shadow-lg shadow-orange-500/15 scale-105'
                                        : 'bg-white/5 border-white/15 text-slate-100'
                                }`}
                            >
                                <div className="font-mono text-sm font-extrabold">{labelText}</div>
                                <div className="text-[10px] font-bold text-slate-400 mt-0.5">
                                    {visualKind === 'stack' ? `frame ${idx}` : `[${idx}]`}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {current.note && (
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 leading-relaxed">
                        <span className="font-bold text-indigo-300 mr-1.5">Trace Note:</span>
                        {current.note}
                    </div>
                )}
            </div>
        </div>
    );
}

function renderInlineNodes(text = '', keyPrefix = 'in') {
    const str = String(text || '');
    const tokens = [];
    // Matches display $$...$$, inline $...$ (non-space delimited, avoids simple prices like $50), `code`, **bold**, *italic*, [text](url)
    const pattern = /(\$\$[^$\n]+\$\$|\$(?!\s)(?:\\.|[^$\n\\]){1,120}(?<!\s)\$|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
    let lastIndex = 0;
    let match;
    let i = 0;

    while ((match = pattern.exec(str)) !== null) {
        if (match.index > lastIndex) {
            tokens.push(str.slice(lastIndex, match.index));
        }
        const m = match[0];
        const k = `${keyPrefix}-${i++}`;

        if (m.startsWith('$$') && m.endsWith('$$')) {
            const math = m.slice(2, -2);
            const html = renderKatexHtml(math, true);
            tokens.push(
                html
                    ? <span key={k} className="inline-block my-1 align-middle" dangerouslySetInnerHTML={{ __html: html }} />
                    : <code key={k} className="font-mono text-xs bg-slate-100 px-1 rounded">{math}</code>
            );
        } else if (m.startsWith('$') && m.endsWith('$')) {
            const inner = m.slice(1, -1);
            const looksLikePlainPrice = /^\d[\d,.]*(?:\s*(?:k|m|b|usd|inr|eur))?$/i.test(inner.trim());
            if (looksLikePlainPrice) {
                tokens.push(m);
            } else {
                const html = renderKatexHtml(inner, false);
                tokens.push(
                    html
                        ? <span key={k} className="inline-block align-middle mx-0.5" dangerouslySetInnerHTML={{ __html: html }} />
                        : <code key={k} className="font-mono text-xs bg-slate-100 px-1 rounded">{inner}</code>
                );
            }
        } else if (m.startsWith('`') && m.endsWith('`')) {
            tokens.push(
                <code key={k} className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[13px] text-rose-700">
                    {m.slice(1, -1)}
                </code>
            );
        } else if (m.startsWith('**') && m.endsWith('**')) {
            tokens.push(
                <strong key={k} className="font-extrabold text-slate-900">
                    {m.slice(2, -2)}
                </strong>
            );
        } else if (m.startsWith('*') && m.endsWith('*')) {
            tokens.push(
                <em key={k} className="italic text-slate-800">
                    {m.slice(1, -1)}
                </em>
            );
        } else if (m.startsWith('[')) {
            const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(m);
            if (linkMatch) {
                tokens.push(
                    <a
                        key={k}
                        href={linkMatch[2]}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-orange-700 underline decoration-orange-300 hover:text-orange-900 font-semibold"
                    >
                        {linkMatch[1]}
                    </a>
                );
            } else {
                tokens.push(m);
            }
        }

        lastIndex = pattern.lastIndex;
    }

    if (lastIndex < str.length) {
        tokens.push(str.slice(lastIndex));
    }
    return tokens;
}

function parseBlocks(markdownText = '') {
    const lines = String(markdownText || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // Fenced block: ```lang ... ```
        const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
        if (fenceMatch) {
            const lang = (fenceMatch[1] || 'text').toLowerCase();
            const codeLines = [];
            i += 1;
            let closed = false;
            while (i < lines.length) {
                if (lines[i].trim() === '```') {
                    closed = true;
                    i += 1;
                    break;
                }
                codeLines.push(lines[i]);
                i += 1;
            }
            blocks.push({ type: 'fence', lang, content: codeLines.join('\n'), closed });
            continue;
        }

        // Display math block: $$ ... $$
        if (trimmed.startsWith('$$')) {
            if (trimmed.length > 4 && trimmed.endsWith('$$')) {
                blocks.push({ type: 'math', content: trimmed.slice(2, -2).trim(), closed: true });
                i += 1;
                continue;
            }
            const mathLines = [];
            const firstRemainder = trimmed.slice(2).trim();
            if (firstRemainder) mathLines.push(firstRemainder);
            i += 1;
            let closed = false;
            while (i < lines.length) {
                const t = lines[i].trim();
                if (t.endsWith('$$')) {
                    const lastPart = t.slice(0, -2).trim();
                    if (lastPart) mathLines.push(lastPart);
                    closed = true;
                    i += 1;
                    break;
                }
                mathLines.push(lines[i]);
                i += 1;
            }
            blocks.push({ type: 'math', content: mathLines.join('\n'), closed });
            continue;
        }

        // Heading (# to ####)
        const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
        if (headingMatch) {
            blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
            i += 1;
            continue;
        }

        // Horizontal rule
        if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
            blocks.push({ type: 'hr' });
            i += 1;
            continue;
        }

        // Markdown Table (| col1 | col2 | followed by | --- | --- |)
        if (
            trimmed.startsWith('|') &&
            i + 1 < lines.length &&
            /^\|?[\s:-]+\|/.test(lines[i + 1].trim())
        ) {
            const parseRow = (rowStr) => rowStr
                .trim()
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map(cell => cell.trim());

            const headers = parseRow(lines[i]);
            i += 2; // skip header + separator
            const rows = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
                rows.push(parseRow(lines[i]));
                i += 1;
            }
            blocks.push({ type: 'table', headers, rows });
            continue;
        }

        // Blockquote
        if (trimmed.startsWith('>')) {
            const quoteLines = [];
            while (i < lines.length && lines[i].trim().startsWith('>')) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i += 1;
            }
            blocks.push({ type: 'quote', text: quoteLines.join(' ') });
            continue;
        }

        // Bullet or Numbered List
        const ulMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
        const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
        if (ulMatch || olMatch) {
            const ordered = Boolean(olMatch);
            const items = [];
            while (i < lines.length) {
                const t = lines[i].trim();
                const m = ordered ? /^\d+\.\s+(.+)$/.exec(t) : /^[-*•]\s+(.+)$/.exec(t);
                if (!m) break;
                items.push(m[1]);
                i += 1;
            }
            blocks.push({ type: 'list', ordered, items });
            continue;
        }

        // Paragraph
        const paraLines = [];
        while (i < lines.length) {
            const t = lines[i].trim();
            if (
                !t ||
                t.startsWith('```') ||
                t.startsWith('$$') ||
                /^(#{1,4})\s+/.test(t) ||
                t.startsWith('>') ||
                /^[-*•]\s+/.test(t) ||
                /^\d+\.\s+/.test(t) ||
                (t.startsWith('|') && i + 1 < lines.length && /^\|?[\s:-]+\|/.test(lines[i + 1].trim()))
            ) {
                break;
            }
            paraLines.push(t);
            i += 1;
        }
        blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }

    return blocks;
}

export default function EduMarkdownRenderer({ content = '', isStreaming = false, className = '' }) {
    const blocks = useMemo(() => parseBlocks(content), [content]);

    return (
        <div className={`space-y-3 text-slate-700 leading-relaxed ${className}`}>
            {blocks.map((block, idx) => {
                const key = `blk-${idx}`;

                if (block.type === 'heading') {
                    if (block.level === 1) {
                        return (
                            <h2 key={key} className="text-xl font-black text-slate-900 pt-2 pb-1 border-b border-slate-100">
                                {renderInlineNodes(block.text, key)}
                            </h2>
                        );
                    }
                    if (block.level === 2) {
                        return (
                            <h3 key={key} className="text-lg font-extrabold text-slate-900 pt-2">
                                {renderInlineNodes(block.text, key)}
                            </h3>
                        );
                    }
                    return (
                        <h4 key={key} className="text-base font-bold text-slate-800 pt-1">
                            {renderInlineNodes(block.text, key)}
                        </h4>
                    );
                }

                if (block.type === 'hr') {
                    return <hr key={key} className="border-slate-200 my-4" />;
                }

                if (block.type === 'quote') {
                    return (
                        <blockquote key={key} className="pl-4 py-2 border-l-4 border-orange-400 bg-orange-50/50 rounded-r-xl text-sm text-slate-700 italic">
                            {renderInlineNodes(block.text, key)}
                        </blockquote>
                    );
                }

                if (block.type === 'math') {
                    const html = renderKatexHtml(block.content, true);
                    return (
                        <div key={key} className="my-3 py-3 px-4 rounded-xl bg-slate-50 border border-slate-200 overflow-x-auto text-center">
                            {html ? (
                                <div dangerouslySetInnerHTML={{ __html: html }} />
                            ) : (
                                <code className="font-mono text-xs text-slate-800">{block.content}</code>
                            )}
                        </div>
                    );
                }

                if (block.type === 'table') {
                    return (
                        <div key={key} className="my-4 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                            <table className="w-full text-left border-collapse text-sm">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        {block.headers.map((h, hIdx) => (
                                            <th key={`${key}-h-${hIdx}`} className="px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                                                {renderInlineNodes(h, `${key}-th-${hIdx}`)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {block.rows.map((row, rIdx) => (
                                        <tr key={`${key}-r-${rIdx}`} className="hover:bg-orange-50/30">
                                            {block.headers.map((_, cIdx) => (
                                                <td key={`${key}-c-${rIdx}-${cIdx}`} className="px-4 py-2.5 text-slate-700 align-top">
                                                    {renderInlineNodes(row[cIdx] || '', `${key}-td-${rIdx}-${cIdx}`)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                }

                if (block.type === 'list') {
                    const ListTag = block.ordered ? 'ol' : 'ul';
                    return (
                        <ListTag
                            key={key}
                            className={`pl-6 space-y-1.5 text-[15px] ${block.ordered ? 'list-decimal' : 'list-disc'}`}
                        >
                            {block.items.map((item, itemIdx) => (
                                <li key={`${key}-li-${itemIdx}`} className="leading-relaxed">
                                    {renderInlineNodes(item, `${key}-li-${itemIdx}`)}
                                </li>
                            ))}
                        </ListTag>
                    );
                }

                if (block.type === 'fence') {
                    if (block.lang === 'educhart') {
                        return <EduChartBlock key={key} rawCode={block.content} isStreaming={isStreaming || !block.closed} />;
                    }
                    if (block.lang === 'edualgo') {
                        return <AlgoStepVisualizer key={key} rawCode={block.content} isStreaming={isStreaming || !block.closed} />;
                    }
                    if (block.lang === 'mermaid') {
                        if (!block.closed && isStreaming) {
                            return (
                                <div key={key} className="my-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-600 flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-orange-500 animate-pulse" />
                                    Rendering visual diagram...
                                </div>
                            );
                        }
                        return <DiagramViewer key={key} mermaidCode={block.content} />;
                    }
                    return (
                        <CodeSnippetViewer
                            key={key}
                            code={block.content}
                            language={block.lang || 'text'}
                            title={`${(block.lang || 'CODE').toUpperCase()} Snippet`}
                        />
                    );
                }

                return (
                    <p key={key} className="text-[15px] leading-relaxed text-slate-700">
                        {renderInlineNodes(block.text, key)}
                    </p>
                );
            })}
            {isStreaming && (
                <span className="inline-block w-2 h-4 ml-1 align-middle bg-orange-500 animate-pulse rounded-sm" />
            )}
        </div>
    );
}
