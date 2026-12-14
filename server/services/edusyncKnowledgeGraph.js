/**
 * server/services/edusyncKnowledgeGraph.js
 *
 * Topological Concept Knowledge Graph & Prerequisite Interlinking Engine for EduSync.
 * Supports CS concepts plus dynamic non-CS subjects (Biology/Anatomy, Sciences, Humanities).
 */

'use strict';

const { classifyDomainProfile } = require('./edusyncDomainProfile');

const GRAPH_NODES = {
    'pointers': {
        id: 'pointers',
        name: 'Pointers & Memory Addresses',
        category: 'Foundations',
        aliases: ['pointer', 'memory address', 'dereferencing', 'reference', 'pointers'],
        prerequisites: [
            { id: 'variables', name: 'Variables & Data Types', reason: 'Must understand how values are stored in memory bytes' }
        ],
        nextConcepts: ['linked_lists', 'dynamic_memory', 'trees', 'graphs'],
        goldenRule: 'A pointer does NOT store data; it stores the memory address of where data lives.',
        commonMisconceptions: [
            'Confusing the pointer variable with the value stored at the address it points to',
            'Assuming reassigning a local pointer variable alters the original caller memory'
        ],
        anchorAdvice: 'Ensure you are comfortable with address-of (&) and dereference (*) operators before manipulating dynamic nodes.'
    },
    'arrays': {
        id: 'arrays',
        name: 'Arrays & Contiguous Memory',
        category: 'Data Structures',
        aliases: ['array', 'arrays', 'static array', 'dynamic array', 'vector'],
        prerequisites: [
            { id: 'variables', name: 'Variables & Data Types', reason: 'Elements are stored consecutively' }
        ],
        nextConcepts: ['binary_search', 'strings', 'two_pointers', 'sliding_window', 'matrices'],
        goldenRule: 'Arrays guarantee O(1) random memory access because address = base_address + index * element_size.',
        commonMisconceptions: [
            'Assuming arrays dynamically resize for free without allocation and copy overhead',
            'Confusing 0-based indexing with 1-based cardinal counts'
        ],
        anchorAdvice: 'Remember that inserting in the middle requires shifting all subsequent elements O(N).'
    },
    'linked_lists': {
        id: 'linked_lists',
        name: 'Linked Lists (Singly & Doubly)',
        category: 'Data Structures',
        aliases: ['linked list', 'linked lists', 'singly linked list', 'doubly linked list', 'linkedlist', 'll'],
        prerequisites: [
            { id: 'pointers', name: 'Pointers & Memory Addresses', reason: 'Linked lists rely entirely on pointer connectivity between non-contiguous heap nodes' },
            { id: 'structs', name: 'Structs / Classes', reason: 'Nodes bundle data and next pointer together' }
        ],
        nextConcepts: ['stacks', 'queues', 'trees', 'skip_lists', 'graph_adjacency_lists'],
        goldenRule: 'Never break a link before you have secured the next address, or the remainder of your list is lost.',
        commonMisconceptions: [
            'Assuming you can jump to the k-th node in O(1) like an array',
            'Reassigning head pointer without saving next pointer, losing the entire downstream chain',
            'Assuming reassigning a pointer variable alters the underlying node structure'
        ],
        anchorAdvice: 'Ensure you are clear on pointers linking one node to the next before modifying list chains.'
    },
    'stacks': {
        id: 'stacks',
        name: 'Stack (LIFO)',
        category: 'Data Structures',
        aliases: ['stack', 'stacks', 'lifo', 'call stack'],
        prerequisites: [
            { id: 'arrays', name: 'Arrays', reason: 'Array-backed stacks' },
            { id: 'linked_lists', name: 'Linked Lists', reason: 'Pointer-backed dynamic stacks' }
        ],
        nextConcepts: ['recursion', 'monotonic_stack', 'dfs', 'expression_parsing'],
        goldenRule: 'Last In, First Out (LIFO): The element placed on top is always the first one popped.',
        commonMisconceptions: [
            'Accessing internal stack elements without popping',
            'Not checking for Stack Underflow when popping an empty stack'
        ],
        anchorAdvice: 'Think of a stack of dinner plates: you can only push or pop the top plate.'
    },
    'queues': {
        id: 'queues',
        name: 'Queue (FIFO & Deque)',
        category: 'Data Structures',
        aliases: ['queue', 'queues', 'fifo', 'deque', 'circular queue'],
        prerequisites: [
            { id: 'arrays', name: 'Arrays', reason: 'Circular buffer queue implementation' },
            { id: 'linked_lists', name: 'Linked Lists', reason: 'Head/tail pointer queue' }
        ],
        nextConcepts: ['bfs', 'priority_queue', 'task_scheduling'],
        goldenRule: 'First In, First Out (FIFO): Insertion always happens at the rear/tail, removal at the front/head.',
        commonMisconceptions: [
            'Using a standard array for dequeue which causes an O(N) shift unless circular indexing is used'
        ],
        anchorAdvice: 'Visualize a ticket line: the first person in line gets served first.'
    },
    'trees': {
        id: 'trees',
        name: 'Trees & Binary Search Trees (BST)',
        category: 'Data Structures',
        aliases: ['tree', 'trees', 'binary tree', 'bst', 'binary search tree', 'avl', 'red black tree'],
        prerequisites: [
            { id: 'pointers', name: 'Pointers & Memory Addresses', reason: 'Tree nodes maintain left and right pointers' },
            { id: 'recursion', name: 'Recursion', reason: 'Tree traversals are inherently recursive' }
        ],
        nextConcepts: ['heaps', 'trie', 'segment_trees', 'graphs'],
        goldenRule: 'In a BST: All left subtree values < node value < all right subtree values.',
        commonMisconceptions: [
            'Checking only immediate child nodes instead of the entire subtree range invariant',
            'Assuming every binary tree is balanced; unbalanced trees degrade to O(N)'
        ],
        anchorAdvice: 'Understand recursion unwinding clearly before diving into tree traversals.'
    },
    'graphs': {
        id: 'graphs',
        name: 'Graph Theory & Networks',
        category: 'Data Structures',
        aliases: ['graph', 'graphs', 'adjacency list', 'adjacency matrix', 'directed graph', 'dag'],
        prerequisites: [
            { id: 'trees', name: 'Trees & BST', reason: 'A tree is a minimally connected acyclic graph' },
            { id: 'queues', name: 'Queue', reason: 'Essential for Breadth-First Search (BFS)' },
            { id: 'stacks', name: 'Stack', reason: 'Essential for Depth-First Search (DFS)' }
        ],
        nextConcepts: ['dijkstra', 'topological_sort', 'minimum_spanning_tree', 'bellman_ford'],
        goldenRule: 'Unlike trees, graphs may contain cycles; a visited set is required to avoid infinite loops.',
        commonMisconceptions: [
            'Forgetting the visited hash set/array, causing infinite recursion in cyclic graphs'
        ],
        anchorAdvice: 'Recall that every tree is a graph, but not every graph is a tree.'
    },
    'binary_search': {
        id: 'binary_search',
        name: 'Binary Search & Monotonic Space',
        category: 'Algorithms',
        aliases: ['binary search', 'bsearch', 'divide and conquer search', 'bisection'],
        prerequisites: [
            { id: 'arrays', name: 'Arrays & Contiguous Memory', reason: 'Requires O(1) random access' }
        ],
        nextConcepts: ['search_space_reduction', 'two_pointers', 'binary_search_on_answer'],
        goldenRule: 'Binary search requires a monotonically sorted search space or predicate to halve boundaries safely.',
        commonMisconceptions: [
            'Writing mid = (low + high) / 2 which can overflow 32-bit integers',
            'Off-by-one errors in while(low <= high) versus while(low < high)'
        ],
        anchorAdvice: 'Always verify the search space is ordered or monotonic first.'
    },
    'recursion': {
        id: 'recursion',
        name: 'Recursion & Call Stacks',
        category: 'Algorithms',
        aliases: ['recursion', 'recursive', 'base case', 'call stack', 'backtracking'],
        prerequisites: [
            { id: 'stacks', name: 'Stack (LIFO)', reason: 'Program execution utilizes the OS runtime call stack' }
        ],
        nextConcepts: ['trees', 'dynamic_programming', 'divide_and_conquer', 'backtracking'],
        goldenRule: 'Every recursive function MUST have a reachable base case before stack overflow occurs.',
        commonMisconceptions: [
            'Thinking recursive calls execute simultaneously rather than stacking and unwinding',
            'Omitting the return statement in recursive helper branches'
        ],
        anchorAdvice: 'Visualize opening Russian nesting dolls until hitting the smallest solid base doll.'
    },
    'dynamic_programming': {
        id: 'dynamic_programming',
        name: 'Dynamic Programming (Memoization & Tabulation)',
        category: 'Algorithms',
        aliases: ['dp', 'dynamic programming', 'memoization', 'tabulation', 'optimal substructure'],
        prerequisites: [
            { id: 'recursion', name: 'Recursion & Call Stacks', reason: 'Top-down DP memoizes recursive states' },
            { id: 'arrays', name: 'Arrays', reason: 'Tabulation stores table transitions' }
        ],
        nextConcepts: ['knapsack', 'longest_common_subsequence', 'bitmask_dp'],
        goldenRule: 'DP applies ONLY when a problem has Overlapping Subproblems and Optimal Substructure.',
        commonMisconceptions: [
            'Attempting DP when a greedy choice suffices or subproblems do not overlap'
        ],
        anchorAdvice: 'Start with recursive subproblems, identify repeated states, and cache them.'
    },
    'virtual_functions': {
        id: 'virtual_functions',
        name: 'Virtual Functions & Runtime Polymorphism',
        category: 'Core OOP',
        aliases: ['virtual function', 'virtual functions', 'vtable', 'vptr', 'runtime polymorphism', 'dynamic binding'],
        prerequisites: [
            { id: 'pointers', name: 'Pointers & Memory Addresses', reason: 'VTable utilizes function pointers' },
            { id: 'inheritance', name: 'Inheritance & Subclassing', reason: 'Polymorphism uses base/derived hierarchy' }
        ],
        nextConcepts: ['abstract_classes', 'interfaces', 'dependency_injection', 'design_patterns'],
        goldenRule: 'A virtual function ensures the derived class implementation runs via a base class pointer.',
        commonMisconceptions: [
            'Assuming non-virtual functions use dynamic dispatch',
            'Forgetting virtual destructors in base classes'
        ],
        anchorAdvice: 'Review base/derived inheritance and pointers first.'
    },
    'inheritance': {
        id: 'inheritance',
        name: 'Inheritance & Code Reusability',
        category: 'Core OOP',
        aliases: ['inheritance', 'subclass', 'base class', 'derived class', 'extends'],
        prerequisites: [
            { id: 'classes_objects', name: 'Classes & Objects', reason: 'Building blocks of OOP' }
        ],
        nextConcepts: ['virtual_functions', 'polymorphism', 'composition'],
        goldenRule: 'Inheritance models an "IS-A" relationship; favor composition ("HAS-A") when non-hierarchical.',
        commonMisconceptions: [
            'Using deep inheritance hierarchies where composition would avoid tight coupling'
        ],
        anchorAdvice: 'Think of Vehicle -> Car -> ElectricCar sharing core traits.'
    },
    'human_heart': {
        id: 'human_heart',
        name: 'Human Heart & Double Circulation',
        category: 'Biology & Anatomy',
        aliases: ['heart', 'human heart', 'cardiac cycle', 'circulatory system', 'blood circulation'],
        prerequisites: [
            { id: 'blood_vessels', name: 'Arteries, Veins & Capillaries', reason: 'Understanding vessels carrying oxygenated vs deoxygenated blood' },
            { id: 'gas_exchange', name: 'Lung Gas Exchange (Alveoli)', reason: 'Why deoxygenated blood goes to lungs before the body' }
        ],
        nextConcepts: ['Cardiac Conduction (SA Node & ECG)', 'Blood Pressure Regulation', 'Respiratory System'],
        goldenRule: 'Arteries always carry blood AWAY from the heart; Veins always carry blood TOWARD the heart — oxygen level is a separate rule!',
        commonMisconceptions: [
            'Assuming all arteries carry oxygenated blood (Pulmonary Artery carries deoxygenated blood to the lungs)',
            'Assuming both ventricles have equal wall thickness (Left Ventricle is ~3x thicker to pump body-wide)'
        ],
        anchorAdvice: 'Remember RIGHT side = Deoxygenated blood to Lungs; LEFT side = Oxygenated blood to Body.'
    }
};

class EduSyncKnowledgeGraph {
    static normalizeTopic(topicStr = '') {
        if (!topicStr || typeof topicStr !== 'string') return '';
        const cleaned = topicStr.toLowerCase().trim()
            .replace(/[?!.,;:'"()]/g, '')
            .replace(/\s+/g, ' ');

        for (const [key, node] of Object.entries(GRAPH_NODES)) {
            if (node.aliases.some(alias => cleaned.includes(alias) || alias.includes(cleaned))) {
                return key;
            }
        }
        return cleaned;
    }

    static getConceptDetails(topicStr = '') {
        const key = this.normalizeTopic(topicStr);
        if (GRAPH_NODES[key]) {
            return GRAPH_NODES[key];
        }

        const profile = classifyDomainProfile(topicStr);
        const titleCase = (topicStr || 'Core Concept')
            .split(' ')
            .filter(Boolean)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');

        if (!profile.includeCode) {
            return {
                id: key || 'general_concept',
                name: titleCase,
                category: profile.label,
                aliases: [topicStr.toLowerCase()],
                prerequisites: [
                    { id: 'core_terms', name: `Core Terms & Structure of ${titleCase}`, reason: 'Helps anchor every step and diagram clearly' }
                ],
                nextConcepts: [`Applications of ${titleCase}`, `Case Studies in ${titleCase}`],
                goldenRule: `Focus on how each component of ${titleCase} connects to its overall purpose rather than memorizing isolated facts.`,
                commonMisconceptions: [
                    `Confusing cause and effect or reversing sequence direction in ${titleCase}`,
                    `Memorizing labels without understanding how parts interact`
                ],
                anchorAdvice: `Start with a visual overview of the main parts of ${titleCase} before tracing the detailed process.`
            };
        }

        return {
            id: key || 'general_concept',
            name: titleCase,
            category: profile.label,
            aliases: [topicStr.toLowerCase()],
            prerequisites: [
                { id: 'foundations', name: 'Core Logic & Foundations', reason: 'Core problem-solving principles' }
            ],
            nextConcepts: ['Applied Practice', 'Edge-Case Mastery'],
            goldenRule: `Verify inputs, invariants, and termination conditions before writing logic for ${titleCase}.`,
            commonMisconceptions: [
                `Overlooking edge-case boundaries in ${titleCase}`,
                'Jumping to syntax without tracing how state changes step by step'
            ],
            anchorAdvice: `Trace a small 3-element input by hand before scaling ${titleCase}.`
        };
    }

    static assessPrerequisites(topicStr = '', studentProfile = {}) {
        const concept = this.getConceptDetails(topicStr);
        const weaknesses = (studentProfile.weaknesses || []).map(w => String(w).toLowerCase());
        const profileMisconceptions = studentProfile.misconceptions || [];

        const warnings = [];
        const prerequisitesStatus = [];
        let isReady = true;

        (concept.prerequisites || []).forEach(prereq => {
            const prereqKey = (prereq.id || '').toLowerCase();
            const prereqName = (prereq.name || '').toLowerCase();

            const isWeak = weaknesses.some(w => w.includes(prereqKey) || prereqName.includes(w));
            const hasMisconception = profileMisconceptions.some(m =>
                (m.topic || '').toLowerCase().includes(prereqKey) ||
                prereqName.includes((m.topic || '').toLowerCase())
            );

            if (isWeak || hasMisconception) {
                isReady = false;
                const warningMsg = `Heads up: "${concept.name}" builds on "${prereq.name}". Let's quickly reinforce that foundation first.`;
                warnings.push(warningMsg);
                prerequisitesStatus.push({
                    id: prereq.id,
                    name: prereq.name,
                    status: 'anchor_needed',
                    message: warningMsg
                });
            } else {
                prerequisitesStatus.push({
                    id: prereq.id,
                    name: prereq.name,
                    status: 'ready',
                    message: `Foundation check: ${prereq.reason || 'Ready to explore.'}`
                });
            }
        });

        const nextConcepts = (concept.nextConcepts || []).map(nextKey => {
            if (GRAPH_NODES[nextKey]) {
                return { id: nextKey, name: GRAPH_NODES[nextKey].name, category: GRAPH_NODES[nextKey].category };
            }
            return { id: nextKey, name: nextKey, category: 'Next Topics' };
        });

        return {
            isReady,
            warnings,
            prerequisitesStatus,
            currentConcept: {
                id: concept.id,
                name: concept.name,
                category: concept.category,
                goldenRule: concept.goldenRule
            },
            nextConcepts,
            commonMisconceptions: concept.commonMisconceptions || []
        };
    }

    static async getCurriculumForTopic(topicStr = 'Computer Science') {
        const EduSyncCurriculumTemplates = require('./edusyncCurriculumTemplates');
        return EduSyncCurriculumTemplates.getCurriculum(topicStr);
    }

    static getAllConcepts() {
        return Object.values(GRAPH_NODES);
    }
}

module.exports = EduSyncKnowledgeGraph;
