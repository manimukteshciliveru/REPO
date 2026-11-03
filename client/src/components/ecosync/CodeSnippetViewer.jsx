import { useState } from 'react';
import { Copy, Check, ChevronDown } from 'lucide-react';

const LANG_META = {
    cpp:        { label: 'C++',      icon: '⚙️', ext: 'cpp' },
    java:       { label: 'Java',     icon: '☕', ext: 'java' },
    python:     { label: 'Python',   icon: '🐍', ext: 'py' },
    javascript: { label: 'JS',       icon: '🟨', ext: 'js' },
    matlab:     { label: 'MATLAB',   icon: '📊', ext: 'm' },
};

/**
 * CodeSnippetViewer — Multi-language code viewer with syntax-highlighted tabs and copy.
 * Accepts `languages` as { cpp: "...", java: "...", python: "...", javascript: "...", matlab: "..." }
 * OR a single `code` string for single-language display.
 */
function CodeSnippetViewer({ languages = {}, code = '', language = 'cpp', title = '', className = '' }) {
    // Determine available tabs
    const tabs = Object.keys(languages).filter(k => languages[k] && LANG_META[k]);
    const singleMode = tabs.length === 0 && code;

    const [activeTab, setActiveTab] = useState(tabs[0] || language);
    const [copied, setCopied] = useState(false);

    const currentCode = singleMode ? code : (languages[activeTab] || '');

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(currentCode);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (_) {}
    };

    // Very lightweight syntax colorizer for display (no heavy dependency)
    function colorize(src, lang) {
        if (!src) return '';
        // Escape HTML
        let html = src
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        // Comments
        html = html.replace(/(\/\/[^\n]*)/g, '<span style="color:#64748b;font-style:italic">$1</span>');
        html = html.replace(/(#[^\n]*)/g, '<span style="color:#64748b;font-style:italic">$1</span>');
        html = html.replace(/(\/\*[\s\S]*?\*\/)/g, '<span style="color:#64748b;font-style:italic">$1</span>');
        // Strings
        html = html.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, '<span style="color:#86efac">$1</span>');
        // Keywords
        const keywords = /\b(int|float|double|char|bool|void|return|if|else|while|for|class|struct|public|private|protected|static|const|auto|new|delete|nullptr|null|true|false|this|import|from|def|print|self|function|let|const|var|async|await|extends|implements|interface|abstract|override|virtual)\b/g;
        html = html.replace(keywords, '<span style="color:#f472b6">$1</span>');
        // Types / classes
        html = html.replace(/\b([A-Z][a-zA-Z0-9_]*)\b/g, '<span style="color:#93c5fd">$1</span>');
        // Numbers
        html = html.replace(/\b(\d+\.?\d*)\b/g, '<span style="color:#fb923c">$1</span>');

        return html;
    }

    return (
        <div className={`rounded-xl border border-slate-700 bg-[#0a0f1a] overflow-hidden font-mono ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#0f172a] border-b border-slate-800">
                <div className="flex items-center gap-3">
                    {/* Traffic lights */}
                    <div className="flex gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-red-500 opacity-80" />
                        <div className="w-3 h-3 rounded-full bg-yellow-500 opacity-80" />
                        <div className="w-3 h-3 rounded-full bg-green-500 opacity-80" />
                    </div>
                    {title && <span className="text-xs text-slate-500">{title}</span>}
                </div>
                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-700 transition-all"
                >
                    {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                    {copied ? 'Copied!' : 'Copy'}
                </button>
            </div>

            {/* Language Tabs */}
            {!singleMode && tabs.length > 1 && (
                <div className="flex border-b border-slate-800 bg-[#0f172a] overflow-x-auto">
                    {tabs.map(lang => {
                        const meta = LANG_META[lang];
                        const isActive = activeTab === lang;
                        return (
                            <button
                                key={lang}
                                onClick={() => setActiveTab(lang)}
                                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-all whitespace-nowrap border-b-2 ${
                                    isActive
                                        ? 'border-orange-500 text-orange-400 bg-[#0a0f1a]'
                                        : 'border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/40'
                                }`}
                            >
                                <span>{meta.icon}</span>
                                <span>{meta.label}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Code Content */}
            <div className="overflow-auto" style={{ maxHeight: '500px' }}>
                <table className="w-full text-xs leading-relaxed">
                    <tbody>
                        {currentCode.split('\n').map((line, i) => (
                            <tr key={i} className="hover:bg-slate-800/30 transition-colors">
                                <td className="pl-4 pr-3 py-0.5 text-right text-slate-600 select-none w-10 border-r border-slate-800 bg-[#0a0f1a]">
                                    {i + 1}
                                </td>
                                <td className="pl-4 pr-4 py-0.5 whitespace-pre text-slate-300">
                                    <span
                                        dangerouslySetInnerHTML={{
                                            __html: colorize(line, singleMode ? language : activeTab)
                                        }}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Footer */}
            {!singleMode && (
                <div className="px-4 py-1.5 border-t border-slate-800 bg-[#0f172a] flex items-center justify-between">
                    <span className="text-xs text-slate-600">{currentCode.split('\n').length} lines</span>
                    <span className="text-xs text-slate-600">{LANG_META[activeTab]?.label} • .{LANG_META[activeTab]?.ext}</span>
                </div>
            )}
        </div>
    );
}

export default CodeSnippetViewer;

