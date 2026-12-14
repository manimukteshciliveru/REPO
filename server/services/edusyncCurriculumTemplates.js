/**
 * server/services/edusyncCurriculumTemplates.js
 *
 * Domain-Adaptive Curated Templates & Pedagogical Blueprints for EduSync.
 * Automatically adapts stage structure & content to the subject domain:
 *  - Anatomy / Biology / Science / Humanities / General Concepts:
 *      Labeled diagrams + Key note points + Real-world mechanism trace + Study notes/mnemonics + Conceptual misconceptions + End-of-topic MCQs (NO code / NO Big-O)
 *  - Pure Coding Logic (e.g., Recursion, Binary Search, Loops):
 *      Syntax blueprints + Dry-run logic traces + Time/Space complexity + Polyglot code + Code failure lab + MCQs (Diagram omitted unless explicitly requested)
 *  - Visual CS / System Architectures (e.g., Linked Lists, Trees, Graphs, CNNs, Databases):
 *      BOTH Labeled Diagrams AND Polyglot Code + Logic Traces
 */

'use strict';

const CURATED_LIBRARY = require('./edusyncCuratedLibrary');
const { classifyDomainProfile } = require('./edusyncDomainProfile');

const CURATED_TEMPLATES = {
    ...CURATED_LIBRARY,

    'human_heart': {
        topic: 'The Human Heart (Anatomy & Cardiac Circulation)',
        domainCategory: 'anatomy_biology',
        stages: [
            {
                id: 'fundamentals',
                stageNumber: 1,
                title: 'Core Anatomy & Key Note Points: The Human Heart',
                pedagogy: 'Structured Concept & Diagram Notes',
                voiceNarration: 'Let us study the human heart together. Think of your heart as a tirelessly beating double pump roughly the size of your clenched fist, nestled slightly to the left behind your breastbone. Instead of memorizing dry facts, let us break down its four chambers, four one-way valves, and two circulation loops step by step.',
                content: {
                    definition: 'The human heart is a four-chambered muscular organ enclosed in a protective double-layered sac called the pericardium. It drives blood continuously through two separate circuits: the pulmonary circuit (lungs) and the systemic circuit (body).',
                    notePoints: [
                        'Four Chambers: Right Atrium (RA), Right Ventricle (RV), Left Atrium (LA), Left Ventricle (LV).',
                        'Septum: The muscular wall dividing the left (oxygen-rich) side from the right (oxygen-poor) side so blood never mixes.',
                        'Thickest Wall: The Left Ventricle has a muscle wall ~3x thicker than the Right Ventricle because it pumps blood to the entire body.',
                        'One-Way Valves: Tricuspid, Pulmonary, Bicuspid (Mitral), and Aortic valves prevent backward flow of blood.',
                        'Natural Pacemaker: The SA (Sinoatrial) Node in the right atrium initiates every heartbeat rhythmically (~72 bpm at rest).'
                    ],
                    parameters: [
                        { name: 'Atria (Upper Chambers)', type: 'Receiving Chambers', purpose: 'Thin-walled upper chambers that receive incoming blood from veins (Vena Cava & Pulmonary Veins).' },
                        { name: 'Ventricles (Lower Chambers)', type: 'Pumping Chambers', purpose: 'Thick-walled lower chambers that contract powerfully to pump blood out through arteries.' },
                        { name: 'Valves (4 Flaps)', type: 'One-Way Check Gates', purpose: 'Guarantee strictly forward blood flow; snapping shut of valves produces the "lub-dub" heart sounds.' },
                        { name: 'Septum', type: 'Muscular Partition', purpose: 'Completely separates deoxygenated blood on the right from oxygenated blood on the left.' }
                    ],
                    diagramLabels: [
                        { label: 'RA — Right Atrium', role: 'Receives deoxygenated blood from body via Superior & Inferior Vena Cava' },
                        { label: 'RV — Right Ventricle', role: 'Pumps deoxygenated blood through Pulmonary Artery to the Lungs' },
                        { label: 'LA — Left Atrium', role: 'Receives fresh oxygenated blood from Lungs via Pulmonary Veins' },
                        { label: 'LV — Left Ventricle', role: 'Strongest chamber; pumps oxygenated blood into the Aorta for the whole body' }
                    ]
                }
            },
            {
                id: 'intuition',
                stageNumber: 2,
                title: 'Double Circulation Path Step-by-Step',
                pedagogy: 'Sequential Blood Flow Trace',
                voiceNarration: 'Follow a single drop of blood through one complete round trip. Notice how blood visits the heart twice per full cycle: first the right side sends it to pick up oxygen in the lungs, then the left side fires it out to every cell in your body.',
                content: {
                    invariant: 'Golden Rule of Circulation: Veins always carry blood TOWARD the heart; Arteries always carry blood AWAY from the heart (Pulmonary Artery is the rare artery carrying oxygen-poor blood, while Pulmonary Vein carries oxygen-rich blood).',
                    traceTable: {
                        headers: ['Step', 'Location / Vessel', 'Oxygen Status', 'Action / Valve Crossed', 'Destination'],
                        rows: [
                            ['1', 'Superior & Inferior Vena Cava', 'Deoxygenated (O2-poor)', 'Enters Right Atrium passively', 'Right Atrium (RA)'],
                            ['2', 'Right Atrium -> Right Ventricle', 'Deoxygenated', 'Atria contract; crosses Tricuspid Valve', 'Right Ventricle (RV)'],
                            ['3', 'Pulmonary Artery', 'Deoxygenated', 'RV contracts; crosses Pulmonary Valve', 'Lungs (Alveoli gas exchange)'],
                            ['4', 'Pulmonary Veins (4)', 'Oxygenated (O2-rich)', 'Picks up O2 in lungs, drops CO2', 'Left Atrium (LA)'],
                            ['5', 'Left Atrium -> Left Ventricle', 'Oxygenated', 'Crosses Bicuspid (Mitral) Valve', 'Left Ventricle (LV)'],
                            ['6', 'Aorta (Largest Artery)', 'Oxygenated', 'Powerful LV squeeze; crosses Aortic Valve', 'Head, Organs & Limbs (Systemic)']
                        ]
                    },
                    stateVariables: [
                        { name: 'Systole (Contraction)', description: 'Heart chambers squeeze tightly to eject blood forward (~120 mmHg systolic pressure).' },
                        { name: 'Diastole (Relaxation)', description: 'Chambers relax and refill with incoming venous blood (~80 mmHg diastolic pressure).' }
                    ]
                }
            },
            {
                id: 'analogy',
                stageNumber: 3,
                title: 'Real-World Mental Model: The Two-Stage Water Station',
                pedagogy: 'Feynman Technique',
                voiceNarration: 'Why does the heart need four chambers instead of two? Imagine a busy town water plant with two separate water towers standing side by side: a nearby filter pump that sends dirty water gently next door to the purifier, and a giant high-pressure turbine that pushes clean water across miles of skyscrapers.',
                content: {
                    analogyTitle: 'The Twin Fire-Engine Water Station',
                    analogyDescription: 'Think of the Right Side of your heart as a gentle local pump stationed right next to an oxygen refinery (your Lungs). Because lungs have delicate capillary sponges, blood must arrive gently at low pressure. Once the blood becomes bright red and oxygen-rich in the lungs, it returns to the Left Side — a heavy-duty high-pressure turbine that launches it all the way down to your toes and up to your brain!',
                    conceptMappingTable: [
                        { realWorld: 'Gentle local purifier pump', csConcept: 'Right Ventricle -> Lungs (Pulmonary Circuit)' },
                        { realWorld: 'High-pressure city water turbine', csConcept: 'Left Ventricle -> Aorta -> Body (Systemic Circuit)' },
                        { realWorld: 'One-way flap gates in water pipes', csConcept: 'Cardiac Valves (Tricuspid, Bicuspid, Semilunar)' },
                        { realWorld: 'Concrete divider wall separating dirty & clean tanks', csConcept: 'Muscular Septum' },
                        { realWorld: 'Metronome controller keeping pumps in sync', csConcept: 'Sinoatrial (SA) Pacemaker Node' }
                    ]
                }
            },
            {
                id: 'visual',
                stageNumber: 4,
                title: 'Labeled Diagram & Blood Flow Map',
                pedagogy: 'Labeled Schematic Diagram',
                voiceNarration: 'Look closely at this labeled flow diagram of the heart. Blue nodes trace oxygen-poor blood entering the right side, green represents oxygen pickup inside the lungs, and orange-red highlights freshly oxygenated blood flowing out through the aorta.',
                content: {
                    diagramType: 'mermaid',
                    mermaidCode: `flowchart TD
    Body["Body Tissues (O2 Used, CO2 Rich)"] -->|"Superior & Inferior Vena Cava"| RA["1. Right Atrium (RA)"]
    RA -->|"Tricuspid Valve (AV)"| RV["2. Right Ventricle (RV)"]
    RV -->|"Pulmonary Valve -> Pulmonary Artery"| Lungs["3. Lungs (Drops CO2, Absorbs O2)"]
    Lungs -->|"Pulmonary Veins (O2-Rich)"| LA["4. Left Atrium (LA)"]
    LA -->|"Bicuspid / Mitral Valve"| LV["5. Left Ventricle (Thickest Wall)"]
    LV -->|"Aortic Valve -> Aorta"| BodyOut["6. Whole Body & Brain (Systemic Circuit)"]
    style RA fill:#1d4ed8,stroke:#1e40af,stroke-width:2px,color:#ffffff
    style RV fill:#1e3a8a,stroke:#172554,stroke-width:2px,color:#ffffff
    style Lungs fill:#0d9488,stroke:#115e59,stroke-width:2px,color:#ffffff
    style LA fill:#dc2626,stroke:#991b1b,stroke-width:2px,color:#ffffff
    style LV fill:#b91c1c,stroke:#7f1d1d,stroke-width:2px,color:#ffffff
    style Body fill:#475569,stroke:#334155,stroke-width:2px,color:#ffffff
    style BodyOut fill:#ea580c,stroke:#9a3412,stroke-width:2px,color:#ffffff`,
                    caption: 'Labeled Double-Circulation Diagram: Right Side pumps deoxygenated blood to Lungs; Left Side pumps oxygenated blood via Aorta to the body.',
                    diagramLabels: [
                        { label: '1. Vena Cava', part: 'Largest Veins', role: 'Deliver oxygen-poor blood from upper & lower body into the Right Atrium.' },
                        { label: '2. Tricuspid Valve', part: 'Right AV Valve (3 flaps)', role: 'Prevents blood from flowing back into the Right Atrium when RV contracts.' },
                        { label: '3. Pulmonary Artery & Veins', part: 'Lung Bridge Vessels', role: 'Pulmonary Artery carries O2-poor blood to lungs; Pulmonary Veins return O2-rich blood.' },
                        { label: '4. Bicuspid (Mitral) Valve', part: 'Left AV Valve (2 flaps)', role: 'Connects Left Atrium to Left Ventricle.' },
                        { label: '5. Left Ventricle & Aorta', part: 'Systemic Engine', role: 'Generates highest blood pressure (~120 mmHg) to drive blood body-wide.' }
                    ],
                    notePoints: [
                        'Mnemonic: "Try before you Buy" -> Tricuspid is on the Right (enters first), Bicuspid is on the Left.',
                        'Coronary Arteries branch straight off the base of the Aorta to feed oxygen to the heart muscle itself!'
                    ]
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Applied Scenarios & Exam Case Studies',
                pedagogy: 'Tiered Clinical & Concept Examples',
                voiceNarration: 'Let us apply these mechanics to five real physiological situations, starting from resting heartbeat sounds and climbing up to valve defects and electrical conduction.',
                content: {
                    problems: [
                        {
                            level: 'Level 1: Basic',
                            title: 'What Causes the "Lub-Dub" Sound?',
                            problem: 'When a doctor listens with a stethoscope, why do we hear two sharp sounds ("lub-dub") on every beat?',
                            solution: 'S1 ("Lub") occurs when the AV valves (Tricuspid & Bicuspid) slam shut at the start of ventricular contraction. S2 ("Dub") happens when the Semilunar valves (Pulmonary & Aortic) snap shut as ventricles relax.',
                            explanation: 'Blood hitting closed valve cusps vibrates the heart walls — heart sounds are made by valves CLOSING, not opening!'
                        },
                        {
                            level: 'Level 2: Easy',
                            title: 'Why Is the Left Ventricle Muscle Wall So Much Thicker?',
                            problem: 'On an anatomical cross-section, the Left Ventricle wall looks nearly 3 times thicker than the Right Ventricle. Why?',
                            solution: 'The Right Ventricle only pumps blood a few centimeters to the adjacent lungs (low resistance). The Left Ventricle must overcome high vascular resistance to drive blood from your head down to your toes.',
                            explanation: 'Greater distance and systemic resistance demand roughly 5x higher systolic pressure (~120 mmHg vs ~25 mmHg).'
                        },
                        {
                            level: 'Level 3: Medium',
                            title: 'Tracking an Oxygen Molecule from Lung Alveoli to Brain',
                            problem: 'List the exact anatomical structures an oxygen molecule passes through after entering lung capillaries until reaching the brain.',
                            solution: 'Pulmonary Venules/Veins -> Left Atrium -> Bicuspid (Mitral) Valve -> Left Ventricle -> Aortic Valve -> Aorta -> Carotid Artery -> Cerebral Capillaries.',
                            explanation: 'Notice it bypasses the entire right side of the heart on this half of the loop!'
                        },
                        {
                            level: 'Level 4: Applied',
                            title: 'Effect of a Septal Defect ("Hole in the Heart")',
                            problem: 'If a newborn has an opening in the interventricular septum, how does blood oxygen delivery change?',
                            solution: 'High-pressure oxygenated blood in the Left Ventricle leaks across the hole into the lower-pressure Right Ventricle, mixing oxygenated and deoxygenated blood and forcing the lungs to work overtime.',
                            explanation: 'Mixing reduces oxygen efficiency sent to body tissues and increases pulmonary blood pressure.'
                        },
                        {
                            level: 'Level 5: Electrical Control',
                            title: 'Why Does the AV Node Briefly Pause the Electrical Impulse?',
                            problem: 'In cardiac electrical conduction (SA Node -> AV Node -> Bundle of His -> Purkinje Fibers), why is there a ~0.1s delay at the AV node?',
                            solution: 'This tiny pause gives the upper Atria enough time to finish squeezing all their blood downward into the Ventricles BEFORE the Ventricles contract upward.',
                            explanation: 'Without the AV delay, atria and ventricles would contract together and pump inefficiently.'
                        }
                    ]
                }
            },
            {
                id: 'notes',
                stageNumber: 6,
                title: 'Key Comparisons, Note Points & Memory Aids',
                pedagogy: 'Structured Revision Matrix',
                voiceNarration: 'Here is your crisp side-by-side comparison table contrasting arteries versus veins and pulmonary versus systemic loops — two topics that appear in nearly every biology test.',
                content: {
                    comparisonTable: [
                        { feature: 'Direction vs Heart', columnA: 'Arteries: Carry blood AWAY from heart', columnB: 'Veins: Carry blood TOWARD heart' },
                        { feature: 'Wall Thickness', columnA: 'Thick, elastic, muscular walls (high pressure)', columnB: 'Thinner walls with larger internal lumen' },
                        { feature: 'Internal Valves', columnA: 'Absent (except Aortic/Pulmonary exits)', columnB: 'Present along limbs to prevent backflow' },
                        { feature: 'Oxygen Exception', columnA: 'Pulmonary Artery carries O2-poor blood', columnB: 'Pulmonary Vein carries O2-rich blood' }
                    ],
                    notePoints: [
                        'Normal Adult Resting Heart Rate: 60–100 beats per minute (~72 bpm average).',
                        'Cardiac Output Formula: Cardiac Output = Heart Rate (bpm) x Stroke Volume (ml/beat) ≈ 5 Liters/min at rest.',
                        'Blood Pressure Normal Reading: 120 / 80 mmHg (Systolic / Diastolic).',
                        'Electrical Pathway Order: SA Node -> AV Node -> Bundle of His -> Left/Right Bundle Branches -> Purkinje Fibers.'
                    ],
                    mnemonics: [
                        'Valves on Right vs Left: "TRY (Tricuspid = Right) before you BUY (Bicuspid = Left)".',
                        'Arteries vs Veins: "A = Away from heart; V = Visits/Returns to heart".'
                    ]
                }
            },
            {
                id: 'mistakes',
                stageNumber: 7,
                title: 'Common Conceptual Traps & Exam Misconceptions',
                pedagogy: 'Exam Error Prevention',
                voiceNarration: 'Watch out for these classic exam traps. Many students lose easy marks by assuming every artery carries oxygen-rich blood or by confusing which sound comes from which valve.',
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Trap 1: "All Arteries Carry Oxygenated Blood"',
                            wrongCode: 'Wrong Assumption: Arteries = Oxygenated Blood; Veins = Deoxygenated Blood.',
                            rightCode: 'Accurate Rule: Arteries carry blood AWAY from the heart; Veins carry blood TOWARD the heart. The Pulmonary Artery leaves the Right Ventricle carrying O2-poor blood, and Pulmonary Veins carry O2-rich blood.',
                            consequence: 'Causes inverted arrows and wrong vessel labels on heart anatomy diagrams.',
                            preventionTip: 'Define vessels strictly by FLOW DIRECTION ("A = Away"), not oxygen color.'
                        },
                        {
                            mistakeTitle: 'Trap 2: Confusing Bicuspid and Tricuspid Sides',
                            wrongCode: 'Wrong Assumption: Right side has 2 flaps (Bicuspid), Left side has 3 flaps (Tricuspid).',
                            rightCode: 'Accurate Rule: Blood hits the Right side first ("TRY" Tricuspid = 3 flaps on the right) and later reaches the Left side ("BI" Bicuspid/Mitral = 2 flaps on the left).',
                            consequence: 'Misidentifying heart murmur valve locations on clinical or anatomy diagrams.',
                            preventionTip: 'Remember: "Try (3) Right -> Bi (2) Left".'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 8,
                title: 'Checkup Questions Arena: Test Your Mastery',
                pedagogy: 'End-of-Topic Checkup Quiz',
                voiceNarration: 'Now let us check how clearly everything clicked. Try these five checkup questions, and if any answer slips, I will pinpoint why right away.',
                content: {
                    questions: [
                        {
                            id: 'heart_q1',
                            question: 'Which blood vessel brings freshly oxygenated blood FROM the lungs INTO the Left Atrium?',
                            options: ['Pulmonary Artery', 'Pulmonary Vein', 'Superior Vena Cava', 'Aorta'],
                            correctIndex: 1,
                            explanation: 'Because the blood travels TOWARD the heart, the vessel is a Vein — specifically the Pulmonary Veins carrying oxygen-rich blood from lungs to Left Atrium.',
                            misconceptionMap: {
                                0: 'Confusing vessel flow direction: Pulmonary Artery takes O2-poor blood away from Right Ventricle to lungs',
                                2: 'Vena Cava returns deoxygenated blood from body to Right Atrium',
                                3: 'Aorta pumps blood out of Left Ventricle to the body'
                            }
                        },
                        {
                            id: 'heart_q2',
                            question: 'Why does the Left Ventricle possess the thickest muscular wall among all four heart chambers?',
                            options: [
                                'Because it stores extra oxygen inside its muscle',
                                'Because it pumps blood into the systemic circuit against high resistance to reach the entire body',
                                'Because it sits directly under the collarbone',
                                'Because it beats twice as fast as the Right Ventricle'
                            ],
                            correctIndex: 1,
                            explanation: 'All chambers beat at the same rate, but the Left Ventricle must push blood throughout the whole body (head to toe), requiring ~3x thicker myocardium.',
                            misconceptionMap: {
                                3: 'All four chambers contract symmetrically per beat driven by the SA node; wall thickness reflects pressure load, not beat frequency'
                            }
                        },
                        {
                            id: 'heart_q3',
                            question: 'Which valve separates the Right Atrium from the Right Ventricle?',
                            options: ['Bicuspid (Mitral) Valve', 'Tricuspid Valve', 'Aortic Semilunar Valve', 'Pulmonary Semilunar Valve'],
                            correctIndex: 1,
                            explanation: 'The Tricuspid Valve (three cusps/flaps) guards the opening between Right Atrium and Right Ventricle.',
                            misconceptionMap: {
                                0: 'Confusing Left AV (Bicuspid/Mitral) with Right AV (Tricuspid)'
                            }
                        },
                        {
                            id: 'heart_q4',
                            question: 'What directly produces the first heart sound ("Lub" / S1)?',
                            options: [
                                'Air rushing into the lungs',
                                'Closure of the AV valves (Tricuspid and Mitral) as ventricles start contracting',
                                'Opening of the Aorta',
                                'Contraction of the Vena Cava'
                            ],
                            correctIndex: 1,
                            explanation: 'S1 ("Lub") is created by vibration from sudden closure of the Tricuspid and Bicuspid (Mitral) valves at the onset of ventricular systole.',
                            misconceptionMap: {
                                2: 'Opening of normal healthy valves is nearly silent; CLOSURE causes heart sounds'
                            }
                        },
                        {
                            id: 'heart_q5',
                            question: 'Which structure initiates the normal electrical heartbeat impulse ("natural pacemaker")?',
                            options: ['Purkinje Fibers', 'Atrioventricular (AV) Node', 'Sinoatrial (SA) Node', 'Bundle of His'],
                            correctIndex: 2,
                            explanation: 'Located in the upper wall of the Right Atrium, the SA Node self-fires rhythmically (~72/min) to trigger each heartbeat before signaling the AV Node.',
                            misconceptionMap: {
                                1: 'AV node conducts and delays the impulse from the SA node; SA node is the primary pacemaker'
                            }
                        }
                    ]
                }
            },
            {
                id: 'summary',
                stageNumber: 9,
                title: 'Quick Revision Cheat Sheet & Note Summary',
                pedagogy: '5 Key Takeaways & Summary Table',
                voiceNarration: 'Well done completing the Human Heart! Review these five golden rules and your summary chart before moving on to Blood Pressure or Respiratory Gas Exchange.',
                content: {
                    goldenRules: [
                        'Rule 1: Right Side = Deoxygenated blood pumped to Lungs (Pulmonary); Left Side = Oxygenated blood pumped to Body (Systemic).',
                        'Rule 2: Arteries go Away from the heart; Veins go Toward the heart ("A = Away").',
                        'Rule 3: Flow order through right side -> Lungs -> left side -> Aorta -> Body.',
                        'Rule 4: Left Ventricle has the thickest wall (~3x) to power whole-body circulation.',
                        'Rule 5: Valves snap shut to prevent backward flow, creating "Lub-Dub" sounds.'
                    ],
                    cheatSheet: [
                        { property: 'Chambers (4)', cost: 'RA, RV (Right) | LA, LV (Left)' },
                        { property: 'Valves (4)', cost: 'Tricuspid, Pulmonary, Bicuspid (Mitral), Aortic' },
                        { property: 'Pacemaker Order', cost: 'SA Node -> AV Node -> Bundle of His -> Purkinje' },
                        { property: 'Normal Resting Rate & BP', cost: '~72 bpm | ~120/80 mmHg' }
                    ],
                    nextTopicsToExplore: ['Cardiac Cycle & ECG Waves (P-QRS-T)', 'Respiratory Gas Exchange in Alveoli', 'Blood Vessels & Capillaries']
                }
            }
        ]
    },

    'linked_lists': {
        topic: 'Linked Lists (Singly & Doubly)',
        domainCategory: 'visual_cs_architecture',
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
                voiceNarration: 'Now let us examine the runtime dry run. When inserting a node at the head, notice how pointers mutate in exact order without dropping references.',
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
                voiceNarration: 'Imagine a physical scavenger hunt. In an array, friends sit in adjacent numbered lockers. In a linked list, each friend hands you a note pointing to the address of the next friend across town.',
                content: {
                    analogyTitle: 'The Treasure Hunt Sticky-Note Chain',
                    analogyDescription: 'In an array, 10 friends sit in adjacent cinema seats 1 through 10. If someone new wants seat 1, all 10 friends must shift over one seat! In a Linked List, friends are scattered across the city in different coffee shops. Friend A holds a scrap of paper reading "Friend B is at Cafe 42". Inserting someone requires only handing out one new scrap of paper!',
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
                title: 'Visual Architecture & Labeled Memory Diagram',
                pedagogy: 'Mermaid Interactive Layout',
                voiceNarration: 'Observe this memory architecture diagram. Non-contiguous heap blocks stay linked strictly through unidirectional address pointers.',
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
                    caption: 'Dynamic Memory Layout: Nodes reside at arbitrary heap addresses and form a logical sequence through pointers.',
                    diagramLabels: [
                        { label: 'Head Pointer', role: 'Entry address pointing to first Node (0x1000)' },
                        { label: 'Data + Next Fields', role: 'Each node pairs a payload with the memory address of its successor' },
                        { label: 'NULL Sentinel', role: 'Terminates traversal safely without out-of-bounds reads' }
                    ]
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Worked Proof (5 Graduated Problems)',
                pedagogy: 'Tiered Mastery (Basic to Hard)',
                voiceNarration: 'Let us walk through five graduated proofs, from basic node traversal up to cycle detection with Floyd’s Tortoise and Hare.',
                content: {
                    problems: [
                        {
                            level: 'Level 1: Basic',
                            title: 'Traverse and Print Nodes',
                            problem: 'Given the head of a linked list, visit each node and print its data without mutating the structure.',
                            solution: 'Initialize curr = head. While curr != NULL, print curr->data, then advance curr = curr->next.',
                            explanation: 'Runs in O(N) time with O(1) auxiliary space. The curr pointer protects head from being lost.'
                        },
                        {
                            level: 'Level 2: Easy',
                            title: 'Insert at Beginning (Prepend)',
                            problem: 'Insert a new node with value X as the new first element in O(1) time.',
                            solution: 'newNode->next = head; head = newNode;',
                            explanation: 'Order matters! Setting head = newNode first erases access to the rest of the list.'
                        },
                        {
                            level: 'Level 3: Medium',
                            title: 'Reverse a Singly Linked List',
                            problem: 'Reverse all pointers in-place so the tail becomes the new head.',
                            solution: 'Use 3 pointers: prev = NULL, curr = head. Loop: nextNode = curr->next; curr->next = prev; prev = curr; curr = nextNode. Return prev.',
                            explanation: 'Flips each link backward while saving forward reference in O(N) time and O(1) space.'
                        },
                        {
                            level: 'Level 4: Medium-Hard',
                            title: 'Detect Cycle (Floyd\'s Cycle Finding)',
                            problem: 'Determine if a linked list contains a cycle without extra memory.',
                            solution: 'Use slow (+1) and fast (+2) pointers. If slow == fast, a cycle exists; if fast reaches NULL, no cycle exists.',
                            explanation: 'Relative distance decreases by 1 node every step inside the loop, guaranteeing detection in O(N).'
                        },
                        {
                            level: 'Level 5: Hard',
                            title: 'Merge K Sorted Lists',
                            problem: 'Merge K sorted linked lists into one sorted list in O(N log K) time.',
                            solution: 'Insert all K list heads into a Min-Heap. Extract minimum, append to output, push extracted.next into the heap.',
                            explanation: 'The min-heap gives global minimum selection in O(log K) per node.'
                        }
                    ]
                }
            },
            {
                id: 'complexity',
                stageNumber: 6,
                title: 'Deep Mechanics & Complexity Matrix',
                pedagogy: 'GeeksforGeeks Formal Analysis',
                voiceNarration: 'Here is the formal complexity matrix. Notice how linked lists excel at O(1) front insertions while giving up O(1) random indexing.',
                content: {
                    matrix: [
                        { operation: 'Access / Search (k-th element)', best: 'O(1) [Head]', average: 'O(N)', worst: 'O(N)', space: 'O(1)' },
                        { operation: 'Insertion at Head', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Insertion at Tail (with tail ptr)', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Deletion at Head', best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
                        { operation: 'Deletion at Arbitrary Node', best: 'O(1) [if doubly]', average: 'O(N)', worst: 'O(N)', space: 'O(1)' }
                    ],
                    analysisText: 'For 32-bit ints, arrays use 4 bytes/item. On 64-bit systems each node stores 4 bytes data + padding + 8 bytes pointer = 16 bytes, trading memory & cache locality for O(1) structural rewiring.'
                }
            },
            {
                id: 'code',
                stageNumber: 7,
                title: 'Production Multi-Language Code',
                pedagogy: 'Runnable Polyglot Standards',
                voiceNarration: 'Let us inspect clean, production-ready implementations of a Singly Linked List across C++, Java, Python, JavaScript, and Go.',
                content: {
                    languages: {
                        cpp: `// C++20 Clean Singly Linked List Implementation\n#include <iostream>\n\nstruct Node {\n    int data;\n    Node* next;\n    explicit Node(int val) : data(val), next(nullptr) {}\n};\n\nclass LinkedList {\nprivate:\n    Node* head;\npublic:\n    LinkedList() : head(nullptr) {}\n    void insertAtHead(int val) {\n        Node* newNode = new Node(val);\n        newNode->next = head;\n        head = newNode;\n    }\n    void display() const {\n        Node* curr = head;\n        while (curr != nullptr) {\n            std::cout << curr->data << " -> ";\n            curr = curr->next;\n        }\n        std::cout << "NULL\\n";\n    }\n};`,
                        java: `// Java 17 Production Singly Linked List\npublic class SinglyLinkedList {\n    static class Node {\n        int data;\n        Node next;\n        Node(int data) { this.data = data; this.next = null; }\n    }\n    private Node head = null;\n    public void insertAtHead(int val) {\n        Node newNode = new Node(val);\n        newNode.next = head;\n        head = newNode;\n    }\n}`,
                        python: `# Python 3 Type-Annotated Singly Linked List\nfrom typing import Optional\n\nclass Node:\n    def __init__(self, data: int) -> None:\n        self.data: int = data\n        self.next: Optional['Node'] = None\n\nclass LinkedList:\n    def __init__(self) -> None:\n        self.head: Optional[Node] = None\n\n    def insert_at_head(self, val: int) -> None:\n        new_node = Node(val)\n        new_node.next = self.head\n        self.head = new_node`,
                        javascript: `// Modern ES6+ Singly Linked List\nclass Node {\n    constructor(data) { this.data = data; this.next = null; }\n}\n\nclass LinkedList {\n    constructor() { this.head = null; }\n    insertAtHead(val) {\n        const newNode = new Node(val);\n        newNode.next = this.head;\n        this.head = newNode;\n    }\n}`,
                        go: `// Go Idiomatic Singly Linked List\npackage main\nimport "fmt"\n\ntype Node struct {\n    Data int\n    Next *Node\n}\n\nfunc insertAtHead(head *Node, val int) *Node {\n    return &Node{Data: val, Next: head}\n}`
                    }
                }
            },
            {
                id: 'mistakes',
                stageNumber: 8,
                title: 'Failure Lab & Common Gotchas',
                pedagogy: 'Mistake Forensics & Anti-Patterns',
                voiceNarration: 'Watch closely for these two classic pointer mistakes that cause crashes and leaks in linked list code.',
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Losing the Downstream Chain (Premature Head Reassignment)',
                            wrongCode: '// ❌ WRONG: Head reassigned before preserving next!\nhead = newNode;\nnewNode->next = head;',
                            rightCode: '// ✔️ CORRECT: Stitch the successor first\nnewNode->next = head;\nhead = newNode;',
                            consequence: 'Creates a self-loop while leaking the rest of the existing list.',
                            preventionTip: 'Always connect newNode->next before updating head.'
                        },
                        {
                            mistakeTitle: 'Dereferencing NULL in Traversal Condition',
                            wrongCode: '// ❌ WRONG: Crashes if list is empty\nwhile (curr->next != NULL) { curr = curr->next; }',
                            rightCode: '// ✔️ CORRECT: Check curr itself first\nwhile (curr != NULL) { curr = curr->next; }',
                            consequence: 'Segmentation fault / NullPointerException when head is NULL.',
                            preventionTip: 'Verify curr != NULL before reading curr->next.'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 9,
                title: 'Checkpoint Arena (5 Interactive MCQs)',
                pedagogy: 'Misconception Diagnostic Evaluation',
                voiceNarration: 'Test your intuition with five quick checkup questions on pointers, cache locality, and cycle detection.',
                content: {
                    questions: [
                        {
                            id: 'q1',
                            question: 'What is the worst-case time complexity to access the k-th node in a singly linked list with N elements?',
                            options: ['O(1)', 'O(log N)', 'O(k) which is O(N)', 'O(N^2)'],
                            correctIndex: 2,
                            explanation: 'Unlike arrays, a linked list must sequentially follow pointers from head through k nodes, taking O(k) ~ O(N).',
                            misconceptionMap: {
                                0: 'Assuming linked lists have random-access indexing like arrays',
                                1: 'Confusing linked lists with binary search trees'
                            }
                        },
                        {
                            id: 'q2',
                            question: 'What happens when executing "newNode->next = head; head = newNode;" on an empty list (head == NULL)?',
                            options: ['Segmentation fault because head is NULL', 'Correctly inserts newNode with next = NULL and becomes head', 'Infinite recursion', 'Heap corruption'],
                            correctIndex: 1,
                            explanation: 'newNode->next safely receives NULL and head becomes newNode without needing a special branch.',
                            misconceptionMap: {
                                0: 'Assuming assigning NULL crashes; only dereferencing NULL crashes'
                            }
                        },
                        {
                            id: 'q3',
                            question: 'Why does iterating an array tend to be faster in hardware than iterating an equally sized linked list?',
                            options: ['Arrays use less power', 'Spatial locality allows CPU cache lines to prefetch contiguous elements', 'Pointers take 0 bytes', 'Nodes live in ROM'],
                            correctIndex: 1,
                            explanation: 'Contiguous arrays benefit from CPU cache prefetching; scattered heap nodes cause frequent cache misses.',
                            misconceptionMap: {
                                2: 'Believing pointers carry zero overhead'
                            }
                        },
                        {
                            id: 'q4',
                            question: 'In Floyd\'s cycle detection algorithm, why must the fast pointer (2 steps) catch the slow pointer (1 step)?',
                            options: ['Fast skips cycles', 'Relative gap shrinks by 1 node each iteration inside a cycle', 'Both pause at tail', 'Pointers reverse'],
                            correctIndex: 1,
                            explanation: 'Relative velocity is (2 - 1) = 1 node per tick, reducing distance modulo cycle length down to 0.',
                            misconceptionMap: {
                                0: 'Thinking a +2 pointer can hop over a +1 pointer forever on discrete nodes'
                            }
                        },
                        {
                            id: 'q5',
                            question: 'What is the main trade-off of a Doubly Linked List compared to a Singly Linked List?',
                            options: ['Cannot traverse backward', 'Extra memory overhead storing both prev and next pointers per node', 'Cannot prepend at head', 'Cannot run in C++'],
                            correctIndex: 1,
                            explanation: 'Every node stores two pointer references (prev & next), doubling pointer memory cost.',
                            misconceptionMap: {
                                0: 'Doubly linked lists specifically enable backward traversal'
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
                voiceNarration: 'Well done! Keep these five Golden Rules in mind as you advance to Stacks, Queues, and Trees.',
                content: {
                    goldenRules: [
                        'Rule 1: Always attach newNode->next before reassigning head.',
                        'Rule 2: Guard curr != NULL before accessing curr->next.',
                        'Rule 3: Free memory using a temporary next pointer in manual-memory languages.',
                        'Rule 4: Use a Dummy Sentinel node to simplify head-removal edge cases.',
                        'Rule 5: Fast/Slow pointers solve cycle & midpoint problems in O(1) space.'
                    ],
                    cheatSheet: [
                        { property: 'Head Insert / Delete', cost: 'O(1) Time | O(1) Space' },
                        { property: 'Search / Access', cost: 'O(N) Time | O(1) Space' },
                        { property: 'Cache Locality', cost: 'Low (non-contiguous heap nodes)' }
                    ],
                    nextTopicsToExplore: ['Stacks & Queues', 'Binary Search Trees (BST)', 'LRU Cache (Doubly Linked List + HashMap)']
                }
            }
        ]
    },

    'binary_search': {
        topic: 'Binary Search & Monotonic Space',
        domainCategory: 'pure_coding',
        stages: [
            {
                id: 'fundamentals',
                stageNumber: 1,
                title: 'Core Concept & Syntax Blueprint',
                pedagogy: 'W3Schools Standard',
                voiceNarration: 'Welcome to Binary Search. It halves a sorted search space on every step using three indices: low, mid, and high. Let us walk through its loop guard and overflow-safe midpoint formula.',
                content: {
                    blueprint: 'int binarySearch(const std::vector<int>& arr, int target) {\n    int low = 0;\n    int high = static_cast<int>(arr.size()) - 1;\n    while (low <= high) {\n        int mid = low + (high - low) / 2; // Prevents 32-bit overflow\n        if (arr[mid] == target) return mid;\n        else if (arr[mid] < target) low = mid + 1;\n        else high = mid - 1;\n    }\n    return -1;\n}',
                    parameters: [
                        { name: 'arr', type: 'Sorted Array / Vector', purpose: 'Input collection sorted in non-decreasing order' },
                        { name: 'target', type: 'Value (int / comparable)', purpose: 'Element sought within the monotonic space' }
                    ],
                    preconditions: [
                        'Dataset must be sorted or follow a monotonic boolean predicate',
                        'O(1) random index access (arrays/vectors, not singly linked lists)'
                    ],
                    lineByLineExplanation: [
                        { line: 'int mid = low + (high - low) / 2;', explanation: 'Avoids signed 32-bit overflow when low + high > INT_MAX.' },
                        { line: 'if (arr[mid] < target) low = mid + 1;', explanation: 'Discards left half including mid safely.' }
                    ]
                }
            },
            {
                id: 'intuition',
                stageNumber: 2,
                title: 'Mental Blueprint & State Dry-Run',
                pedagogy: 'GeeksforGeeks Standard',
                voiceNarration: 'Watch the closed interval [low, high] cut itself in half on every iteration while searching for 23.',
                content: {
                    invariant: 'Invariant: If target exists in arr, it must lie inside [low, high].',
                    traceTable: {
                        headers: ['Iteration', 'Low', 'High', 'Mid', 'Arr[Mid]', 'Decision', 'Next Range'],
                        rows: [
                            ['1', '0', '6', '3', '16', '16 < 23 -> discard left', '[4..6]'],
                            ['2', '4', '6', '5', '31', '31 > 23 -> discard right', '[4..4]'],
                            ['3', '4', '4', '4', '23', 'Match!', 'Return 4']
                        ]
                    },
                    stateVariables: [
                        { name: 'low', description: 'Inclusive left boundary' },
                        { name: 'high', description: 'Inclusive right boundary' },
                        { name: 'mid', description: 'Center probe dividing window in half' }
                    ]
                }
            },
            {
                id: 'analogy',
                stageNumber: 3,
                title: 'The Feynman Physical Bridge',
                pedagogy: 'Feynman Technique',
                voiceNarration: 'Think of looking up "Smith" in a 1000-page alphabetized dictionary: you open straight to page 500 and eliminate half the book with one glance.',
                content: {
                    analogyTitle: 'The Thick Dictionary Split',
                    analogyDescription: 'Opening right to the middle page immediately eliminates 500 wrong pages at once. In ~20 checks you can pinpoint 1 entry out of 1,000,000!',
                    conceptMappingTable: [
                        { realWorld: 'Alphabetized pages', csConcept: 'Monotonically Sorted Array' },
                        { realWorld: 'Center page check', csConcept: 'Midpoint comparison' },
                        { realWorld: 'Discarding one full half', csConcept: 'O(log2 N) Halving' }
                    ]
                }
            },
            {
                id: 'visual',
                stageNumber: 4,
                title: 'Visual Architecture & State Machine',
                pedagogy: 'Mermaid State Diagram',
                voiceNarration: 'Here is the three-branch comparison flow executed at each iteration.',
                content: {
                    diagramType: 'mermaid',
                    mermaidCode: `graph TD
    Start["Range: [low ... high]"] --> Check{"low <= high ?"}
    Check -- No --> NotFound["Return -1"]
    Check -- Yes --> Mid["mid = low + (high - low)/2"]
    Mid --> Comp{"arr[mid] vs target"}
    Comp -- "Equal" --> Found["Return mid"]
    Comp -- "< target" --> Right["low = mid + 1"]
    Comp -- "> target" --> Left["high = mid - 1"]
    Right --> Check
    Left --> Check`,
                    caption: 'Logarithmic search loop eliminating 50% of candidates per check.'
                }
            },
            {
                id: 'examples',
                stageNumber: 5,
                title: 'Worked Proof (5 Graduated Problems)',
                pedagogy: 'Tiered Mastery (Basic to Hard)',
                voiceNarration: 'Let us explore five graduated applications from exact match to binary search on an answer space.',
                content: {
                    problems: [
                        { level: 'Level 1: Basic', title: 'Exact Match Index', problem: 'Find index of target in sorted unique integers.', solution: 'Loop while(low <= high) updating mid.', explanation: 'O(log N) time, O(1) space.' },
                        { level: 'Level 2: Easy', title: 'Lower Bound (>= Target)', problem: 'Find first index with arr[i] >= target.', solution: 'On arr[mid] >= target save ans = mid, move high = mid - 1.', explanation: 'Keeps scanning left after match.' },
                        { level: 'Level 3: Medium', title: 'Search in Rotated Sorted Array', problem: 'Locate target in pivoted sorted array.', solution: 'Identify which half around mid is strictly sorted and check bounds.', explanation: 'One side of mid is always sorted.' },
                        { level: 'Level 4: Medium-Hard', title: 'Integer Square Root', problem: 'Compute floor(sqrt(X)) without sqrt().', solution: 'Binary search m in [1..X] checking m <= X / m.', explanation: 'Monotonic predicate f(m) = (m^2 <= X).' },
                        { level: 'Level 5: Hard', title: 'Minimum Ship Capacity in D Days', problem: 'Minimize max daily cargo load for D days.', solution: 'Binary search answer capacity [max..sum] with greedy feasibility check.', explanation: 'Monotonic feasibility gives O(N log Sum).' }
                    ]
                }
            },
            {
                id: 'complexity',
                stageNumber: 6,
                title: 'Deep Mechanics & Complexity Matrix',
                pedagogy: 'GeeksforGeeks Formal Analysis',
                voiceNarration: 'Recurrence T(N) = T(N/2) + O(1) resolves to Theta(log N) time and O(1) iterative space.',
                content: {
                    matrix: [
                        { operation: 'Best Case Time', best: 'O(1)', average: 'Target lands at midpoint', worst: '-', space: 'O(1)' },
                        { operation: 'Average / Worst Time', best: 'O(log N)', average: 'Logarithmic halving', worst: 'O(log N)', space: 'O(1)' },
                        { operation: 'Iterative Space', best: 'O(1)', average: '3 integers', worst: 'O(1)', space: 'O(1)' }
                    ],
                    analysisText: 'For 1 billion elements, log2(10^9) is roughly 30 comparisons.'
                }
            },
            {
                id: 'code',
                stageNumber: 7,
                title: 'Production Multi-Language Code',
                pedagogy: 'Runnable Polyglot Standards',
                voiceNarration: 'Let us inspect overflow-safe implementations in C++, Java, Python, JavaScript, and Go.',
                content: {
                    languages: {
                        cpp: `int binarySearch(const std::vector<int>& arr, int target) {\n    int low = 0, high = static_cast<int>(arr.size()) - 1;\n    while (low <= high) {\n        int mid = low + (high - low) / 2;\n        if (arr[mid] == target) return mid;\n        if (arr[mid] < target) low = mid + 1;\n        else high = mid - 1;\n    }\n    return -1;\n}`,
                        java: `public static int search(int[] arr, int target) {\n    int low = 0, high = arr.length - 1;\n    while (low <= high) {\n        int mid = low + (high - low) / 2;\n        if (arr[mid] == target) return mid;\n        if (arr[mid] < target) low = mid + 1;\n        else high = mid - 1;\n    }\n    return -1;\n}`,
                        python: `def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = low + (high - low) // 2\n        if arr[mid] == target: return mid\n        elif arr[mid] < target: low = mid + 1\n        else: high = mid - 1\n    return -1`,
                        javascript: `function binarySearch(arr, target) {\n    let low = 0, high = arr.length - 1;\n    while (low <= high) {\n        const mid = (low + (high - low) / 2) | 0;\n        if (arr[mid] === target) return mid;\n        if (arr[mid] < target) low = mid + 1;\n        else high = mid - 1;\n    }\n    return -1;\n}`,
                        go: `func binarySearch(arr []int, target int) int {\n    low, high := 0, len(arr)-1\n    for low <= high {\n        mid := low + (high-low)/2\n        if arr[mid] == target { return mid }\n        if arr[mid] < target { low = mid + 1 } else { high = mid - 1 }\n    }\n    return -1\n}`
                    }
                }
            },
            {
                id: 'mistakes',
                stageNumber: 8,
                title: 'Failure Lab & Common Gotchas',
                pedagogy: 'Mistake Forensics & Anti-Patterns',
                voiceNarration: 'Avoid signed integer overflow in mid and infinite loops from forgetting +1/-1 updates.',
                content: {
                    gotchas: [
                        {
                            mistakeTitle: 'Integer Overflow in Midpoint Calculation',
                            wrongCode: 'int mid = (low + high) / 2; // Can overflow 32-bit int!',
                            rightCode: 'int mid = low + (high - low) / 2;',
                            consequence: 'Sum wraps negative and throws IndexOutOfBounds.',
                            preventionTip: 'Always write low + (high - low) / 2.'
                        },
                        {
                            mistakeTitle: 'Infinite Loop via Missing +1 / -1',
                            wrongCode: 'if (arr[mid] < target) low = mid; // Stuck when low + 1 == high!',
                            rightCode: 'if (arr[mid] < target) low = mid + 1;',
                            consequence: 'Window stops shrinking when low == mid, hanging forever.',
                            preventionTip: 'Exclude already-tested mid with +1 or -1.'
                        }
                    ]
                }
            },
            {
                id: 'practice',
                stageNumber: 9,
                title: 'Checkpoint Arena (5 Interactive MCQs)',
                pedagogy: 'Misconception Diagnostic Evaluation',
                voiceNarration: 'Check your mastery of binary search boundaries and space complexity with these five questions.',
                content: {
                    questions: [
                        { id: 'q1', question: 'Max comparisons binary search makes on 1,024 items if target is absent?', options: ['10', '1,024', '512', '11'], correctIndex: 3, explanation: 'floor(log2(1024)) + 1 = 11 comparisons.', misconceptionMap: { 2: 'Linear half check assumption' } },
                        { id: 'q2', question: 'Can standard Singly Linked Lists use binary search in O(log N)?', options: ['Yes', 'No, finding midpoint takes O(N) making total O(N)', 'Yes in C++', 'Only reversed'], correctIndex: 1, explanation: 'No O(1) random access to middle pointer.', misconceptionMap: { 0: 'Ignoring memory access model' } },
                        { id: 'q3', question: 'Why use while(low <= high) rather than < ?', options: ['Style', 'Checks final 1-element case when low == high', 'Compiler flag', 'Sorting'], correctIndex: 1, explanation: 'Stops premature exit when interval shrinks to 1 item.', misconceptionMap: { 0: 'Missing single-element boundary case' } },
                        { id: 'q4', question: 'In rotated sorted array, how to confirm [low..mid] is sorted?', options: ['arr[low] <= arr[mid]', 'low == high', 'arr[mid] == 0', 'even size'], correctIndex: 0, explanation: 'No rotation cliff lies between low and mid when arr[low] <= arr[mid].', misconceptionMap: { 1: 'Confusing termination with sorted half' } },
                        { id: 'q5', question: 'Space complexity of iterative binary search?', options: ['O(N)', 'O(log N)', 'O(1)', 'O(N log N)'], correctIndex: 2, explanation: 'Uses constant space for low, high, and mid.', misconceptionMap: { 1: 'Confusing iterative with recursive stack frames' } }
                    ]
                }
            },
            {
                id: 'summary',
                stageNumber: 10,
                title: 'Mastery Map & Cheat Sheet',
                pedagogy: '5 Golden Rules & Next Steps',
                voiceNarration: 'Mastery achieved! Remember binary search solves any monotonic true/false predicate problem in logarithmic time.',
                content: {
                    goldenRules: [
                        'Rule 1: Binary search fits any monotonic predicate, not just sorted arrays.',
                        'Rule 2: Prevent overflow with mid = low + (high - low) / 2.',
                        'Rule 3: Use while(low <= high) to include 1-element intervals.',
                        'Rule 4: Advance by mid + 1 / mid - 1 to ensure termination.',
                        'Rule 5: Binary Search on Answer simplifies optimization bounds.'
                    ],
                    cheatSheet: [
                        { property: 'Time Complexity', cost: 'O(log N) Worst/Avg | O(1) Best' },
                        { property: 'Iterative Space', cost: 'O(1)' }
                    ],
                    nextTopicsToExplore: ['Two Pointers', 'Binary Search Trees', 'Ternary Search']
                }
            }
        ]
    }
};

function detectTechSubdomain(topic = '') {
    const t = (topic || '').toLowerCase();
    if (/(sql|database|query|table|index|postgres|mongo|crud|schema|join|normali)/.test(t)) return 'database';
    if (/(web|react|javascript|js|html|css|frontend|node|api|http|rest|router|redux)/.test(t)) return 'web_development';
    if (/(python|data|machine learning|ai|model|pandas|neural|numpy|classification|regression)/.test(t)) return 'data_ai';
    if (/(os|operating system|thread|process|memory|cpu|concurrency|mutex|deadlock|linux)/.test(t)) return 'systems';
    return 'algorithms';
}

function buildNonCodingCurriculum(topicStr, domainProfile) {
    const titleCase = (topicStr || 'Core Subject Concept')
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    const isBio = domainProfile?.category === 'anatomy_biology';

    const labels = isBio
        ? [
            { label: 'Core Structure / Organ', role: 'Primary biological unit carrying out the essential physiological role' },
            { label: 'Input / Sensory / Nutrient Supply', role: 'Brings raw materials, signals, or blood into the structure' },
            { label: 'Regulation / Feedback Control', role: 'Maintains homeostasis and healthy internal balance' },
            { label: 'Output / Functional Product', role: 'Delivers transformed energy, oxygen, or signal downstream' }
        ]
        : [
            { label: '1. Core Concept Definition', role: `Foundational principle governing ${titleCase}` },
            { label: '2. Key Factors / Inputs', role: `Drivers and conditions shaping how ${titleCase} operates` },
            { label: '3. Mechanism / Transition', role: `Step-by-step cause-and-effect process inside ${titleCase}` },
            { label: '4. Measurable Outcome', role: `Observable real-world result and key exam takeaway` }
        ];

    const stages = [
        {
            id: 'fundamentals',
            stageNumber: 1,
            title: `Core Overview & Key Note Points: ${titleCase}`,
            pedagogy: 'Concept Definition & Note Points',
            voiceNarration: `Let us start building a crystal-clear understanding of ${titleCase}. Before we look at diagrams or examples, let us nail down the core definition and the key note points you actually need to remember.`,
            content: {
                definition: `${titleCase} is a foundational concept understood most clearly by breaking it into its primary parts, how those parts interact step by step, and what outcome they produce in the real world.`,
                notePoints: [
                    `Core Idea: Focus first on WHY ${titleCase} exists and what problem or function it performs.`,
                    'Structure -> Function Rule: Every structural part directly supports a measurable role.',
                    'Master the cause-and-effect sequence rather than memorizing disconnected definitions.',
                    `Compare how ${titleCase} behaves under normal conditions versus stressed or edge conditions.`
                ],
                parameters: [
                    { name: 'Primary Function', type: 'Core Role', purpose: `Describes the main purpose and outcome of ${titleCase}` },
                    { name: 'Key Components', type: 'Structural Elements', purpose: 'Distinct labeled parts working together in sequence' },
                    { name: 'Governing Principle', type: 'Mechanism', purpose: 'Explains the causal rule connecting input to result' }
                ],
                diagramLabels: labels
            }
        },
        {
            id: 'intuition',
            stageNumber: 2,
            title: `Step-by-Step Mechanism: How ${titleCase} Works`,
            pedagogy: 'Sequential Process Breakdown',
            voiceNarration: `Now let us walk through how ${titleCase} unfolds step by step, so you can picture the exact chain reaction from start to finish.`,
            content: {
                invariant: `Key Organizing Principle: Every stage in ${titleCase} follows an orderly cause-and-effect flow where earlier inputs enable later outcomes.`,
                traceTable: {
                    headers: ['Stage', 'Phase', 'Active Component', 'What Happens', 'Immediate Result'],
                    rows: [
                        ['1', 'Initiation / Entry', 'Input / Stimulus', `Triggers the start of ${titleCase}`, 'System primed and active'],
                        ['2', 'Primary Transformation', 'Core Mechanism', `Processes and regulates ${titleCase}`, 'Intermediate state formed'],
                        ['3', 'Output & Feedback', 'Regulatory Output', 'Delivers result and stabilizes balance', 'Balanced cycle complete']
                    ]
                },
                stateVariables: [
                    { name: 'Trigger / Input', description: `What starts or feeds into ${titleCase}` },
                    { name: 'Final Outcome', description: `Observable product or effect achieved by ${titleCase}` }
                ]
            }
        },
        {
            id: 'analogy',
            stageNumber: 3,
            title: 'Real-World Everyday Analogy',
            pedagogy: 'Feynman Intuitive Bridge',
            voiceNarration: `Whenever a textbook makes ${titleCase} sound overly dense, anchor it to a familiar everyday situation first.`,
            content: {
                analogyTitle: `Everyday Picture for ${titleCase}`,
                analogyDescription: `Think of ${titleCase} like a coordinated city relay station: raw supplies arrive through a dedicated entrance gate, undergo organized transformation at clearly labeled workbenches inside, pass through one-way checkpoints so progress never backslides, and exit neatly ready for the next stage.`,
                conceptMappingTable: [
                    { realWorld: 'Entrance Gate & Raw Supplies', csConcept: `Initial Inputs of ${titleCase}` },
                    { realWorld: 'Labeled Inner Workbenches', csConcept: 'Named Functional Components' },
                    { realWorld: 'One-Way Checkpoint Doors', csConcept: 'Regulation & Directional Flow' },
                    { realWorld: 'Finished Delivery & Quality Check', csConcept: 'Final Equilibrium / Output' }
                ]
            }
        },
        {
            id: 'visual',
            stageNumber: 4,
            title: `Labeled Diagram & Structural Map: ${titleCase}`,
            pedagogy: 'Labeled Schematic Diagram',
            voiceNarration: `Take a moment to scan this labeled diagram of ${titleCase}. Follow each numbered block and note its role on the side — visual mapping locks these relationships in memory far faster than plain paragraphs.`,
            content: {
                diagramType: 'mermaid',
                mermaidCode: `flowchart TD
    In["1. Inputs & Trigger\\n(${titleCase})"] --> Core["2. Core Component / Chamber"]
    Core --> Reg{"3. Regulation / Checkpoint"}
    Reg -- "Balanced Flow" --> Out["4. Functional Product / Result"]
    Out -.->|"Feedback Loop"| In
    style In fill:#1d4ed8,stroke:#1e40af,stroke-width:2px,color:#ffffff
    style Core fill:#0f766e,stroke:#115e59,stroke-width:2px,color:#ffffff
    style Reg fill:#d97706,stroke:#92400e,stroke-width:2px,color:#ffffff
    style Out fill:#15803d,stroke:#14532d,stroke-width:2px,color:#ffffff`,
                caption: `Labeled Concept Schematic for ${titleCase} showing flow, checkpoint regulation, and feedback.`,
                diagramLabels: labels,
                notePoints: [
                    `Follow arrows from Step 1 (Input) -> Step 2 (Core Mechanism) -> Step 3 (Regulation) -> Step 4 (Output).`,
                    'Remember both what enters, what gets regulated in the middle, and why the feedback loop maintains balance.'
                ]
            }
        },
        {
            id: 'examples',
            stageNumber: 5,
            title: 'Graduated Applied Scenarios (Basic -> Mastery)',
            pedagogy: 'Real-World & Exam Examples',
            voiceNarration: `Let us walk through five realistic questions and scenarios on ${titleCase}, starting from core identification and working up to diagnostic reasoning.`,
            content: {
                problems: [
                    { level: 'Level 1: Foundation', title: `Identifying Parts of ${titleCase}`, problem: `What are the essential structural components that make up ${titleCase}?`, solution: `Identify the primary entry element, core processing body, and regulatory boundary.`, explanation: 'Knowing names plus roles prevents mix-ups under exam pressure.' },
                    { level: 'Level 2: Function', title: 'Tracing Cause and Effect', problem: `Trace what changes between the start and completion of ${titleCase}.`, solution: 'Track the input state entering step 1 through regulation at step 2 to final output at step 3.', explanation: 'Exam questions frequently test intermediate transitions rather than definitions.' },
                    { level: 'Level 3: Compare & Contrast', title: 'Distinguishing Similar Terms', problem: `How do opposing phases or paired elements inside ${titleCase} differ?`, solution: 'Contrast direction, speed, or condition between paired components (e.g., input vs output pathways).', explanation: 'Structured comparison eliminates half of common multiple-choice distractors.' },
                    { level: 'Level 4: What-If Disruption', title: 'Predicting Failure / Imbalance', problem: `What happens if the regulation or checkpoint step in ${titleCase} breaks down?`, solution: 'Downstream output either drops sharply or flows inefficiently backward, straining earlier stages.', explanation: 'What-if questions verify deep understanding rather than rote memorization.' },
                    { level: 'Level 5: Synthesis', title: 'Connecting to Wider Systems', problem: `How does ${titleCase} interact with neighboring systems or broader topics?`, solution: 'The output produced here feeds directly as an essential input to downstream processes.', explanation: 'Connecting units turns isolated chapters into one coherent mental map.' }
                ]
            }
        },
        {
            id: 'notes',
            stageNumber: 6,
            title: 'Structured Study Notes, Comparisons & Memory Aids',
            pedagogy: 'High-Yield Note Points',
            voiceNarration: `Here are concise study notes and high-yield comparisons tailored for rapid revision on ${titleCase}.`,
            content: {
                comparisonTable: [
                    { feature: 'Primary Goal', columnA: 'Normal Baseline Operation', columnB: 'High-Demand / Stress Response' },
                    { feature: 'Flow Direction', columnA: 'Entry -> Process -> Exit', columnB: 'Feedback & Regulation Loop' },
                    { feature: 'Exam Priority', columnA: 'Diagram Labels & Sequence', columnB: 'Distinguishing Exception Cases' }
                ],
                notePoints: [
                    `Summary Point 1: Always pair every anatomical or conceptual label in ${titleCase} with its specific job.`,
                    'Summary Point 2: Pay special attention to exceptions and directional arrows in diagrams.',
                    'Summary Point 3: Test yourself aloud by explaining the diagram from Step 1 to Step 4 without looking at notes.'
                ],
                mnemonics: [
                    `Study Anchor: "Name -> Flow -> Role -> What If it Stops" covers 95% of exam questions on ${titleCase}.`
                ]
            }
        },
        {
            id: 'mistakes',
            stageNumber: 7,
            title: 'Common Conceptual Traps & Misconceptions',
            pedagogy: 'Mistake Prevention',
            voiceNarration: `Before taking your checkup questions, let us clear up the two biggest traps students usually fall into on ${titleCase}.`,
            content: {
                gotchas: [
                    {
                        mistakeTitle: `Memorizing Labels Without Flow Order in ${titleCase}`,
                        wrongCode: `Wrong Approach: Reading a glossary list in random order without tracing how part A leads to part B.`,
                        rightCode: `Right Approach: Always trace arrows from entry -> center -> output, naming each label's purpose along the path.`,
                        consequence: 'Leads to swapping directional terms on diagram-labeling questions.',
                        preventionTip: 'Sketch a 4-box flow diagram from memory once right after reading.'
                    },
                    {
                        mistakeTitle: 'Confusing Surface Terms with Underlying Mechanism',
                        wrongCode: 'Wrong Approach: Guessing answers solely from everyday word associations.',
                        rightCode: `Right Approach: Anchor decisions to the physical role or structural evidence inside ${titleCase}.`,
                        consequence: 'Triggers subtle multiple-choice distractors.',
                        preventionTip: 'Always ask: "Which step causes which outcome?"'
                    }
                ]
            }
        },
        {
            id: 'practice',
            stageNumber: 8,
            title: `Checkup Questions: Test Your Grip on ${titleCase}`,
            pedagogy: 'End-of-Topic Checkup Quiz',
            voiceNarration: `Awesome progress! Let us check what clicked with a few quick questions on ${titleCase}.`,
            content: {
                questions: [
                    {
                        id: 'concept_q1',
                        question: `Which study strategy gives the strongest grasp of ${titleCase}?`,
                        options: [
                            'Connecting labeled structural parts directly to their cause-and-effect role',
                            'Memorizing isolated buzzwords in alphabetical order',
                            'Skipping diagrams and flow steps completely',
                            'Ignoring feedback and regulatory stages'
                        ],
                        correctIndex: 0,
                        explanation: 'Linking labeled parts to exact sequential roles unlocks deep understanding across diagrams, short answers, and MCQs.',
                        misconceptionMap: { 1: 'Rote memorization breaks down when scenarios rephrase concepts' }
                    },
                    {
                        id: 'concept_q2',
                        question: `In a structured schematic of ${titleCase}, what should every checkpoint or valve-like regulator guarantee?`,
                        options: [
                            'Controlled forward progression without unintended backward mixing',
                            'Random reversal of system flow',
                            'Removing all input signals permanently',
                            'Deleting downstream outputs'
                        ],
                        correctIndex: 0,
                        explanation: 'Checkpoints regulate timing and preserve forward flow without reverse interference.',
                        misconceptionMap: { 1: 'Backflow disrupts normal equilibrium' }
                    },
                    {
                        id: 'concept_q3',
                        question: `Why is checking "What happens if this component stops working?" so valuable while studying ${titleCase}?`,
                        options: [
                            'It reveals the true cause-and-effect importance of that part inside the whole system',
                            'It replaces the need to learn basic names',
                            'It only applies to computer hardware',
                            'It makes concepts harder unnecessarily'
                        ],
                        correctIndex: 0,
                        explanation: 'Cause-and-effect reasoning turns passive reading into true mastery.',
                        misconceptionMap: { 2: 'Fault analysis applies across biology, physics, economics, and every discipline' }
                    }
                ]
            }
        },
        {
            id: 'summary',
            stageNumber: 9,
            title: `Revision Cheat Sheet: ${titleCase}`,
            pedagogy: 'Golden Rules & Key Takeaways',
            voiceNarration: `Great job finishing ${titleCase}! Review these golden takeaways, and whenever you are ready, jump to your checkup quiz or explore the next unit in your study plan.`,
            content: {
                goldenRules: [
                    `Rule 1: Always link every labeled term in ${titleCase} to its exact job.`,
                    'Rule 2: Trace the complete step-by-step sequence from input to equilibrium.',
                    'Rule 3: Distinguish normal operation cleanly from exceptions.',
                    'Rule 4: Teach the labeled diagram aloud in 60 seconds to cement recall.'
                ],
                cheatSheet: [
                    { property: 'Topic', cost: titleCase },
                    { property: 'Learning Mode', cost: 'Labeled Diagram + Structured Note Points' },
                    { property: 'Key Method', cost: 'Structure -> Mechanism -> Comparison -> Checkup Quiz' }
                ],
                nextTopicsToExplore: [`Advanced Cases of ${titleCase}`, 'Comparative Systems Review']
            }
        }
    ];

    if (!domainProfile?.includeDiagram) {
        return {
            topic: titleCase,
            domainCategory: domainProfile?.category || 'general_concept',
            stages: stages.filter(s => s.id !== 'visual').map((s, idx) => ({ ...s, stageNumber: idx + 1 }))
        };
    }

    return {
        topic: titleCase,
        domainCategory: domainProfile?.category || 'general_concept',
        stages
    };
}

function buildGenericCurriculum(topicStr, domainProfile = null) {
    const profile = domainProfile || classifyDomainProfile(topicStr);
    if (!profile.includeCode) {
        return buildNonCodingCurriculum(topicStr, profile);
    }

    const titleCase = (topicStr || 'Core Computing Concept')
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

    const techDomain = detectTechSubdomain(topicStr);
    const DOMAIN_DATA = {
        database: {
            blueprint: `-- SQL Production Blueprint: ${titleCase}\nSELECT id, name, created_at, status\nFROM records\nWHERE status = 'ACTIVE'\nORDER BY created_at DESC\nLIMIT 20;`,
            invariant: 'Database Invariant: ACID transactions guarantee atomicity, consistency, isolation, and durability.',
            analogyTitle: 'The Bank Vault & Transaction Ledger',
            analogyStory: 'Think of a database transaction like transferring $100 between two bank accounts. Either both debit and credit succeed together, or both roll back safely so money never vanishes.',
            analogyMapping: [
                { realWorld: 'Account Card', csConcept: 'Primary Key Record' },
                { realWorld: 'Transaction Journal', csConcept: 'Write-Ahead Log (WAL) / ACID' },
                { realWorld: 'Cabinet Tab Index', csConcept: 'B-Tree Database Index' }
            ],
            mistakeTitle: 'SQL Injection via String Concatenation',
            wrongCode: '// ❌ WRONG: Unescaped concatenation\nconst q = "SELECT * FROM users WHERE email = \'" + input + "\'";',
            correctCode: '// ✔️ CORRECT: Parameterized query\nawait db.query("SELECT * FROM users WHERE email = $1", [input]);',
            q1: 'What is the primary danger of concatenating raw user input directly into a SQL query string?',
            q1Opts: ['SQL Injection attacks that can leak or alter entire tables', 'Slower CPU clock speed', 'Disk fragmentation', 'Port change'],
            q1Exp: 'Concatenation lets user-supplied quotes escape data context and execute arbitrary SQL commands.'
        },
        web_development: {
            blueprint: `// Web API Blueprint: ${titleCase}\nexport async function handleRequest(req) {\n    const data = await req.json();\n    if (!data?.id) return Response.json({ error: 'Missing id' }, { status: 400 });\n    return Response.json({ success: true, id: data.id });\n}`,
            invariant: 'Web Invariant: Server boundaries validate every input and return explicit status codes.',
            analogyTitle: 'The Restaurant Kitchen & Order Tickets',
            analogyStory: 'Diners (Clients) pass structured order tickets through a Waiter (HTTP Request) to the Chef (Backend API), who validates ingredients in storage (Database) before serving a plated response.',
            analogyMapping: [
                { realWorld: 'Diner at Table', csConcept: 'Frontend Client' },
                { realWorld: 'Order Ticket', csConcept: 'HTTP Request & Payload' },
                { realWorld: 'Kitchen Pantry', csConcept: 'Persistent Database' }
            ],
            mistakeTitle: 'Mutating React State Directly',
            wrongCode: '// ❌ WRONG: In-place push misses reference change\nstate.items.push(item);',
            correctCode: '// ✔️ CORRECT: Immutable update\nsetItems(prev => [...prev, item]);',
            q1: 'Why should UI component state in frameworks like React be updated immutably?',
            q1Opts: ['Allows fast shallow reference checks to detect UI updates cleanly', 'Arrays cannot hold objects', 'Reduces Wi-Fi frequency', 'Removes HTML tags'],
            q1Exp: 'Creating a new reference lets reconcilers detect state transitions in O(1).'
        },
        data_ai: {
            blueprint: `# Python ML Pipeline Blueprint: ${titleCase}\nimport numpy as np\n\ndef normalize_features(X: np.ndarray, mean: np.ndarray, std: np.ndarray) -> np.ndarray:\n    return (X - mean) / (std + 1e-8)`,
            invariant: 'ML Invariant: Feature scaling parameters are fit strictly on training data to prevent leakage.',
            analogyTitle: 'The Radio Frequency Tuner',
            analogyStory: 'Training a model resembles tuning an analog dial against static: gradient updates nudge weights steadily toward lower error until signal becomes sharp.',
            analogyMapping: [
                { realWorld: 'Radio Static', csConcept: 'Loss / Prediction Error' },
                { realWorld: 'Frequency Dial', csConcept: 'Weights & Biases' },
                { realWorld: 'Minimizing Static', csConcept: 'Gradient Descent' }
            ],
            mistakeTitle: 'Data Leakage from Scaling Before Split',
            wrongCode: '# ❌ WRONG: Fit scaler on combined dataset\nscaler.fit(all_data)',
            correctCode: '# ✔️ CORRECT: Fit on X_train only\nscaler.fit(X_train)\nX_test_scaled = scaler.transform(X_test)',
            q1: 'What causes Data Leakage in a machine learning workflow?',
            q1Opts: ['Information from validation/test splits contaminating training preprocessing', 'Large GPU VRAM', 'Using CSV files', 'Running Python 3'],
            q1Exp: 'Leaked test statistics inflate offline accuracy while failing on unseen production data.'
        },
        systems: {
            blueprint: `// Thread-Safe Guard Blueprint: ${titleCase}\n#include <mutex>\n\nclass GuardedCounter {\n    std::mutex mtx;\n    int value = 0;\npublic:\n    void increment() {\n        std::lock_guard<std::mutex> lock(mtx);\n        ++value;\n    }\n};`,
            invariant: 'Concurrency Invariant: Shared mutable state is accessed only inside synchronized critical sections.',
            analogyTitle: 'The Single Key to a Shared Room',
            analogyStory: 'Only one engineer holding the single brass room key can edit the whiteboard at a time — preventing overlapping scribbles (race conditions).',
            analogyMapping: [
                { realWorld: 'Single Brass Key', csConcept: 'Mutex Lock' },
                { realWorld: 'Overwriting Whiteboard', csConcept: 'Race Condition' },
                { realWorld: 'Two People Holding Each Other\'s Key', csConcept: 'Deadlock' }
            ],
            mistakeTitle: 'Unsynchronized Shared Writes Across Threads',
            wrongCode: '// ❌ WRONG: Concurrent ++counter triggers data race\n++sharedCounter;',
            correctCode: '// ✔️ CORRECT: std::atomic or lock_guard\nstd::atomic<int> sharedCounter{0};\nsharedCounter.fetch_add(1);',
            q1: 'What defines a Race Condition in concurrent code?',
            q1Opts: ['Two or more threads accessing shared state concurrently with outcome depending on timing', 'Faster clock speed', 'Lower RAM usage', 'Clean shutdown'],
            q1Exp: 'Interleaved unguarded read-modify-write steps produce non-deterministic corrupted outcomes.'
        },
        algorithms: {
            blueprint: `// Logic Blueprint: ${titleCase}\n#include <vector>\n\ntemplate<typename T>\nvoid executeStep(std::vector<T>& data) {\n    if (data.empty()) return; // Precondition guard\n    for (size_t i = 0; i < data.size(); ++i) {\n        // Core invariant-preserving transformation for ${titleCase}\n    }\n}`,
            invariant: `Invariant: At every iteration, processed sub-elements satisfy the correctness condition of ${titleCase}.`,
            analogyTitle: 'The Precision Assembly Checkpoints',
            analogyStory: `Think of ${titleCase} as an assembly belt where each station verifies preconditions cleanly before transforming the item and passing it forward.`,
            analogyMapping: [
                { realWorld: 'Conveyor Items', csConcept: 'Input Elements & State' },
                { realWorld: 'Inspection Sensors', csConcept: 'Precondition & Loop Invariants' },
                { realWorld: 'Finished Verified Product', csConcept: 'Deterministic Output' }
            ],
            mistakeTitle: 'Off-By-One Loop Boundary Error',
            wrongCode: '// ❌ WRONG: <= accesses arr[arr.size()] out of bounds!\nfor (int i = 0; i <= arr.size(); ++i) {}',
            correctCode: '// ✔️ CORRECT: Strict < keeps index in [0..size-1]\nfor (size_t i = 0; i < arr.size(); ++i) {}',
            q1: `Why are invariant assertions useful when designing ${titleCase}?`,
            q1Opts: ['They guarantee valid state transitions before and after every step', 'They double compile size', 'They skip loops', 'They bypass testing'],
            q1Exp: 'Loop invariants let you prove correctness cleanly across arbitrary input sizes.'
        }
    };

    const preset = DOMAIN_DATA[techDomain] || DOMAIN_DATA.algorithms;
    const stages = [
        {
            id: 'fundamentals',
            stageNumber: 1,
            title: `Core Concept & Syntax Blueprint: ${titleCase}`,
            pedagogy: 'Code Blueprint & Preconditions',
            voiceNarration: `Welcome to ${titleCase}. Let us examine the clean logic blueprint, parameters, and boundary guards first.`,
            content: {
                blueprint: preset.blueprint,
                parameters: [
                    { name: 'Core Input', type: 'Primary Argument', purpose: `Drives ${titleCase} computation` },
                    { name: 'Boundary Guard', type: 'Precondition', purpose: 'Protects edge/empty inputs before execution' }
                ],
                preconditions: [
                    `Validate inputs for ${titleCase} before state mutation`,
                    'Handle empty, null, or minimum boundary cases up front'
                ],
                lineByLineExplanation: [
                    { line: 'Boundary Guard Clause', explanation: 'Prevents out-of-bounds or invalid execution on edge inputs.' },
                    { line: 'Core Transformation', explanation: `Applies the primary rule defining ${titleCase}.` }
                ]
            }
        },
        {
            id: 'intuition',
            stageNumber: 2,
            title: 'Execution Logic & Step-by-Step Dry Run',
            pedagogy: 'State Trace Table',
            voiceNarration: `Let us trace ${titleCase} step by step as inputs move through variables in memory.`,
            content: {
                invariant: preset.invariant,
                traceTable: {
                    headers: ['Step', 'Phase', 'Active State', 'Operation', 'Post-State'],
                    rows: [
                        ['1', 'Setup', 'Raw input', 'Validate preconditions', 'Ready'],
                        ['2', 'Process', 'Active window', `Execute ${titleCase} rule`, 'Updated state'],
                        ['3', 'Finalize', 'Boundary reached', 'Verify invariant & return', 'Output committed']
                    ]
                },
                stateVariables: [
                    { name: 'currentState', description: `Active runtime state tracked inside ${titleCase}` },
                    { name: 'result', description: 'Accumulated output value' }
                ]
            }
        },
        {
            id: 'analogy',
            stageNumber: 3,
            title: 'Everyday Intuition Bridge',
            pedagogy: 'Feynman Analogy',
            voiceNarration: `Before diving deeper into code, lock in the core logic of ${titleCase} with this real-world picture.`,
            content: {
                analogyTitle: preset.analogyTitle,
                analogyDescription: preset.analogyStory,
                conceptMappingTable: preset.analogyMapping
            }
        }
    ];

    if (profile.includeDiagram) {
        stages.push({
            id: 'visual',
            stageNumber: stages.length + 1,
            title: `Architecture & Flow Diagram: ${titleCase}`,
            pedagogy: 'Labeled Diagram',
            voiceNarration: `Here is a visual state diagram mapping data flow and guards in ${titleCase}.`,
            content: {
                diagramType: 'mermaid',
                mermaidCode: `graph TD\n    A["Input: ${titleCase}"] --> B{"Valid Preconditions?"}\n    B -- No --> Err["Return Safe Guard / Error"]\n    B -- Yes --> C["Execute Core Logic"]\n    C --> D["Return Verified Result"]`,
                caption: `Execution Flow for ${titleCase}`,
                diagramLabels: [
                    { label: 'Precondition Gate', role: 'Validates inputs safely before core processing' },
                    { label: 'Core Engine', role: 'Executes invariant-preserving transition' }
                ]
            }
        });
    }

    stages.push(
        {
            id: 'examples',
            stageNumber: stages.length + 1,
            title: '5 Graduated Worked Examples',
            pedagogy: 'Basic to Advanced Practice',
            voiceNarration: `Now let us walk through five progressive problems showing how ${titleCase} scales from simple inputs to edge cases.`,
            content: {
                problems: [
                    { level: 'Level 1: Basic', title: `Baseline ${titleCase}`, problem: `Apply ${titleCase} to standard clean input.`, solution: 'Validate guard, run core pass, return result.', explanation: 'Establishes clean base execution.' },
                    { level: 'Level 2: Easy', title: 'Empty & Boundary Inputs', problem: 'Handle null, zero, or 1-element inputs safely.', solution: 'Short-circuit at function entry before accessing elements.', explanation: 'Eliminates crash edge cases.' },
                    { level: 'Level 3: Medium', title: 'State Optimization', problem: `Reduce intermediate memory overhead for ${titleCase}.`, solution: 'Reuse in-place variables instead of allocating extra copies.', explanation: 'Improves cache friendliness and space complexity.' },
                    { level: 'Level 4: Medium-Hard', title: 'Large-Scale Stress Inputs', problem: `Maintain speed as input size grows for ${titleCase}.`, solution: 'Avoid nested redundant scans; preserve linear or logarithmic bounds.', explanation: 'Prevents timeouts under benchmark loads.' },
                    { level: 'Level 5: Hard', title: 'Production Integration', problem: `Combine ${titleCase} with concurrent or streaming pipelines.`, solution: 'Modularize into pure stateless helper with deterministic contract.', explanation: 'Enables safe parallel testing and maintainability.' }
                ]
            }
        },
        {
            id: 'complexity',
            stageNumber: stages.length + 2,
            title: 'Complexity & Trade-Off Analysis',
            pedagogy: 'Time & Space Metrics',
            voiceNarration: `Let us summarize how time and memory scale as input grows.`,
            content: {
                matrix: [
                    { operation: 'Best Case', best: 'O(1)', average: 'Early guard exit', worst: '-', space: 'O(1)' },
                    { operation: 'Standard Execution', best: 'O(N)', average: 'Single structured pass', worst: 'O(N log N)', space: 'O(1) to O(N)' }
                ],
                analysisText: `Choosing the right representation keeps ${titleCase} predictable under large workloads.`
            }
        },
        {
            id: 'code',
            stageNumber: stages.length + 3,
            title: `Clean Implementation Snippets: ${titleCase}`,
            pedagogy: 'Multi-Language Snippets',
            voiceNarration: `Let us examine working snippets of ${titleCase} across C++, Java, Python, JavaScript, and Go.`,
            content: {
                languages: {
                    cpp: `// C++ Implementation: ${titleCase}\n#include <iostream>\nvoid execute() { std::cout << "Running ${titleCase}\\n"; }`,
                    java: `// Java Implementation: ${titleCase}\npublic class App { public static void main(String[] a) { System.out.println("${titleCase}"); } }`,
                    python: `# Python Implementation: ${titleCase}\ndef execute() -> None:\n    print("Executing ${titleCase}")`,
                    javascript: `// JavaScript Implementation: ${titleCase}\nexport function execute() {\n    console.log("Executing ${titleCase}");\n}`,
                    go: `// Go Implementation: ${titleCase}\npackage main\nimport "fmt"\nfunc main() { fmt.Println("${titleCase}") }`
                }
            }
        },
        {
            id: 'mistakes',
            stageNumber: stages.length + 4,
            title: 'Failure Lab & Common Bugs',
            pedagogy: 'Debugging Anti-Patterns',
            voiceNarration: `Watch out for these subtle implementation bugs on ${titleCase}.`,
            content: {
                gotchas: [
                    {
                        mistakeTitle: preset.mistakeTitle,
                        whyItFails: 'Violating boundary or contract invariants introduces crashes or security flaws.',
                        wrongCode: preset.wrongCode,
                        correctCode: preset.correctCode
                    }
                ]
            }
        },
        {
            id: 'practice',
            stageNumber: stages.length + 5,
            title: 'Checkup Questions Arena',
            pedagogy: 'End-of-Topic Checkup MCQs',
            voiceNarration: `Let us check your grasp with quick diagnostic questions on ${titleCase}.`,
            content: {
                questions: [
                    { id: 'diag_q1', question: preset.q1, options: preset.q1Opts, correctIndex: 0, explanation: preset.q1Exp, misconceptionMap: { 1: 'Confusing runtime logic with hardware specifics' } },
                    { id: 'diag_q2', question: `Why inspect boundary preconditions first in ${titleCase}?`, options: ['Prevents invalid states and null crashes before core logic runs', 'Makes code longer', 'Slows runtime', 'Purely decorative'], correctIndex: 0, explanation: 'Defensive guard clauses isolate edge cases cleanly.', misconceptionMap: { 3: 'Ignoring edge-case safety' } },
                    { id: 'diag_q3', question: 'What does Big-O measure?', options: ['How runtime operations scale relative to input size N', 'Exact CPU temperature', 'Disk brand', 'Battery level'], correctIndex: 0, explanation: 'Big-O captures asymptotic scaling independently of hardware.', misconceptionMap: { 1: 'Hardware vs algorithmic complexity' } }
                ]
            }
        },
        {
            id: 'summary',
            stageNumber: stages.length + 6,
            title: 'Mastery Cheat Sheet & Takeaways',
            pedagogy: 'Key Rules & Next Topics',
            voiceNarration: `Great work finishing ${titleCase}! Keep these core takeaways handy before jumping into your next topic.`,
            content: {
                goldenRules: [
                    `Rule 1: Guard edge cases for ${titleCase} at function entry.`,
                    'Rule 2: Keep state invariants clean inside loops and transitions.',
                    'Rule 3: Trace small examples by hand before scaling code.'
                ],
                cheatSheet: [
                    { property: 'Core Concept', cost: titleCase },
                    { property: 'Safety', cost: 'Precondition + Loop Invariant' }
                ],
                nextTopicsToExplore: ['Applied Coding Problems', 'Space-Time Tradeoffs']
            }
        }
    );

    return {
        topic: titleCase,
        domainCategory: profile.category,
        stages
    };
}

function adaptTemplateForDomain(template, domainProfile) {
    if (!template || !Array.isArray(template.stages)) return template;
    if (!domainProfile) return template;

    // Never strip core visual diagrams when anatomy/science or explicitly visual CS
    const filteredStages = template.stages.filter(stage => {
        if (!domainProfile.includeDiagram && stage.id === 'visual') return false;
        if (!domainProfile.includeCode && (stage.id === 'code' || stage.id === 'complexity')) return false;
        return true;
    }).map((stage, idx) => ({
        ...stage,
        stageNumber: idx + 1,
        content: stage.content && typeof stage.content === 'object' ? JSON.parse(JSON.stringify(stage.content)) : stage.content
    }));

    return {
        ...template,
        domainProfile,
        stages: filteredStages
    };
}

class EduSyncCurriculumTemplates {
    static getCurriculum(topicKey, explicitDomainProfile = null) {
        const domainProfile = explicitDomainProfile || classifyDomainProfile(topicKey || '');
        if (!topicKey) {
            return adaptTemplateForDomain(buildGenericCurriculum('Core Concept', domainProfile), domainProfile);
        }

        const normalized = topicKey.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');

        // 1. Exact template match
        if (CURATED_TEMPLATES[normalized]) {
            return adaptTemplateForDomain(CURATED_TEMPLATES[normalized], domainProfile);
        }

        // 2. High-precision semantic aliases
        const TOPIC_ALIASES = [
            { key: 'human_heart', triggers: ['heart', 'cardiac', 'circulatory', 'atrium', 'ventricle', 'aorta'] },
            { key: 'recursion', triggers: ['recursion', 'recursive', 'recurse', 'call_stack', 'factorial', 'fibonacci'] },
            { key: 'binary_trees', triggers: ['tree', 'trees', 'binary_tree', 'bst', 'traversal', 'inorder', 'preorder', 'postorder', 'leaf'] },
            { key: 'dynamic_programming', triggers: ['dynamic', 'dp', 'memoization', 'tabulation', 'knapsack', 'subproblem', 'subproblems'] },
            { key: 'binary_search', triggers: ['binary_search', 'bsearch', 'monotonic'] },
            { key: 'linked_lists', triggers: ['linked', 'list', 'singly', 'doubly', 'node', 'pointers_list'] }
        ];

        for (const alias of TOPIC_ALIASES) {
            if (alias.triggers.some(t => normalized.includes(t) || t.includes(normalized))) {
                if (CURATED_TEMPLATES[alias.key]) {
                    return adaptTemplateForDomain(CURATED_TEMPLATES[alias.key], domainProfile);
                }
            }
        }

        // 3. General substring match inside CURATED_TEMPLATES
        for (const [key, tpl] of Object.entries(CURATED_TEMPLATES)) {
            if (normalized.includes(key) || key.includes(normalized)) {
                return adaptTemplateForDomain(tpl, domainProfile);
            }
        }

        // 4. Domain-Adaptive Dynamic Synthesizer (never leaks C++ code into non-coding subjects)
        return buildGenericCurriculum(topicKey, domainProfile);
    }
}

module.exports = EduSyncCurriculumTemplates;
