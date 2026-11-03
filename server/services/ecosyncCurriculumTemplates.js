/**
 * server/services/ecosyncCurriculumTemplates.js
 * 
 * Master Curated Templates & Pedagogical Blueprints for EduSync / EcoSync.
 * Implements the 10-Stage Universal Learning Pipeline:
 *  1. fundamentals : W3Schools syntax blueprints & parameter tables
 *  2. intuition    : GeeksforGeeks state dry-run trace table & invariants
 *  3. analogy      : Feynman physical real-world analogy & 1-to-1 concept mapping
 *  4. visual       : Interactive Mermaid SVG state machine / memory layout
 *  5. examples     : 5 graduated problems (Basic -> Hard)
 *  6. complexity   : Big-O time and space complexity matrix
 *  7. code         : Production multi-language code (C++, Java, Python, JS, MATLAB)
 *  8. mistakes     : Failure lab with ❌ Wrong vs ✔️ Right code blocks
 *  9. practice     : 5 interactive MCQs with Misconception Diagnostic mappings
 *  10. summary     : Mastery map, 5 Golden Rules & Cheat Sheet
 */

'use strict';

const CURATED_TEMPLATES = {
    'linked_lists': {
        topic: 'Linked Lists (Singly & Doubly)',
        stages: [
            {
                id: 'fundamentals',
                stageNumber: 1,
                title: 'Core Concept & Syntax Blueprint',
                pedagogy: 'W3Schools Standard',
                voiceNarration: 'Welcome to Linked Lists. Unlike arrays which demand continuous memory, a linked list is a linear collection of data nodes linked together through memory addresses. Let us inspect the syntax blueprint and node anatomy.',
                content: {
                    blueprint: 'struct Node {\n    int data;           // The payload value\n    Node* next;         // Address pointer to the successor node in heap\n};',
                    parameters: [
                        { name: 'data', type: 'DataType (e.g. int, T)', purpose: 'Holds the actual payload value of the node' },
                        { name: 'next', type: 'Node* / Pointer', purpose: 'Stores memory address of the next contiguous or non-contiguous heap node' }
                    ],
                    preconditions: [
                        'Memory must be allocated on the heap (via malloc in C, new in C++, or object references in Java/Python)',
                        'The terminal node in the chain MUST point to NULL / nullptr / None to prevent segmentation faults'
                    ],
                    lineByLineExplanation: [
                        { line: 'int data;', explanation: 'Allocates standard sizeof(int) bytes to store the payload.' },
                        { line: 'Node* next;', explanation: 'A self-referential pointer storing the 64-bit virtual memory address of the successor.' }
                    ]
                }
            },
            {
                id: 'intuition',
                stageNumber: 2,
                title: 'Mental Blueprint & State Dry-Run',
                pedagogy: 'GeeksforGeeks Standard',
                voiceNarration: 'Now, let us examine the runtime dry run. When inserting a node at the head, how do pointers mutate without dropping references? Here is the exact trace table.',
                content: {
                    invariant: 'Invariant: The chain from head to tail must remain uninterrupted; head never points to dangling uninitialized memory.',
                    traceTable: {
                        headers: ['Step', 'Action', 'Head Address', 'New Node Address', 'NewNode->Next', 'Chain State'],
                        rows: [
                            ['0', 'Initial State', '0x1000 (Val: 20)', '-', '-', '[20] -> [30] -> NULL'],
                            ['1', 'Allocate NewNode(10)', '0x1000', '0x2000 (Val: 10)', 'NULL', '[10] (Isolated)'],
                            ['2', 'NewNode->next = head', '0x1000', '0x2000', '0x1000', '[10] -> [20] -> [30] -> NULL'],
                            ['3', 'head = NewNode', '0x2000', '0x2000', '0x1000', '[10] -> [20] -> [30] -> NULL (Complete)']
                        ]
                    },
                    stateVariables: [
                        { name: 'head', description: 'Points to the entry doorway of the data structure' },
                        { name: 'curr / temp', description: 'Iterator pointer used for traversal without losing the head' }
                    ]
                }
            },
            {
                id: 'analogy',
                stageNumber: 3,
                title: 'The Feynman Physical Bridge',
                pedagogy: 'Feynman Technique',
                voiceNarration: 'Imagine a physical scavenger hunt. In an array, all items sit in numbered lockers side by side. In a linked list, each person hands you a sticky note with a clue directing you to the address of the next person. That is the essence of a linked list.',
                content: {
                    analogyTitle: 'The Treasure Hunt Sticky-Note Chain',
                    analogyDescription: 'In an array, 10 friends sit in adjacent cinema seats 1 through 10. If someone new wants seat 1, all 10 friends must shift over one seat! In a Linked List, friends are scattered across the city in different coffee shops. Friend A holds a scrap of paper reading "Friend B is at Cafe 42". To find B, you simply read the address on A\'s paper. Inserting someone requires only handing out one new scrap of paper!',
                    conceptMappingTable: [
                        { realWorld: 'Friend holding a message', csConcept: 'Node Data Payload' },
                        { realWorld: 'Address slip pointing to next cafe', csConcept: 'Next Pointer (*next)' },
                        { realWorld: 'Your starting cafe location', csConcept: 'Head Pointer (*head)' },
                        { realWorld: 'The last friend whose slip says "Finished"', csConcept: 'NULL / nullptr Sentinel' },
                        { realWorld: 'Inserting a person into the hunt', csConcept: 'O(1) Head Pointer Rewiring' }
                    ]
                }
            },
            {
                id: 'visual',
                stageNumber: 4,
                title: 'Visual Architecture & State Machine',
                pedagogy: 'Mermaid Interactive Layout',
                voiceNarration: 'Observe this memory architecture diagram. Notice how non-contiguous memory blocks are bound together strictly through unidirectional address links.',
                content: {
                    diagramType: 'mermaid',
                    mermaidCode: `graph LR
    subgraph Memory Heap
        H["Head Pointer: 0x1000"] --> N1
        N1["Node 1\\nData: 10\\nAddr: 0x1000\\nNext: 0x2040"] -->|Points to 0x2040| N2["Node 2\\nData: 25\\nAddr: 0x2040\\nNext: 0x3090"]
        N2 -->|Points to 0x3090| N3["Node 3\\nData: 40\\nAddr: 0x3090\\nNext: NULL"]
        N3 --> NULL["NULL Sentinel (End of Chain)"]
    end
    style H fill:#f97316,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style N1 fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff
    style N2 fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff
    style N3 fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff
    style NULL fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#ffffff`,
                    caption: 'Dynamic Memory Layout: Nodes reside at arbitrary heap addresses and form a contiguous logical sequence through pointers.'
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Worked Proof (5 Graduated Problems)',
                pedagogy: 'Tiered Mastery (Basic to Hard)',
                voiceNarration: 'Let us step through 5 graduated proofs, from basic node traversal to detecting cycles using Floyd\'s Tortoise and Hare algorithm.',
                content: {
                    problems: [
                        {
                            level: 'Level 1: Basic',
                            title: 'Traverse and Print Nodes',
                            problem: 'Given the head of a linked list, visit each node and print its data without mutating the structure.',
                            solution: 'Initialize curr = head. While curr != NULL, print curr->data, then advance curr = curr->next.',
                            explanation: 'Runs in O(N) time with O(1) auxiliary space. The curr pointer protects the head from being lost.'
                        },
                        {
                            level: 'Level 2: Easy',
                            title: 'Insert at Beginning (Prepend)',
                            problem: 'Insert a new node with value X as the new first element in O(1) time.',
                            solution: 'newNode->next = head; head = newNode;',
                            explanation: 'Order matters! If you set head = newNode first, you erase access to the rest of the list.'
                        },
                        {
                            level: 'Level 3: Medium',
                            title: 'Reverse a Singly Linked List',
                            problem: 'Reverse the direction of all pointers in-place so the tail becomes the new head.',
                            solution: 'Use 3 pointers: prev = NULL, curr = head, nextNode = NULL. In loop: nextNode = curr->next; curr->next = prev; prev = curr; curr = nextNode. Return prev.',
                            explanation: 'Flips each link backwards while preserving the traversal forward in O(N) time and O(1) space.'
                        },
                        {
                            level: 'Level 4: Medium-Hard',
                            title: 'Detect Cycle (Floyd\'s Cycle Finding)',
                            problem: 'Determine if a linked list contains an infinite cycle without using extra memory.',
                            solution: 'Use slow and fast pointers. slow advances by 1 step, fast by 2 steps. If slow == fast, a cycle exists. If fast reaches NULL, no cycle exists.',
                            explanation: 'In each step of the cycle, relative distance decreases by 1 node, guaranteeing intersection within O(N) steps.'
                        },
                        {
                            level: 'Level 5: Hard',
                            title: 'Merge K Sorted Lists',
                            problem: 'Merge K sorted linked lists into one sorted list in O(N log K) time.',
                            solution: 'Insert all K list heads into a Min-Heap (priority queue). Repeatedly extract the minimum node, link it to output, and push its next node into the heap.',
                            explanation: 'The min-heap of size K guarantees extraction of the next global minimum in O(log K) steps.'
                        }
                    ]
                }
            },
            {
                id: 'complexity',
                stageNumber: 6,
                title: 'Deep Mechanics & Complexity Matrix',
                pedagogy: 'GeeksforGeeks Formal Analysis',
                voiceNarration: 'Here is the formal algorithmic complexity matrix. Notice how linked lists beat arrays at insertions, but lose at random access.',
                content: {
                    matrix: [
                        { operation: 'Access / Search (k-th element)', best: 'O(1) [Head]', average: 'O(N)', worst: 'O(N)', space: 'O(1)' },
                        { operation: 'Insertion at Head', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Insertion at Tail (with tail ptr)', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Deletion at Head', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Deletion at Arbitrary Node (given ptr)', best: 'O(1) [if doubly]', average: 'O(N) [singly search]', worst: 'O(N)', space: 'O(1)' }
                    ],
                    analysisText: 'Memory overhead: For an array of 32-bit integers, memory utilization is 4 bytes per item. For a 64-bit linked list, each node requires 4 bytes (data) + 4 bytes (padding) + 8 bytes (next pointer) = 16 bytes. Trade-off: flexibility of dynamic sizing vs 4x pointer memory overhead and CPU cache misses.'
                }
            },
            {
                id: 'code',
                stageNumber: 7,
                title: 'Production Multi-Language Code',
                pedagogy: 'Runnable Polyglot Standards',
                voiceNarration: 'Let us examine clean, production-grade implementations of a Singly Linked List across C++, Java, Python, JavaScript, and MATLAB.',
                content: {
                    languages: {
                        cpp: `// C++20 Clean Singly Linked List Implementation
#include <iostream>

struct Node {
    int data;
    Node* next;
    explicit Node(int val) : data(val), next(nullptr) {}
};

class LinkedList {
private:
    Node* head;

public:
    LinkedList() : head(nullptr) {}

    // Prepend O(1)
    void insertAtHead(int val) {
        Node* newNode = new Node(val);
        newNode->next = head;
        head = newNode;
    }

    // Traversal O(N)
    void display() const {
        Node* curr = head;
        while (curr != nullptr) {
            std::cout << curr->data << " -> ";
            curr = curr->next;
        }
        std::cout << "NULL\\n";
    }

    // Clean memory in destructor
    ~LinkedList() {
        Node* curr = head;
        while (curr != nullptr) {
            Node* temp = curr->next;
            delete curr;
            curr = temp;
        }
    }
};

int main() {
    LinkedList list;
    list.insertAtHead(30);
    list.insertAtHead(20);
    list.insertAtHead(10);
    list.display(); // Output: 10 -> 20 -> 30 -> NULL
    return 0;
}`,
                        java: `// Java 17 Production Singly Linked List
public class SinglyLinkedList {
    static class Node {
        int data;
        Node next;
        Node(int data) {
            this.data = data;
            this.next = null;
        }
    }

    private Node head = null;

    public void insertAtHead(int val) {
        Node newNode = new Node(val);
        newNode.next = head;
        head = newNode;
    }

    public void printList() {
        Node curr = head;
        while (curr != null) {
            System.out.print(curr.data + " -> ");
            curr = curr.next;
        }
        System.out.println("null");
    }

    public static void main(String[] args) {
        SinglyLinkedList list = new SinglyLinkedList();
        list.insertAtHead(30);
        list.insertAtHead(20);
        list.insertAtHead(10);
        list.printList();
    }
}`,
                        python: `# Python 3 Type-Annotated Singly Linked List
from typing import Optional

class Node:
    def __init__(self, data: int) -> None:
        self.data: int = data
        self.next: Optional['Node'] = None

class LinkedList:
    def __init__(self) -> None:
        self.head: Optional[Node] = None

    def insert_at_head(self, val: int) -> None:
        new_node = Node(val)
        new_node.next = self.head
        self.head = new_node

    def display(self) -> None:
        curr = self.head
        chain = []
        while curr:
            chain.append(str(curr.data))
            curr = curr.next
        chain.append("None")
        print(" -> ".join(chain))

if __name__ == "__main__":
    ll = LinkedList()
    ll.insert_at_head(30)
    ll.insert_at_head(20)
    ll.insert_at_head(10)
    ll.display() # 10 -> 20 -> 30 -> None`,
                        javascript: `// Modern ES6+ Singly Linked List
class Node {
    constructor(data) {
        this.data = data;
        this.next = null;
    }
}

class LinkedList {
    constructor() {
        this.head = null;
    }

    insertAtHead(val) {
        const newNode = new Node(val);
        newNode.next = this.head;
        this.head = newNode;
    }

    display() {
        let curr = this.head;
        const out = [];
        while (curr) {
            out.push(curr.data);
            curr = curr.next;
        }
        out.push('null');
        console.log(out.join(' -> '));
    }
}

const list = new LinkedList();
list.insertAtHead(30);
list.insertAtHead(20);
list.insertAtHead(10);
list.display();`,
                        matlab: `% MATLAB Linked List using Handle Class
classdef ListNode < handle
    properties
        Data
        Next = ListNode.empty()
    end
    methods
        function obj = ListNode(val)
            if nargin > 0
                obj.Data = val;
            end
        end
    end
end`
                    }
                }
            },
            {
                id: 'mistakes',
                stageNumber: 8,
                title: 'Failure Lab & Common Gotchas',
                pedagogy: 'Mistake Forensics & Anti-Patterns',
                voiceNarration: 'Pay careful attention here. These two classic mistakes cause 90 percent of runtime crashes and memory leaks in linked list implementations.',
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Losing the Downstream Chain (Premature Head Reassignment)',
                            wrongCode: '// ❌ WRONG: Head reassigned before preserving next!\nhead = newNode;\nnewNode->next = head; // Creates an infinite cycle to itself, rest of list is lost!',
                            rightCode: '// ✔️ CORRECT: Stitch the successor first\nnewNode->next = head;\nhead = newNode;',
                            consequence: 'Memory leak: The entire existing chain becomes unreachable in memory heap, and newNode loops onto itself.',
                            preventionTip: 'Golden Rule: Always connect the new node\'s next pointer before updating the head pointer!'
                        },
                        {
                            mistakeTitle: 'Dereferencing NULL in Traversal Condition',
                            wrongCode: '// ❌ WRONG: Crash if list is empty or reaches tail\nwhile (curr->next != NULL) {\n    curr = curr->next;\n}',
                            rightCode: '// ✔️ CORRECT: Guard the current node pointer\nwhile (curr != NULL) {\n    // process curr->data safely\n    curr = curr->next;\n}',
                            consequence: 'Segmentation Fault / NullPointerException if the list contains 0 nodes (head is NULL).',
                            preventionTip: 'Always check "curr != NULL" before attempting "curr->next" access.'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 9,
                title: 'Checkpoint Arena (5 Interactive MCQs)',
                pedagogy: 'Misconception Diagnostic Evaluation',
                voiceNarration: 'Time to test your intuition. Select an answer for each question. If you make a mistake, our AI diagnostic engine will explain the exact cognitive trap.',
                content: {
                    questions: [
                        {
                            id: 'q1',
                            question: 'What is the worst-case time complexity to access the k-th node in a singly linked list with N elements?',
                            options: ['O(1)', 'O(log N)', 'O(k) which is O(N)', 'O(N^2)'],
                            correctIndex: 2,
                            explanation: 'Unlike arrays with contiguous memory and pointer arithmetic, a linked list must sequentially follow pointers from head through k nodes, taking O(k) ~ O(N) operations.',
                            misconceptionMap: {
                                0: 'Assuming linked lists have random-access indexing like arrays',
                                1: 'Confusing linked lists with binary search trees'
                            }
                        },
                        {
                            id: 'q2',
                            question: 'What happens when executing "newNode->next = head; head = newNode;" on an empty list (where head is NULL)?',
                            options: ['Segmentation fault because head is NULL', 'Correctly inserts newNode with its next pointing to NULL and becomes the head', 'Infinite recursion', 'Heap corruption'],
                            correctIndex: 1,
                            explanation: 'newNode->next becomes NULL (the current value of head), and head is updated to newNode. It safely handles empty lists without special conditional branches!',
                            misconceptionMap: {
                                0: 'Assuming setting a pointer to NULL crashes the program (dereferencing NULL crashes; assigning NULL is completely valid)'
                            }
                        },
                        {
                            id: 'q3',
                            question: 'Why does an array offer faster iteration over elements compared to a linked list of identical size?',
                            options: ['Arrays use less electrical power', 'Spatial locality of reference enables CPU cache lines to prefetch contiguous memory', 'Pointers in linked lists take 0 bytes', 'Linked list nodes are always stored in ROM'],
                            correctIndex: 1,
                            explanation: 'Because array elements are stored in adjacent memory, the CPU hardware prefetcher loads an entire cache line at once. Linked list nodes reside at scattered heap addresses, resulting in frequent CPU cache misses.',
                            misconceptionMap: {
                                2: 'Believing pointers carry zero memory overhead'
                            }
                        },
                        {
                            id: 'q4',
                            question: 'In Floyd\'s cycle detection algorithm, if a cycle of length C exists, why must the fast pointer (speed 2) meet the slow pointer (speed 1)?',
                            options: ['Because fast pointer skips the cycle', 'The relative distance between them decreases by 1 node on every single step', 'They both stop at the tail', 'The cycle reverses direction'],
                            correctIndex: 1,
                            explanation: 'With each tick, fast advances 2 steps and slow advances 1 step. Relative velocity is (2 - 1) = 1 node per iteration, mathematically guaranteeing distance modulo C reduces to 0.',
                            misconceptionMap: {
                                0: 'Thinking fast pointer can hop over slow pointer indefinitely without landing on the exact same node'
                            }
                        },
                        {
                            id: 'q5',
                            question: 'What is the primary disadvantage of a Doubly Linked List over a Singly Linked List?',
                            options: ['Cannot traverse backwards', 'Additional memory overhead of storing two pointer addresses per node (prev and next)', 'Cannot insert at the head', 'Cannot be implemented in C++'],
                            correctIndex: 1,
                            explanation: 'Each node must store both a *next and a *prev pointer, doubling pointer memory consumption (16 bytes of pointer overhead per node on a 64-bit architecture).',
                            misconceptionMap: {
                                0: 'Believing doubly linked lists cannot traverse backwards (that is their exact advantage!)'
                            }
                        }
                    ]
                }
            },
            {
                id: 'summary',
                stageNumber: 10,
                title: 'Mastery Map & Cheat Sheet',
                pedagogy: '5 Golden Rules & Next Steps',
                voiceNarration: 'Outstanding work. You have mastered Linked Lists. Keep these 5 Golden Rules engraved in your memory as you advance to Stacks and Queues.',
                content: {
                    goldenRules: [
                        'Rule 1: Always stitch the new node’s next pointer before updating the head pointer.',
                        'Rule 2: Never advance curr->next without first verifying that curr is not NULL.',
                        'Rule 3: In languages with manual memory (C/C++), deallocate nodes sequentially using a temp pointer to avoid memory leaks.',
                        'Rule 4: Use a Dummy (Sentinel) Node to eliminate edge case branching when handling head removals or mergers.',
                        'Rule 5: For cycle detection and midpoint finding, Floyd’s Two-Pointer technique (Slow & Fast) delivers optimal O(N) time and O(1) space.'
                    ],
                    cheatSheet: [
                        { property: 'Head Insertion', cost: 'O(1) Time | O(1) Space' },
                        { property: 'Head Deletion', cost: 'O(1) Time | O(1) Space' },
                        { property: 'Search / Access', cost: 'O(N) Time | O(1) Space' },
                        { property: 'Cache Efficiency', cost: 'Poor (Frequent Cache Misses)' },
                        { property: 'Memory Overhead', cost: '1 pointer (Singly) / 2 pointers (Doubly) per payload' }
                    ],
                    nextTopicsToExplore: ['Stacks (LIFO)', 'Queues & Deques (FIFO)', 'Binary Trees & BST Traversals']
                }
            }
        ]
    },

    'binary_search': {
        topic: 'Binary Search & Monotonic Space',
        stages: [
            {
                id: 'fundamentals',
                stageNumber: 1,
                title: 'Core Concept & Syntax Blueprint',
                pedagogy: 'W3Schools Standard',
                voiceNarration: 'Welcome to Binary Search. Binary search is an optimal divide-and-conquer search algorithm that eliminates half of the remaining search space on every comparison. Let us review the blueprint and preconditions.',
                content: {
                    blueprint: 'int binarySearch(const std::vector<int>& arr, int target) {\n    int low = 0;\n    int high = static_cast<int>(arr.size()) - 1;\n    while (low <= high) {\n        int mid = low + (high - low) / 2; // Prevents 32-bit overflow\n        if (arr[mid] == target) return mid;\n        else if (arr[mid] < target) low = mid + 1;\n        else high = mid - 1;\n    }\n    return -1; // Target not found\n}',
                    parameters: [
                        { name: 'arr', type: 'Sorted Array / Vector', purpose: 'Input collection sorted in non-decreasing order' },
                        { name: 'target', type: 'Value (int / comparable)', purpose: 'The element sought within the monotonic space' }
                    ],
                    preconditions: [
                        'The dataset MUST be sorted monotonically, or the search space must follow a binary predicate f(x) -> {false, false, true, true}',
                        'Access to any index must be O(1) random access (arrays or vectors; not standard linked lists)'
                    ],
                    lineByLineExplanation: [
                        { line: 'int mid = low + (high - low) / 2;', explanation: 'Calculates midpoint safely without arithmetic overflow if low + high exceeds INT_MAX.' },
                        { line: 'if (arr[mid] < target) low = mid + 1;', explanation: 'Because arr is sorted, all elements at and left of mid are strictly smaller than target. Discard left half.' }
                    ]
                }
            },
            {
                id: 'intuition',
                stageNumber: 2,
                title: 'Mental Blueprint & State Dry-Run',
                pedagogy: 'GeeksforGeeks Standard',
                voiceNarration: 'Watch the search boundary shrink logarithmically. Searching for 23 in a 7-element sorted array takes at most 3 checks.',
                content: {
                    invariant: 'Invariant: If target exists in arr, it must lie within the closed interval [low, high].',
                    traceTable: {
                        headers: ['Iteration', 'Low Index', 'High Index', 'Mid Index', 'Arr[Mid]', 'Comparison with 23', 'Next Range'],
                        rows: [
                            ['1', '0 (val 2)', '6 (val 38)', '3 (val 16)', '16', '16 < 23 (Discard left)', 'low = 4, high = 6'],
                            ['2', '4 (val 23)', '6 (val 38)', '5 (val 31)', '31', '31 > 23 (Discard right)', 'low = 4, high = 4'],
                            ['3', '4 (val 23)', '4 (val 23)', '4 (val 23)', '23', '23 == 23 (Found!)', 'Return Index 4']
                        ]
                    },
                    stateVariables: [
                        { name: 'low', description: 'Inclusive lower bound of valid search window' },
                        { name: 'high', description: 'Inclusive upper bound of valid search window' },
                        { name: 'mid', description: 'Pivot probe dividing search space into two halves' }
                    ]
                }
            },
            {
                id: 'analogy',
                stageNumber: 3,
                title: 'The Feynman Physical Bridge',
                pedagogy: 'Feynman Technique',
                voiceNarration: 'Imagine searching for a name in a physical 1000-page telephone directory. You do not check page 1, page 2, page 3. You split the book right down the middle.',
                content: {
                    analogyTitle: 'The Thick Phonebook Tear',
                    analogyDescription: 'If you are looking for "Smith", you flip straight to page 500. You see "Miller". Because names are in alphabetical order, you know with 100% certainty that Smith cannot be in pages 1 through 500! You instantly tear away and throw in the trash the first half of the book. With just 10 page flips, you can find any name among 1,000,000 listings!',
                    conceptMappingTable: [
                        { realWorld: 'Phone directory in A-Z order', csConcept: 'Monotonically Sorted Array' },
                        { realWorld: 'Opening the book to the exact center page', csConcept: 'Midpoint Calculation (mid)' },
                        { realWorld: 'Tearing out and throwing away 500 pages', csConcept: 'Halving Search Space: low = mid + 1 or high = mid - 1' },
                        { realWorld: '10 rips for 1,000,000 entries', csConcept: 'O(log2 N) Time Complexity' }
                    ]
                }
            },
            {
                id: 'visual',
                stageNumber: 4,
                title: 'Visual Architecture & State Machine',
                pedagogy: 'Mermaid State Diagram',
                voiceNarration: 'This state diagram visualizes the three-way decision branching executed on each cycle of the search window.',
                content: {
                    diagramType: 'mermaid',
                    mermaidCode: `graph TD
    Start["Search Range: [low ... high]"] --> Check{"low <= high ?"}
    Check -- No --> NotFound["Return -1 (Target Absent)"]
    Check -- Yes --> Mid["Compute mid = low + (high - low)/2"]
    Mid --> Comp{"arr[mid] vs target"}
    Comp -- "arr[mid] == target" --> Found["Return mid (Index Found!)"]
    Comp -- "arr[mid] < target" --> Right["Target is larger\\nlow = mid + 1"]
    Comp -- "arr[mid] > target" --> Left["Target is smaller\\nhigh = mid - 1"]
    Right --> Check
    Left --> Check
    style Start fill:#f97316,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style Found fill:#22c55e,stroke:#15803d,stroke-width:2px,color:#ffffff
    style NotFound fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#ffffff
    style Mid fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff`,
                    caption: 'Logarithmic Decimation: Each cycle performs 1 comparison and discards 50% of candidates.'
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Worked Proof (5 Graduated Problems)',
                pedagogy: 'Tiered Mastery (Basic to Hard)',
                voiceNarration: 'From standard index lookup to searching in rotated sorted arrays and monotonic function spaces.',
                content: {
                    problems: [
                        {
                            level: 'Level 1: Basic',
                            title: 'Standard Exact Match Search',
                            problem: 'Find the index of target in sorted array of distinct integers.',
                            solution: 'Classic binary search with while(low <= high).',
                            explanation: 'O(log N) time, O(1) auxiliary space.'
                        },
                        {
                            level: 'Level 2: Easy',
                            title: 'Lower Bound (First Element >= Target)',
                            problem: 'Find the first position where target can be inserted without violating order.',
                            solution: 'When arr[mid] >= target, save ans = mid, high = mid - 1. Else low = mid + 1.',
                            explanation: 'Does not terminate on match; continues searching left to locate first occurrence.'
                        },
                        {
                            level: 'Level 3: Medium',
                            title: 'Search in Rotated Sorted Array',
                            problem: 'Search target in sorted array rotated at an unknown pivot (e.g. [4,5,6,7,0,1,2]).',
                            solution: 'Check which half [low..mid] or [mid..high] is normally sorted. Check if target lies within that sorted half, adjust low/high accordingly.',
                            explanation: 'At least one half is always guaranteed to be strictly sorted.'
                        },
                        {
                            level: 'Level 4: Medium-Hard',
                            title: 'Find Square Root using Integer Bisection',
                            problem: 'Compute integer square root of X without using sqrt() library function.',
                            solution: 'Binary search between 1 and X. If mid * mid <= X, record mid and move low = mid + 1. Else high = mid - 1.',
                            explanation: 'Monotonic function space: f(y) = y^2 is non-decreasing for y >= 0.'
                        },
                        {
                            level: 'Level 5: Hard',
                            title: 'Capacity To Ship Packages Within D Days',
                            problem: 'Find minimum ship weight capacity needed to ship all items in at most D days.',
                            solution: 'Binary search on answer capacity in range [max(weights), sum(weights)]. For each candidate capacity, greedily count required days.',
                            explanation: 'If capacity C works, any capacity > C also works. Binary search finds minimal feasible C.'
                        }
                    ]
                }
            },
            {
                id: 'complexity',
                stageNumber: 6,
                title: 'Deep Mechanics & Complexity Matrix',
                pedagogy: 'GeeksforGeeks Formal Analysis',
                voiceNarration: 'Here is the recurrence relation: T(N) = T(N/2) + O(1). By Master Theorem Case 2, T(N) is Theta(log N).',
                content: {
                    matrix: [
                        { operation: 'Best Case Time', best: 'O(1)', average: 'Target lands on initial midpoint', worst: '-', space: 'O(1)' },
                        { operation: 'Average Case Time', best: 'O(log N)', average: 'Logarithmic elimination', worst: '-', space: 'O(1)' },
                        { operation: 'Worst Case Time', best: 'O(log N)', average: 'Target absent or at leaf bounds', worst: '-', space: 'O(1)' },
                        { operation: 'Space Complexity (Iterative)', best: 'O(1)', average: 'Constant 3 pointers', worst: '-', space: 'O(1)' },
                        { operation: 'Space Complexity (Recursive)', best: 'O(log N)', average: 'Call stack frames', worst: '-', space: 'O(log N)' }
                    ],
                    analysisText: 'Why log2(N)? After k divisions, remaining elements = N / (2^k). Setting N / (2^k) = 1 gives 2^k = N, hence k = log2(N). For 1 Billion items, log2(10^9) is merely ~30 iterations!'
                }
            },
            {
                id: 'code',
                stageNumber: 7,
                title: 'Production Multi-Language Code',
                pedagogy: 'Runnable Polyglot Standards',
                voiceNarration: 'Here is clean, production-ready code with overflow prevention across 5 languages.',
                content: {
                    languages: {
                        cpp: `// C++ Binary Search with Overflow-Safe Midpoint
#include <vector>
#include <iostream>

int binarySearch(const std::vector<int>& arr, int target) {
    int low = 0;
    int high = static_cast<int>(arr.size()) - 1;

    while (low <= high) {
        int mid = low + (high - low) / 2; // Safe from INT_MAX overflow
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}`,
                        java: `// Java Binary Search
public class BinarySearch {
    public static int search(int[] arr, int target) {
        int low = 0, high = arr.length - 1;
        while (low <= high) {
            int mid = low + (high - low) / 2;
            if (arr[mid] == target) return mid;
            if (arr[mid] < target) low = mid + 1;
            else high = mid - 1;
        }
        return -1;
    }
}`,
                        python: `# Python 3 Binary Search
from typing import List

def binary_search(arr: List[int], target: int) -> int:
    low, high = 0, len(arr) - 1
    while low <= high:
        mid = low + (high - low) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1`,
                        javascript: `// JavaScript Binary Search
function binarySearch(arr, target) {
    let low = 0, high = arr.length - 1;
    while (low <= high) {
        const mid = (low + (high - low) / 2) | 0;
        if (arr[mid] === target) return mid;
        if (arr[mid] < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}`,
                        matlab: `% MATLAB Binary Search
function idx = binarySearch(arr, target)
    low = 1;
    high = length(arr);
    idx = -1;
    while low <= high
        mid = floor(low + (high - low) / 2);
        if arr(mid) == target
            idx = mid;
            return;
        elseif arr(mid) < target
            low = mid + 1;
        else
            high = mid - 1;
        end
    end
end`
                    }
                }
            },
            {
                id: 'mistakes',
                stageNumber: 8,
                title: 'Failure Lab & Common Gotchas',
                pedagogy: 'Mistake Forensics & Anti-Patterns',
                voiceNarration: 'Avoid these classic arithmetic and loop boundary pitfalls that cause infinite loops or integer overflows.',
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Integer Overflow in Midpoint Calculation',
                            wrongCode: '// ❌ WRONG: Can overflow in C++ / Java if low + high > 2,147,483,647\nint mid = (low + high) / 2;',
                            rightCode: '// ✔️ CORRECT: Mathematically equivalent, zero risk of overflow\nint mid = low + (high - low) / 2;',
                            consequence: 'Sum rolls over to a negative number, resulting in ArrayOutOfBoundsException.',
                            preventionTip: 'Always use low + (high - low) / 2.'
                        },
                        {
                            mistakeTitle: 'Infinite Loop via Incorrect Boundary Update',
                            wrongCode: '// ❌ WRONG: Infinite loop when target is not found\nif (arr[mid] < target) low = mid; // Missed the +1!',
                            rightCode: '// ✔️ CORRECT: Exclude mid since it was already compared\nif (arr[mid] < target) low = mid + 1;',
                            consequence: 'When low and high are adjacent, mid remains equal to low, freezing the loop forever.',
                            preventionTip: 'Always advance by +1 or -1 when mid does not match target.'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 9,
                title: 'Checkpoint Arena (5 Interactive MCQs)',
                pedagogy: 'Misconception Diagnostic Evaluation',
                voiceNarration: 'Test your understanding of binary search mechanics and logarithmic scaling.',
                content: {
                    questions: [
                        {
                            id: 'q1',
                            question: 'What is the maximum number of comparisons binary search needs on an array of 1,024 elements?',
                            options: ['10', '1,024', '512', '11'],
                            correctIndex: 3,
                            explanation: 'log2(1024) = 10. In the worst case where target is absent, floor(log2(N)) + 1 = 11 comparisons are made before low exceeds high.',
                            misconceptionMap: {
                                2: 'Assuming worst case checks half of the array linearly',
                                1: 'Confusing binary search with linear search'
                            }
                        },
                        {
                            id: 'q2',
                            question: 'Can binary search be applied to find an element in a standard Singly Linked List in O(log N) time?',
                            options: ['Yes, exactly the same as an array', 'No, because finding the midpoint node requires O(N) sequential traversal, making total time O(N)', 'Yes, if using C++ STL list', 'Yes, if the list is sorted in reverse'],
                            correctIndex: 1,
                            explanation: 'Binary search requires O(1) random memory access to the midpoint. Advancing a pointer to mid in a linked list takes O(N/2) = O(N) time, defeating logarithmic advantage.',
                            misconceptionMap: {
                                0: 'Assuming binary search works on any sorted data structure regardless of memory layout'
                            }
                        },
                        {
                            id: 'q3',
                            question: 'Why does "while (low <= high)" use "<=" rather than "<" in classic binary search?',
                            options: ['To look cooler', 'To check the final remaining 1-element candidate when low == high', 'To prevent compiler warnings', 'To sort the array during search'],
                            correctIndex: 1,
                            explanation: 'When search window narrows down to a single element, low equals high. If "<" were used, the loop would terminate prematurely without checking that last element.',
                            misconceptionMap: {
                                2: 'Assuming "<=" is arbitrary stylistic preference'
                            }
                        },
                        {
                            id: 'q4',
                            question: 'In "Search in Rotated Sorted Array", how do we determine whether the left half [low..mid] is sorted?',
                            options: ['Check if arr[low] <= arr[mid]', 'Check if low == high', 'Check if arr[mid] == 0', 'Check if arr.size() is even'],
                            correctIndex: 0,
                            explanation: 'If the element at low is less than or equal to the element at mid, no pivot discontinuity exists between them, guaranteeing [low..mid] is monotonically sorted.',
                            misconceptionMap: {
                                1: 'Confusing pivot detection with boundary termination'
                            }
                        },
                        {
                            id: 'q5',
                            question: 'What is the space complexity of iterative binary search?',
                            options: ['O(N)', 'O(log N)', 'O(1)', 'O(N log N)'],
                            correctIndex: 2,
                            explanation: 'Iterative binary search only stores three integer variables: low, high, and mid. No dynamic memory or recursive stack frames are allocated, yielding O(1) space.',
                            misconceptionMap: {
                                1: 'Confusing iterative space with recursive call stack space'
                            }
                        }
                    ]
                }
            },
            {
                id: 'summary',
                stageNumber: 10,
                title: 'Mastery Map & Cheat Sheet',
                pedagogy: '5 Golden Rules & Next Steps',
                voiceNarration: 'Congratulations. You have mastered Binary Search. Remember that any search problem where answers follow a true/false monotonic slope can be solved with binary search.',
                content: {
                    goldenRules: [
                        'Rule 1: Binary search applies to any monotonic predicate, not just sorted integer arrays.',
                        'Rule 2: Calculate mid safely with: low + (high - low) / 2.',
                        'Rule 3: Ensure while(low <= high) checks the last 1-element candidate.',
                        'Rule 4: Always exclude mid during update (low = mid + 1, high = mid - 1) to avoid infinite loops.',
                        'Rule 5: "Binary Search on Answer" transforms difficult optimization problems into simple feasibility checks.'
                    ],
                    cheatSheet: [
                        { property: 'Time Complexity', cost: 'O(log N) Best, Average, Worst' },
                        { property: 'Space Complexity', cost: 'O(1) Iterative | O(log N) Recursive' },
                        { property: 'Required Precondition', cost: 'Monotonic Search Space & O(1) Access' },
                        { property: 'Comparisons for 1 Million', cost: 'Maximum ~20 comparisons' }
                    ],
                    nextTopicsToExplore: ['Binary Search on Answer Space', 'Two Pointers & Sliding Window', 'Binary Search Trees (BST)']
                }
            }
        ]
    }
};

/**
 * Generate a complete 10-stage curriculum for any general topic
 */
function buildGenericCurriculum(topicStr) {
    const titleCase = (topicStr || 'Core Computing Concept')
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

    return {
        topic: titleCase,
        stages: [
            {
                id: 'fundamentals',
                stageNumber: 1,
                title: `Core Concept & Syntax Blueprint: ${titleCase}`,
                pedagogy: 'W3Schools Standard',
                voiceNarration: `Welcome to our session on ${titleCase}. Let us examine the fundamental mechanics, formal syntax blueprint, and precondition assertions.`,
                content: {
                    blueprint: `// Syntax Blueprint for ${titleCase}\nclass ${titleCase.replace(/[^a-zA-Z0-9]/g, '')}Engine {\npublic:\n    void executeOperation();\n    bool validateInvariants();\n};`,
                    parameters: [
                        { name: 'inputPayload', type: 'GenericType', purpose: `Primary operational argument driving ${titleCase}` },
                        { name: 'configurationOptions', type: 'ConfigStruct', purpose: 'Defines operational constraints and execution parameters' }
                    ],
                    preconditions: [
                        `Valid initialization of state variables for ${titleCase}`,
                        'Strict memory boundaries and boundary preconditions must be satisfied prior to execution'
                    ],
                    lineByLineExplanation: [
                        { line: 'void executeOperation();', explanation: `Executes the state transition corresponding to ${titleCase}.` },
                        { line: 'bool validateInvariants();', explanation: 'Assures internal invariants remain strictly preserved after mutation.' }
                    ]
                }
            },
            {
                id: 'intuition',
                stageNumber: 2,
                title: 'Mental Blueprint & State Dry-Run',
                pedagogy: 'GeeksforGeeks Standard',
                voiceNarration: `Let us dry-run the execution state of ${titleCase} step by step. Observe how invariants remain rock solid throughout execution.`,
                content: {
                    invariant: `Invariant: Internal state for ${titleCase} satisfies mathematical and memory consistency across all transitions.`,
                    traceTable: {
                        headers: ['Step', 'Phase', 'Input State', 'Active Mutation', 'Output State'],
                        rows: [
                            ['1', 'Initialization', 'Unconfigured', 'Allocate & Verify Preconditions', 'Initialized Clean'],
                            ['2', 'Core Execution', 'Active Input', `Apply ${titleCase} algorithmic transformation`, 'Intermediate Transformed'],
                            ['3', 'Postcondition Validation', 'Pending Commit', 'Verify Invariants & Boundary Guards', 'Committed & Verified']
                        ]
                    },
                    stateVariables: [
                        { name: 'currentState', description: `Represents the active memory or structural state of ${titleCase}` },
                        { name: 'accumulator', description: 'Gathers computational output or intermediate values' }
                    ]
                }
            },
            {
                id: 'analogy',
                stageNumber: 3,
                title: 'The Feynman Physical Bridge',
                pedagogy: 'Feynman Technique',
                voiceNarration: `Let us build an unforgettable physical intuition for ${titleCase} using everyday real-world mechanics.`,
                content: {
                    analogyTitle: `The Everyday Mechanics of ${titleCase}`,
                    analogyDescription: `Think of ${titleCase} like an automated airport luggage sorting system. Instead of tossing luggage randomly, every suitcase is placed on designated rails with barcode sensors. If a suitcase does not meet weight limits, it is caught at the gate before jamming the entire carousel!`,
                    conceptMappingTable: [
                        { realWorld: 'Suitcase with destination barcode', csConcept: 'Input Data / Payload' },
                        { realWorld: 'Sensor conveyor belts', csConcept: `Algorithmic Dispatch for ${titleCase}` },
                        { realWorld: 'Weight & Dimension Gate', csConcept: 'Precondition Assertion' },
                        { realWorld: 'Sorted Luggage Bay', csConcept: 'Deterministic Final State' }
                    ]
                }
            },
            {
                id: 'visual',
                stageNumber: 4,
                title: 'Visual Architecture & State Machine',
                pedagogy: 'Mermaid Interactive Layout',
                voiceNarration: `Examine this state machine illustrating the lifecycle and error handling pathways of ${titleCase}.`,
                content: {
                    diagramType: 'mermaid',
                    mermaidCode: `graph TD
    A["Initial Request: ${titleCase}"] --> B{"Validate Preconditions"}
    B -- "Invalid" --> Err["Reject & Handle Gracefully"]
    B -- "Valid" --> C["Execute Core Logic"]
    C --> D["Verify Invariants"]
    D --> E["Commit State & Return Result"]
    style A fill:#f97316,stroke:#c2410c,stroke-width:2px,color:#ffffff
    style E fill:#22c55e,stroke:#15803d,stroke-width:2px,color:#ffffff
    style Err fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#ffffff
    style C fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#ffffff`,
                    caption: `Architectural State Machine: Flow of ${titleCase} through validation, execution, and verification.`
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Worked Proof (5 Graduated Problems)',
                pedagogy: 'Tiered Mastery (Basic to Hard)',
                voiceNarration: `Here are 5 graduated problems demonstrating ${titleCase} in progressively challenging contexts.`,
                content: {
                    problems: [
                        {
                            level: 'Level 1: Basic',
                            title: `Direct Application of ${titleCase}`,
                            problem: `Implement basic invocation of ${titleCase} on a standard input set.`,
                            solution: 'Verify preconditions and apply direct functional execution.',
                            explanation: 'Establishes baseline correctness with constant or linear overhead.'
                        },
                        {
                            level: 'Level 2: Easy',
                            title: 'Boundary & Empty Input Guarding',
                            problem: 'Handle zero-sized, null, or extreme inputs safely.',
                            solution: 'Introduce guard assertions at function entry point.',
                            explanation: 'Prevents null dereference or out-of-bounds array faults.'
                        },
                        {
                            level: 'Level 3: Medium',
                            title: 'Optimized State Tracking',
                            problem: `Achieve optimal memory utilization while executing ${titleCase}.`,
                            solution: 'Utilize in-place modifications rather than auxiliary buffer allocations.',
                            explanation: 'Reduces space overhead to O(1) auxiliary.'
                        },
                        {
                            level: 'Level 4: Medium-Hard',
                            title: 'Concurrent / Edge State Management',
                            problem: `Maintain invariant safety during rapid state transitions in ${titleCase}.`,
                            solution: 'Apply atomic transitions or invariant checkpointing.',
                            explanation: 'Guarantees resilience against race conditions and unexpected state corruption.'
                        },
                        {
                            level: 'Level 5: Hard',
                            title: 'Scale & Large Dataset Optimization',
                            problem: `Scale ${titleCase} across datasets exceeding available cache limits.`,
                            solution: 'Implement chunking, divide-and-conquer, or streaming techniques.',
                            explanation: 'Preserves logarithmic or linear scalability without memory exhaustion.'
                        }
                    ]
                }
            },
            {
                id: 'complexity',
                stageNumber: 6,
                title: 'Deep Mechanics & Complexity Matrix',
                pedagogy: 'GeeksforGeeks Formal Analysis',
                voiceNarration: `Here is the formal algorithmic complexity matrix for ${titleCase}.`,
                content: {
                    matrix: [
                        { operation: 'Best Case Performance', best: 'O(1)', average: 'Fast-path short-circuit', worst: '-', space: 'O(1)' },
                        { operation: 'Average Case Performance', best: 'O(N)', average: 'Standard linear/log traversal', worst: '-', space: 'O(1)' },
                        { operation: 'Worst Case Performance', best: 'O(N log N) / O(N)', average: 'Complete problem exploration', worst: '-', space: 'O(1) to O(N)' },
                        { operation: 'Auxiliary Memory Space', best: 'O(1)', average: 'In-place state variables', worst: '-', space: 'O(1)' }
                    ],
                    analysisText: `Mathematical guarantees: Time and space complexities are bounded by the dimensional space of the inputs and the invariant guarantees of ${titleCase}.`
                }
            },
            {
                id: 'code',
                stageNumber: 7,
                title: 'Production Multi-Language Code',
                pedagogy: 'Runnable Polyglot Standards',
                voiceNarration: `Let us review production-grade implementations of ${titleCase} across C++, Java, Python, JavaScript, and MATLAB.`,
                content: {
                    languages: {
                        cpp: `// C++ Implementation: ${titleCase}
#include <iostream>
#include <vector>

class ${titleCase.replace(/[^a-zA-Z0-9]/g, '')}Demo {
public:
    static void execute() {
        std::cout << "Executing ${titleCase} with strict invariant validation.\\n";
    }
};

int main() {
    ${titleCase.replace(/[^a-zA-Z0-9]/g, '')}Demo::execute();
    return 0;
}`,
                        java: `// Java Implementation: ${titleCase}
public class ${titleCase.replace(/[^a-zA-Z0-9]/g, '')}Demo {
    public static void execute() {
        System.out.println("Executing ${titleCase} with strict invariant validation.");
    }

    public static void main(String[] args) {
        execute();
    }
}`,
                        python: `# Python Implementation: ${titleCase}
def execute_${titleCase.toLowerCase().replace(/[^a-z0-9]/g, '_')}() -> None:
    """Executes ${titleCase} safely with invariant verification."""
    print("Executing ${titleCase} with strict invariant validation.")

if __name__ == "__main__":
    execute_${titleCase.toLowerCase().replace(/[^a-z0-9]/g, '_')}()`,
                        javascript: `// JavaScript ES6+: ${titleCase}
function execute${titleCase.replace(/[^a-zA-Z0-9]/g, '')}() {
    console.log('Executing ${titleCase} with strict invariant validation.');
}

execute${titleCase.replace(/[^a-zA-Z0-9]/g, '')}();`,
                        matlab: `% MATLAB: ${titleCase}
disp('Executing ${titleCase} with strict invariant validation.');`
                    }
                }
            },
            {
                id: 'mistakes',
                stageNumber: 8,
                title: 'Failure Lab & Common Gotchas',
                pedagogy: 'Mistake Forensics & Anti-Patterns',
                voiceNarration: `Here are the top pitfalls developers encounter when implementing ${titleCase}.`,
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Neglecting Edge Case Preconditions',
                            wrongCode: `// ❌ WRONG: Assumes input is always valid\nvoid handle(Data* d) {\n    d->process(); // CRASH if d is null or uninitialized!\n}`,
                            rightCode: `// ✔️ CORRECT: Guard precondition first\nvoid handle(Data* d) {\n    if (!d) return; // Guard clause\n    d->process();\n}`,
                            consequence: 'Unexpected segmentation faults or runtime exceptions under unvalidated edge cases.',
                            preventionTip: 'Always insert defensive assertions at function boundaries.'
                        },
                        {
                            mistakeTitle: 'Ignoring Space-Time Tradeoffs',
                            wrongCode: `// ❌ WRONG: Deep copying heavy structures on each call\nvoid mutate(std::vector<int> arr); // Pass by value forces O(N) allocation`,
                            rightCode: `// ✔️ CORRECT: Pass by reference / read-only view\nvoid mutate(const std::vector<int>& arr); // Zero copies`,
                            consequence: 'Massive CPU cycle and memory waste on large collections.',
                            preventionTip: 'Pass large collections by const reference unless mutation or ownership transfer is required.'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 9,
                title: 'Checkpoint Arena (5 Interactive MCQs)',
                pedagogy: 'Misconception Diagnostic Evaluation',
                voiceNarration: `Let us test your intuition on ${titleCase}. Pick an answer, and our diagnostic engine will analyze any errors.`,
                content: {
                    questions: [
                        {
                            id: 'q1',
                            question: `What is the most critical precondition before executing ${titleCase}?`,
                            options: [
                                'Ensuring state variables and input boundaries are strictly validated',
                                'Allocating 1 Gigabyte of uninitialized memory',
                                'Disabling all runtime assertions',
                                'Restarting the operating system'
                            ],
                            correctIndex: 0,
                            explanation: 'Validating inputs and preconditions guarantees internal invariants remain preserved throughout execution.',
                            misconceptionMap: {
                                2: 'Believing turning off checks improves algorithmic correctness'
                            }
                        },
                        {
                            id: 'q2',
                            question: `Why is an invariant check essential when modifying data in ${titleCase}?`,
                            options: [
                                'To slow down program execution',
                                'To prove mathematically that the data structure remains in a valid consistent state after mutation',
                                'To generate random numbers',
                                'Invariants are purely decorative'
                            ],
                            correctIndex: 1,
                            explanation: 'An invariant is an assertion that must always remain true before and after any operation. Validating it guarantees no hidden corruption.',
                            misconceptionMap: {
                                3: 'Underestimating the importance of mathematical invariants'
                            }
                        },
                        {
                            id: 'q3',
                            question: `When analyzing the time complexity of ${titleCase}, what does Big-O notation represent?`,
                            options: [
                                'The exact number of nanoseconds on a specific CPU',
                                'An asymptotic upper bound on how execution time scales with input size N',
                                'The size of the source code file in kilobytes',
                                'The battery percentage consumed'
                            ],
                            correctIndex: 1,
                            explanation: 'Big-O describes the growth rate of required operations as input size approaches infinity, independent of hardware specifics.',
                            misconceptionMap: {
                                0: 'Confusing asymptotic growth order with machine-dependent wall-clock nanoseconds'
                            }
                        },
                        {
                            id: 'q4',
                            question: `What is the primary benefit of passing large inputs by reference rather than by value?`,
                            options: [
                                'Eliminates redundant memory copying and allocation overhead',
                                'Automatically compiles to quantum computing code',
                                'Deletes the original data from disk',
                                'Makes variables accessible to any program on the internet'
                            ],
                            correctIndex: 0,
                            explanation: 'Passing by reference passes only a memory address, preventing O(N) allocation and copying of all elements.',
                            misconceptionMap: {
                                2: 'Misunderstanding reference semantics'
                            }
                        },
                        {
                            id: 'q5',
                            question: `In the Feynman technique for ${titleCase}, what is the main objective of using a physical analogy?`,
                            options: [
                                'To make the concept sound as complicated as possible',
                                'To anchor an abstract technical abstraction to tangible, intuitive real-world experiences',
                                'To avoid learning the underlying syntax',
                                'To replace computer code with paintings'
                            ],
                            correctIndex: 1,
                            explanation: 'The Feynman technique bridges abstract symbolic rules with physical everyday intuitions, dramatically boosting comprehension and retention.',
                            misconceptionMap: {
                                2: 'Thinking analogies replace technical precision rather than anchoring it'
                            }
                        }
                    ]
                }
            },
            {
                id: 'summary',
                stageNumber: 10,
                title: 'Mastery Map & Cheat Sheet',
                pedagogy: '5 Golden Rules & Next Steps',
                voiceNarration: `Mastery achieved for ${titleCase}! Review your 5 Golden Rules and explore downstream topics.`,
                content: {
                    goldenRules: [
                        `Rule 1: Always validate boundary conditions for ${titleCase} before processing.`,
                        'Rule 2: Maintain strict invariant preservation across every mutation.',
                        'Rule 3: Keep spatial locality in mind to maximize CPU cache performance.',
                        'Rule 4: Write clean, self-documenting code with defensive guard clauses.',
                        'Rule 5: Always profile bottlenecks before attempting premature optimization.'
                    ],
                    cheatSheet: [
                        { property: 'Core Focus', cost: titleCase },
                        { property: 'Invariant Safety', cost: 'Strict Boundary Validation' },
                        { property: 'Design Paradigm', cost: 'Modular & Memory Efficient' },
                        { property: 'Recommended Next Step', cost: 'Explore Downstream Practical Projects' }
                    ],
                    nextTopicsToExplore: ['Advanced Optimization Techniques', 'Real-world System Architecture', 'Concurrency & Fault Tolerance']
                }
            }
        ]
    };
}

class EcoSyncCurriculumTemplates {
    static getCurriculum(topicKey) {
        if (!topicKey) return buildGenericCurriculum('Core Concept');
        const normalized = topicKey.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
        
        // Exact template match
        if (CURATED_TEMPLATES[normalized]) {
            return CURATED_TEMPLATES[normalized];
        }

        // Alias scan
        for (const [key, tpl] of Object.entries(CURATED_TEMPLATES)) {
            if (normalized.includes(key) || key.includes(normalized)) {
                return tpl;
            }
        }

        // Generic generator adhering to all 10 stages
        return buildGenericCurriculum(topicKey);
    }
}

module.exports = EcoSyncCurriculumTemplates;
