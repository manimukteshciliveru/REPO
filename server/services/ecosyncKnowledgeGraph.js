/**
 * server/services/ecosyncKnowledgeGraph.js
 * 
 * Topological Concept Knowledge Graph & Prerequisite Interlinking Engine.
 * Features:
 *  - Prerequisite and downstream dependency topology
 *  - Automated Student Readiness & Weakness Forensics
 *  - Golden Invariant Rules & Cognitive Pitfalls
 *  - Dynamic graph resolution for any CS/Engineering topic
 */

'use strict';

const GRAPH_NODES = {
    // -------------------------------------------------------------
    // DATA STRUCTURES
    // -------------------------------------------------------------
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
        goldenRule: 'Never break a link before you have secured the next address, or the remainder of your list is lost to garbage collection / memory leaks.',
        commonMisconceptions: [
            'Assuming you can jump to the k-th node in O(1) like an array',
            'Reassigning head pointer without saving next pointer, losing the entire downstream chain',
            'Assuming reassigning a pointer variable alters the underlying node structure'
        ],
        anchorAdvice: 'Heads up: Linked List depends heavily on pointers. We will briefly anchor that foundation first before proceeding!'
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
        anchorAdvice: 'Think of a stack of dinner plates in a cafeteria: you can only push or pop the top plate.'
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
        goldenRule: 'First In, First Out (FIFO): Insertion always happens at the rear/tail, removal always at the front/head.',
        commonMisconceptions: [
            'Using a standard array for dequeue which causes an O(N) shift unless circular indexing is used'
        ],
        anchorAdvice: 'Visualize a movie theater ticket line: the first person in line gets tickets first.'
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
            'Assuming every binary tree is balanced; unbalanced trees degrade to O(N) linked lists'
        ],
        anchorAdvice: 'Ensure you understand recursion stack unwinding before diving into tree traversals.'
    },
    'graphs': {
        id: 'graphs',
        name: 'Graph Theory & Networks',
        category: 'Data Structures',
        aliases: ['graph', 'graphs', 'adjacency list', 'adjacency matrix', 'directed graph', 'dag'],
        prerequisites: [
            { id: 'trees', name: 'Trees & BST', reason: 'A tree is simply a minimally connected acyclic graph' },
            { id: 'queues', name: 'Queue', reason: 'Essential for Breadth-First Search (BFS)' },
            { id: 'stacks', name: 'Stack', reason: 'Essential for Depth-First Search (DFS)' }
        ],
        nextConcepts: ['dijkstra', 'topological_sort', 'minimum_spanning_tree', 'bellman_ford'],
        goldenRule: 'Unlike trees, graphs may contain cycles; a visited set is required to avoid infinite loops.',
        commonMisconceptions: [
            'Forgetting the visited hash set/array, resulting in stack overflow in cyclic graphs'
        ],
        anchorAdvice: 'Recall that every tree is a graph, but not every graph is a tree!'
    },

    // -------------------------------------------------------------
    // ALGORITHMS
    // -------------------------------------------------------------
    'binary_search': {
        id: 'binary_search',
        name: 'Binary Search & Monotonic Space',
        category: 'Algorithms',
        aliases: ['binary search', 'bs', 'bsearch', 'divide and conquer search', 'bisection'],
        prerequisites: [
            { id: 'arrays', name: 'Arrays & Contiguous Memory', reason: 'Requires O(1) random access' }
        ],
        nextConcepts: ['search_space_reduction', 'two_pointers', 'binary_search_on_answer'],
        goldenRule: 'Binary search requires a monotonically sorted search space or predicate to halve search boundaries safely.',
        commonMisconceptions: [
            'Writing mid = (low + high) / 2 which can trigger integer overflow in 32-bit systems (use low + (high - low) / 2)',
            'Off-by-one errors in while(low <= high) versus while(low < high)'
        ],
        anchorAdvice: 'Always verify whether the dataset is sorted; applying binary search to unsorted data is undefined.'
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
        goldenRule: 'Every recursive function MUST have a reachable base case that halts recursion before stack overflow occurs.',
        commonMisconceptions: [
            'Thinking recursive calls execute simultaneously rather than stacking and waiting to unwind',
            'Omitting the return statement in recursive helper branches'
        ],
        anchorAdvice: 'Visualize recursion as Russian nesting dolls: you open each one until you reach the solid base doll, then re-seal back up.'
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
        goldenRule: 'DP is applicable ONLY when a problem exhibits both Overlapping Subproblems and Optimal Substructure.',
        commonMisconceptions: [
            'Attempting DP when greedy choice is optimal or when subproblems are independent'
        ],
        anchorAdvice: 'Start with brute-force recursion, identify identical re-computed arguments, and cache them!'
    },

    // -------------------------------------------------------------
    // OBJECT ORIENTED PROGRAMMING (OOP)
    // -------------------------------------------------------------
    'virtual_functions': {
        id: 'virtual_functions',
        name: 'Virtual Functions & Runtime Polymorphism',
        category: 'Core OOP',
        aliases: ['virtual function', 'virtual functions', 'vtable', 'vptr', 'runtime polymorphism', 'dynamic binding', 'override'],
        prerequisites: [
            { id: 'pointers', name: 'Pointers & Memory Addresses', reason: 'VTable utilizes function pointers and VPtr' },
            { id: 'inheritance', name: 'Inheritance & Subclassing', reason: 'Polymorphism requires a base/derived hierarchy' }
        ],
        nextConcepts: ['abstract_classes', 'interfaces', 'dependency_injection', 'design_patterns'],
        goldenRule: 'A virtual function ensures the derived class implementation is invoked at runtime even through a base class pointer.',
        commonMisconceptions: [
            'Assuming non-virtual function calls use dynamic dispatch (they are resolved at compile time via static binding)',
            'Forgetting virtual destructors in base classes, leading to partial destruction and memory leaks'
        ],
        anchorAdvice: 'Heads up: Virtual functions rely on base pointers and the VTable. Ensure you understand pointer referencing first!'
    },
    'inheritance': {
        id: 'inheritance',
        name: 'Inheritance & Code Reusability',
        category: 'Core OOP',
        aliases: ['inheritance', 'subclass', 'base class', 'derived class', 'extends'],
        prerequisites: [
            { id: 'classes_objects', name: 'Classes & Objects', reason: 'Building blocks of OOP' }
        ],
        nextConcepts: ['virtual_functions', 'polymorphism', 'multiple_inheritance'],
        goldenRule: 'Inheritance establishes an "IS-A" relationship; favor composition ("HAS-A") when relationship is non-hierarchical.',
        commonMisconceptions: [
            'Using deep inheritance hierarchies when simple object composition would prevent tight coupling'
        ],
        anchorAdvice: 'Think of a Vehicle -> Car -> ElectricCar hierarchy: each child inherits the attributes of the parent.'
    }
};

class EcoSyncKnowledgeGraph {
    /**
     * Normalize query or topic string to clean canonical token
     */
    static normalizeTopic(topicStr = '') {
        if (!topicStr || typeof topicStr !== 'string') return '';
        let cleaned = topicStr.toLowerCase().trim()
            .replace(/[?!.,;:'"()]/g, '')
            .replace(/\s+/g, ' ');

        // Check aliases directly
        for (const [key, node] of Object.entries(GRAPH_NODES)) {
            if (node.aliases.some(alias => cleaned.includes(alias) || alias.includes(cleaned))) {
                return key;
            }
        }

        return cleaned;
    }

    /**
     * Retrieve node details from the graph or construct synthetic node
     */
    static getConceptDetails(topicStr = '') {
        const key = this.normalizeTopic(topicStr);
        if (GRAPH_NODES[key]) {
            return GRAPH_NODES[key];
        }

        // Return well-formed generic node
        const titleCase = (topicStr || 'Core Concept')
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');

        return {
            id: key || 'general_concept',
            name: titleCase,
            category: 'Computer Science & Software Engineering',
            aliases: [topicStr.toLowerCase()],
            prerequisites: [
                { id: 'foundations', name: 'Algorithmic Foundations', reason: 'Core problem-solving principles' }
            ],
            nextConcepts: ['Advanced Implementations', 'Real-world System Optimization'],
            goldenRule: `Ensure state invariants and boundary preconditions are strictly validated for ${titleCase}.`,
            commonMisconceptions: [
                `Overcomplicating the edge case boundary conditions of ${titleCase}`,
                'Neglecting space and time trade-offs during implementation'
            ],
            anchorAdvice: `Review foundational building blocks before tackling advanced nuances of ${titleCase}.`
        };
    }

    /**
     * Automated Student Readiness Check:
     * Compares student weaknesses & recorded misconceptions against concept prerequisites
     */
    static assessPrerequisites(topicStr = '', studentProfile = {}) {
        const concept = this.getConceptDetails(topicStr);
        const weaknesses = (studentProfile.weaknesses || []).map(w => w.toLowerCase());
        const profileMisconceptions = (studentProfile.misconceptions || []);

        const warnings = [];
        const prerequisitesStatus = [];
        let isReady = true;

        (concept.prerequisites || []).forEach(prereq => {
            const prereqKey = (prereq.id || '').toLowerCase();
            const prereqName = (prereq.name || '').toLowerCase();

            // Check if student has a recorded weakness in this prerequisite
            const isWeak = weaknesses.some(w => w.includes(prereqKey) || prereqName.includes(w));
            
            // Check if student has active misconceptions recorded in this prerequisite
            const hasMisconception = profileMisconceptions.some(m => 
                (m.topic || '').toLowerCase().includes(prereqKey) || 
                prereqName.includes((m.topic || '').toLowerCase())
            );

            if (isWeak || hasMisconception) {
                isReady = false;
                const warningMsg = `Heads up: "${concept.name}" depends heavily on "${prereq.name}". We noticed prior difficulty with this foundation. We will briefly anchor that foundation first before proceeding!`;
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
                    message: `Prerequisite verified: ${prereq.reason || 'Foundational clarity confirmed.'}`
                });
            }
        });

        // Downstream next concepts resolution
        const nextConcepts = (concept.nextConcepts || []).map(nextKey => {
            if (GRAPH_NODES[nextKey]) {
                return { id: nextKey, name: GRAPH_NODES[nextKey].name, category: GRAPH_NODES[nextKey].category };
            }
            return { id: nextKey, name: nextKey, category: 'Next Horizons' };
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

    /**
     * Get entire graph catalog for visual concept radar
     */
    static getAllConcepts() {
        return Object.values(GRAPH_NODES);
    }
}

module.exports = EcoSyncKnowledgeGraph;
