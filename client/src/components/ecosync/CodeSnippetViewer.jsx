import { useState } from 'react';
import { Copy, Check, ChevronDown } from 'lucide-react';

const LANG_META = {
    cpp:        { label: 'C++',      icon: 'C++', ext: 'cpp' },
    java:       { label: 'Java',     icon: 'Java', ext: 'java' },
    python:     { label: 'Python',   icon: 'Python', ext: 'py' },
    javascript: { label: 'JS',       icon: 'JS', ext: 'js' },
    matlab:     { label: 'MATLAB',   icon: 'MATLAB', ext: 'm' },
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

    // Robust single-pass tokenizer for syntax colorization (prevents nested regex attribute mangling)
    function colorize(src, lang) {
        if (!src) return '';

        const escapeHtml = (str) =>
            str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        // Single master regex matching: Comments, Strings, Keywords, Types/Classes, Numbers
        const tokenRegex = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(int|float|double|char|bool|void|return|if|else|while|for|class|struct|public|private|protected|static|const|auto|new|delete|nullptr|null|true|false|this|import|from|def|print|self|function|let|var|async|await|extends|implements|interface|abstract|override|virtual)\b|\b([A-Z][a-zA-Z0-9_]*)\b|\b(\d+\.?\d*)\b/g;

        let result = '';
        let lastIndex = 0;
        let match;

        while ((match = tokenRegex.exec(src)) !== null) {
            // Unmatched text between tokens
            if (match.index > lastIndex) {
                result += escapeHtml(src.slice(lastIndex, match.index));
            }

            const [full, comment, str, keyword, typeName, num] = match;

            if (comment) {
                result += `<span class="text-slate-500 italic">${escapeHtml(comment)}</span>`;
            } else if (str) {
                result += `<span class="text-emerald-300">${escapeHtml(str)}</span>`;
            } else if (keyword) {
                result += `<span class="text-pink-400 font-bold">${escapeHtml(keyword)}</span>`;
            } else if (typeName) {
                result += `<span class="text-sky-300 font-bold">${escapeHtml(typeName)}</span>`;
            } else if (num) {
                result += `<span class="text-amber-400 font-bold">${escapeHtml(num)}</span>`;
            }

            lastIndex = tokenRegex.lastIndex;
        }

        if (lastIndex < src.length) {
            result += escapeHtml(src.slice(lastIndex));
        }

        return result;
    }

    return (
        <div className={`rounded-2xl border-2 border-slate-700/80 bg-slate-950 overflow-hidden font-mono shadow-md ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800">
                <div className="flex items-center gap-3">
                    {/* Traffic lights */}
                    <div className="flex gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-red-500 opacity-80" />
                        <div className="w-2.5 h-2.5 rounded-full bg-yellow-500 opacity-80" />
                        <div className="w-2.5 h-2.5 rounded-full bg-green-500 opacity-80" />
                    </div>
                    {title && <span className="text-xs text-slate-400 font-semibold">{title}</span>}
                </div>
                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 transition-all cursor-pointer"
                >
                    {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    <span>{copied ? 'Copied!' : 'Copy Code'}</span>
                </button>
            </div>

            {/* Language Tabs */}
            {!singleMode && tabs.length > 1 && (
                <div className="flex border-b border-slate-800 bg-slate-900/80 overflow-x-auto">
                    {tabs.map(lang => {
                        const meta = LANG_META[lang];
                        const isActive = activeTab === lang;
                        return (
                            <button
                                key={lang}
                                onClick={() => setActiveTab(lang)}
                                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap border-b-2 cursor-pointer ${
                                    isActive
                                        ? 'border-[#ea580c] text-orange-400 bg-slate-950'
                                        : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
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
            <div className="overflow-auto bg-slate-950" style={{ maxHeight: '480px' }}>
                <table className="w-full text-xs leading-relaxed">
                    <tbody>
                        {currentCode.split('\n').map((line, i) => (
                            <tr key={i} className="hover:bg-slate-900/60 transition-colors">
                                <td className="pl-4 pr-3 py-0.5 text-right text-slate-600 select-none w-10 border-r border-slate-800/80 bg-slate-950/80 font-semibold">
                                    {i + 1}
                                </td>
                                <td className="pl-4 pr-4 py-0.5 whitespace-pre text-slate-300 font-medium">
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
                <div className="px-4 py-2 border-t border-slate-800 bg-slate-900 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                    <span>{currentCode.split('\n').length} lines</span>
                    <span className="text-orange-400 font-bold">{LANG_META[activeTab]?.label} (.{LANG_META[activeTab]?.ext})</span>
                </div>
            )}
        </div>
    );
}

export default CodeSnippetViewer;
