/**
 * server/services/edusyncDomainProfile.js
 *
 * Domain & Pedagogical Modality Classifier for EduSync.
 * Determines whether a topic/material should emphasize:
 *  - Labeled Diagrams + Note Points (e.g., Anatomy/Heart, Biology, Science, History)
 *  - Code Snippets + Execution Logic (e.g., Pure Coding, Recursion, Loops, SQL)
 *  - Both Diagrams & Code (e.g., Trees, Graphs, Linked Lists, Neural Networks, System Architecture)
 */

'use strict';

const DOMAIN_RULES = [
    {
        category: 'anatomy_biology',
        label: 'Biology, Anatomy & Medicine',
        includeCode: false,
        includeDiagram: true,
        includeTrace: false,
        includeComplexity: false,
        triggers: [
            'heart', 'cardiac', 'aorta', 'ventricle', 'atrium', 'circulatory', 'blood',
            'lung', 'lungs', 'respiratory', 'brain', 'nervous', 'kidney', 'nephron', 'liver',
            'stomach', 'digestive', 'cell', 'mitochondria', 'nucleus', 'dna', 'rna',
            'photosynthesis', 'chloroplast', 'plant', 'anatomy', 'organ', 'tissue', 'enzyme',
            'protein', 'immune', 'vaccine', 'bacteria', 'virus', 'mitosis', 'meiosis',
            'genetics', 'evolution', 'ecosystem', 'biology', 'botany', 'zoology', 'skeleton'
        ]
    },
    {
        category: 'science_humanities',
        label: 'Science, Math & Humanities',
        includeCode: false,
        includeDiagram: true,
        includeTrace: false,
        includeComplexity: false,
        triggers: [
            'physics', 'chemistry', 'reaction', 'periodic table', 'atom', 'molecule',
            'thermodynamics', 'gravity', 'newton', 'optics', 'lens', 'electricity', 'magnet',
            'calculus', 'derivative', 'integral', 'probability', 'statistics', 'trigonometry',
            'history', 'war', 'civilization', 'constitution', 'economics', 'supply', 'demand',
            'inflation', 'gdp', 'geography', 'climate', 'plate tectonics', 'finance',
            'accounting', 'marketing', 'management', 'law', 'psychology', 'sociology'
        ]
    },
    {
        category: 'visual_cs_architecture',
        label: 'Data Structures & System Architecture',
        includeCode: true,
        includeDiagram: true,
        includeTrace: true,
        includeComplexity: true,
        triggers: [
            'tree', 'trees', 'binary tree', 'bst', 'avl', 'red black', 'trie', 'heap',
            'graph', 'graphs', 'bfs', 'dfs', 'dijkstra', 'topological', 'spanning tree',
            'linked list', 'linked lists', 'singly', 'doubly', 'stack', 'queue', 'deque',
            'cnn', 'convolutional', 'neural', 'deep learning', 'transformer', 'attention',
            'architecture', 'system design', 'microservice', 'operating system', 'process',
            'thread', 'deadlock', 'mutex', 'semaphore', 'scheduling', 'virtual memory',
            'paging', 'network', 'tcp', 'udp', 'osi', 'dns', 'compiler', 'automata',
            'finite state', 'state machine', 'pipeline', 'b-tree', 'btree', 'cache'
        ]
    },
    {
        category: 'database',
        label: 'Databases & SQL',
        includeCode: true,
        includeDiagram: true,
        includeTrace: false,
        includeComplexity: false,
        triggers: [
            'sql', 'database', 'dbms', 'query', 'postgres', 'mysql', 'mongodb', 'mongo',
            'crud', 'schema', 'join', 'joins', 'normalization', '1nf', '2nf', '3nf', 'bcnf',
            'acid', 'transaction', 'index', 'indexing', 'primary key', 'foreign key'
        ]
    },
    {
        category: 'web_development',
        label: 'Web Engineering & APIs',
        includeCode: true,
        includeDiagram: true,
        includeTrace: false,
        includeComplexity: false,
        triggers: [
            'web', 'react', 'html', 'css', 'frontend', 'backend', 'node', 'express',
            'api', 'http', 'https', 'rest', 'graphql', 'websocket', 'socket', 'jwt',
            'authentication', 'dom', 'browser', 'redux', 'hook', 'router'
        ]
    },
    {
        category: 'data_ai',
        label: 'Data Science & Machine Learning',
        includeCode: true,
        includeDiagram: true,
        includeTrace: true,
        includeComplexity: false,
        triggers: [
            'machine learning', 'supervised', 'unsupervised', 'regression', 'classification',
            'clustering', 'kmeans', 'random forest', 'svm', 'gradient descent', 'backprop',
            'pandas', 'numpy', 'matplotlib', 'nlp', 'llm', 'rag', 'embedding', 'vector'
        ]
    },
    {
        category: 'pure_coding',
        label: 'Programming & Algorithmic Logic',
        includeCode: true,
        includeDiagram: false,
        includeTrace: true,
        includeComplexity: true,
        triggers: [
            'recursion', 'recursive', 'factorial', 'fibonacci', 'backtracking',
            'loop', 'loops', 'for loop', 'while loop', 'pointer', 'pointers', 'dereference',
            'array', 'arrays', 'string', 'strings', 'binary search', 'sorting', 'quicksort',
            'mergesort', 'dynamic programming', 'memoization', 'tabulation', 'greedy',
            'two pointers', 'sliding window', 'hash table', 'hashmap', 'hashing',
            'virtual function', 'polymorphism', 'inheritance', 'oop', 'encapsulation',
            'abstraction', 'interface', 'async', 'await', 'promise', 'closure',
            'c++', 'cpp', 'java', 'python', 'javascript', 'typescript', 'golang', 'coding',
            'syntax', 'variable', 'function', 'algorithm', 'big o', 'time complexity'
        ]
    }
];

function containsCodeArtifacts(text = '') {
    if (!text) return false;
    return /\b(def\s+\w+|function\s+\w+|public\s+class|class\s+\w+\s*\{|#include\s*<|console\.log|System\.out|SELECT\s+.+\s+FROM|int\s+main\s*\()\b/i.test(text);
}

/**
 * Classifies topic + student material into deterministic UI/prompt directives.
 */
function classifyDomainProfile(topic = '', materialText = '') {
    const combined = `${topic || ''} ${(materialText || '').slice(0, 1500)}`.toLowerCase();
    const topicLower = (topic || '').toLowerCase();

    // Check most specific match on topic first, then combined text
    let matched = null;
    for (const rule of DOMAIN_RULES) {
        if (rule.triggers.some(tr => topicLower.includes(tr))) {
            matched = { ...rule };
            break;
        }
    }
    if (!matched) {
        for (const rule of DOMAIN_RULES) {
            if (rule.triggers.some(tr => combined.includes(tr))) {
                matched = { ...rule };
                break;
            }
        }
    }

    if (!matched) {
        const hasCode = containsCodeArtifacts(materialText);
        matched = hasCode
            ? {
                category: 'pure_coding',
                label: 'Programming & Logic',
                includeCode: true,
                includeDiagram: false,
                includeTrace: true,
                includeComplexity: true
            }
            : {
                category: 'general_concept',
                label: 'Structured Concept Study',
                includeCode: false,
                includeDiagram: true,
                includeTrace: false,
                includeComplexity: false
            };
    }

    // Honor explicit user intent keywords (e.g., "with diagram", "with code", "code only")
    if (/\b(diagram|flowchart|labeled|label|visual|schematic|structure)\b/.test(topicLower)) {
        matched.includeDiagram = true;
    }
    if (/\b(code|snippet|program|implement|c\+\+|java|python|javascript|sql)\b/.test(topicLower)) {
        matched.includeCode = true;
    }
    if (/\b(without diagram|no diagram|code only)\b/.test(topicLower)) {
        matched.includeDiagram = false;
    }
    if (/\b(without code|no code|theory only)\b/.test(topicLower)) {
        matched.includeCode = false;
    }

    return {
        category: matched.category,
        label: matched.label,
        includeCode: Boolean(matched.includeCode),
        includeDiagram: Boolean(matched.includeDiagram),
        includeTrace: Boolean(matched.includeTrace),
        includeComplexity: Boolean(matched.includeComplexity)
    };
}

module.exports = {
    DOMAIN_RULES,
    classifyDomainProfile
};
