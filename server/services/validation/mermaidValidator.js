/**
 * server/services/validation/mermaidValidator.js
 * 
 * Server-Side Mermaid Syntax Validator & Self-Healing Sanitizer.
 * Prevents broken Mermaid diagrams from crashing the frontend renderer.
 * 
 * Supported Diagrams:
 *  - flowchart / graph (TD, LR, TB, RL)
 *  - sequenceDiagram
 *  - classDiagram
 *  - stateDiagram / stateDiagram-v2
 *  - erDiagram
 */

'use strict';

const SUPPORTED_DIAGRAM_TYPES = [
    'flowchart TD', 'flowchart LR', 'flowchart TB', 'flowchart RL',
    'graph TD', 'graph LR', 'graph TB', 'graph RL',
    'sequenceDiagram',
    'classDiagram',
    'stateDiagram-v2', 'stateDiagram',
    'erDiagram'
];

/**
 * Validates balance of brackets and quotes
 */
function checkBracketBalance(text) {
    const stack = [];
    const pairs = { ']': '[', '}': '{', ')': '(' };
    let inQuote = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === '"' && (i === 0 || text[i - 1] !== '\\')) {
            inQuote = !inQuote;
            continue;
        }
        if (inQuote) continue;

        if (char === '[' || char === '{' || char === '(') {
            stack.push(char);
        } else if (char === ']' || char === '}' || char === ')') {
            if (stack.length === 0 || stack[stack.length - 1] !== pairs[char]) {
                return false;
            }
            stack.pop();
        }
    }
    return stack.length === 0 && !inQuote;
}

/**
 * Auto-repairs broken Mermaid code
 */
function autoRepairMermaid(code) {
    if (!code || typeof code !== 'string') return '';

    let cleaned = code
        .replace(/```mermaid\s*/gi, '')
        .replace(/```\s*$/gi, '')
        .trim();

    // 1. Ensure valid header
    const hasHeader = SUPPORTED_DIAGRAM_TYPES.some(type => {
        const regex = new RegExp(`^${type.replace(/\s+/g, '\\s+')}`, 'im');
        return regex.test(cleaned);
    });

    if (!hasHeader) {
        cleaned = `graph TD\n${cleaned}`;
    }

    // 2. Fix broken trailing arrows or hanging connectors (e.g. "A --> " at end of line)
    cleaned = cleaned.replace(/(-->|->|==>|-\.->)\s*$/gm, '');

    // 3. Fix unclosed brackets line by line
    const lines = cleaned.split('\n').map(line => {
        let trimmed = line.trimEnd();
        // Count brackets
        const openSquare = (trimmed.match(/\[/g) || []).length;
        const closeSquare = (trimmed.match(/\]/g) || []).length;
        if (openSquare > closeSquare) {
            trimmed += ']'.repeat(openSquare - closeSquare);
        }

        const openRound = (trimmed.match(/\(/g) || []).length;
        const closeRound = (trimmed.match(/\)/g) || []).length;
        if (openRound > closeRound) {
            trimmed += ')'.repeat(openRound - closeRound);
        }

        const openCurly = (trimmed.match(/\{/g) || []).length;
        const closeCurly = (trimmed.match(/\}/g) || []).length;
        if (openCurly > closeCurly) {
            trimmed += '}'.repeat(openCurly - closeCurly);
        }

        return trimmed;
    });

    cleaned = lines.join('\n');
    return cleaned;
}

/**
 * Extracts node relationships into readable plain text fallback
 */
function extractTextFallback(code) {
    const lines = code.split('\n');
    const relations = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.includes('-->') || trimmed.includes('->')) {
            const sanitized = trimmed
                .replace(/[\[\]\(\)\{\}"]/g, '')
                .replace(/\s*(-->|->)\s*/g, ' -> ');
            relations.push(sanitized);
        }
    }

    if (relations.length > 0) {
        return `Concept Flow:\n${relations.map(r => `  • ${r}`).join('\n')}`;
    }
    return 'Concept Flow: Sequential component progression';
}

/**
 * Main validator & sanitizer function
 */
function validateAndSanitizeMermaid(rawCode) {
    if (!rawCode || typeof rawCode !== 'string' || rawCode.trim().length === 0) {
        return {
            isValid: false,
            code: '',
            fallbackText: 'No diagram provided',
            repaired: false,
            usedFallback: true
        };
    }

    // Attempt clean first
    const repaired = autoRepairMermaid(rawCode);
    const isBalanced = checkBracketBalance(repaired);
    const hasHeader = SUPPORTED_DIAGRAM_TYPES.some(type => {
        const regex = new RegExp(`^${type.replace(/\s+/g, '\\s+')}`, 'im');
        return regex.test(repaired);
    });

    if (isBalanced && hasHeader) {
        return {
            isValid: true,
            code: repaired,
            fallbackText: null,
            repaired: repaired.trim() !== rawCode.trim(),
            usedFallback: false
        };
    }

    // Irreparable -> Return structured text fallback
    return {
        isValid: false,
        code: null,
        fallbackText: extractTextFallback(rawCode),
        repaired: false,
        usedFallback: true
    };
}

module.exports = {
    SUPPORTED_DIAGRAM_TYPES,
    checkBracketBalance,
    autoRepairMermaid,
    extractTextFallback,
    validateAndSanitizeMermaid
};

