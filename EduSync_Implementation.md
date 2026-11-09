# EduSync: Feature Overview & Strategic Roadmap

---

## 1. What is EduSync? (In Plain Words)

**EduSync** is an adaptive, multimodal AI private tutor built directly inside the platform for **both students and teachers**. 

While Kahoot traditionally **tests** knowledge through competitive quizzes, EduSync **teaches** concepts from scratch. When a learner struggles with a topic or fails a quiz, EduSync steps in as a personalized one-on-one tutor that explains the concept according to what the learner already knows and how they learn best.

---

## 2. Core Functionalities (The 3 Distinct Teaching Modes)

EduSync provides **3 completely independent, specialized interfaces** toggled via the top-bar Mode Switcher without losing session progress:

| Teaching Mode | Interface & How It Works | Audio Policy | Best For |
| :--- | :--- | :--- | :--- |
| **1. ChatGPT Style** | **Conversational Blueprint & Q&A View**: Structured parameter definitions, algorithmic invariants, side-by-side polyglot code traces in 5 languages (Python, JS, Java, C++, Go), and an interactive Live Doubt Drawer for real-time Q&A. | Muted for quiet reading | Rapid reference, syntax lookup, dry-runs, and interactive chat. |
| **2. Live Teaching Style** | **10-Stage Multimodal Classroom**: Guided cognitive lecture hall featuring **audio voice narration**, interactive **drawing whiteboard**, Feynman analogies, Big-O trade-offs, and live interrupts. | Voice Narration (0.75×–1.5×) | In-depth understanding, auditory and visual learners. |
| **3. Questions-Based Style** | **Socratic Diagnostic Arena**: High-focus challenge question arena featuring Kahoot's **4 signature geometric shapes** (▲, ◆, ●, ■), forensic misconception detection, and live score tracking. | Muted for focus | Active recall, exam prep, and technical interview practice. |

### Continuous Database Memory (Student Intelligence)
EduSync is **not a generic stateless chatbot**. For every user account, the database tracks:
- Concepts already mastered vs. concepts with prerequisite gaps.
- Prerequisite graph bridging (e.g., automatically reviewing recursion when binary tree questions are missed).
- Memory decay over time (Ebbinghaus forgetting curve).
- Monotonic Bayesian Knowledge Tracing: mathematically guaranteed that correct attempts never decrease mastery scores.
- Preferred explanation style (Feynman analogies, visual diagrams, polyglot code, or ELI5 simple language).

---

## 3. Curated Knowledge Base & Dynamic Domain Inference

To ensure learners **never receive generic or hardcoded "airport luggage" responses** (even when offline or when external LLM API keys are unconfigured), EduSync features an intelligent multi-tier curriculum pipeline:

1. **Curated CS Library (`ecosyncCuratedLibrary.js`)**:
   Deep, verified 10-stage curricula and diagnostic items for core CS topics:
   - Recursion & Backtracking
   - Binary Search Trees (BST)
   - Dynamic Programming (0/1 Knapsack, Memoization vs. Tabulation)
   - Graph Algorithms (BFS, DFS, Dijkstra, Cycle Detection)
   - Pointers & Memory Management (Heap vs. Stack, dereferencing, leaks)
   - Virtual Functions & Polymorphism (VTable, late binding)
   - Stacks & Queues (Monotonic stack, circular queue)
   - Hash Tables & Collision Resolution (Chaining, open addressing)
2. **Dynamic Domain Inference Engine (`ecosyncCurriculumTemplates.js`)**:
   Detects topic domains (Databases/SQL, Web Development, Systems/OS, AI/Data Science, Algorithms) and dynamically synthesizes domain-appropriate definitions, worked proofs, Big-O tables, code snippets, and common bugs.
3. **Multi-Provider LLM Gateway (`ecosyncEngine.js`)**:
   When `GROQ_API_KEY` (Llama 3.3-70B) or `GEMINI_API_KEY` (Gemini 2.0 Flash) is supplied in `server/.env`, requests automatically route through the circuit-breaker router for infinite real-time topic generation.

---

## 4. Kahoot Design System Alignment

EduSync matches Kahoot's signature arcade visual identity:

- **4 Signature Geometric Shapes**: Diagnostic MCQs feature authentic Kahoot color-and-shape option cards:
  - **Option 0**: Red Triangle (`▲` / `#e21b3c`)
  - **Option 1**: Blue Diamond (`◆` / `#1368ce`)
  - **Option 2**: Yellow Circle (`●` / `#d89e00`)
  - **Option 3**: Green Square (`■` / `#26890c`)
- **Tactile Chunky Styling**: 2px solid borders, rounded-2xl corners, and active scale animations.
- **Custom Dropdowns**: SVG chevron dropdowns with orange focus rings replace native browser `<select>` tags.
- **Zero Raw Emojis**: 100% Lucide React SVG icons (`Gauge`, `ArrowLeft`, `ArrowRight`, `Brain`, `Sparkles`, `CheckCircle2`, `XCircle`).

---

## 5. Why It Is Unique & Why It Should Be Kept

### 1. Closes the Assessment Loop (Test &rarr; Diagnose &rarr; Teach)
Standard platforms (Kahoot, Quizizz, Google Forms) only **test** students. If a student scores 40%, the platform offers no remediation. EduSync turns assessment into mastery: quiz mistakes automatically inform EduSync what foundational prerequisites need to be taught.

### 2. Solves the Classroom Scaling Problem
A teacher cannot tutor 60 students individually at 60 different speeds. EduSync provides every student with an infinite-patience 24/7 personal tutor, while giving teachers a **Class Prerequisite Dashboard** showing collective class weaknesses.

### 3. Structured Pedagogy vs. Generic Chatbots
Asking ChatGPT *"Teach me recursion"* produces an unstructured, overwhelming wall of text. EduSync breaks learning down into structured cognitive milestones: **Intuition &rarr; Metaphor &rarr; Visual Diagram &rarr; Worked Proofs &rarr; Gotchas &rarr; Practice**.

---

## 6. Tech Stack

### Frontend

| Layer | Technology |
| :--- | :--- |
| Framework | React 18 + Vite 7.3.1 (HMR build toolchain) |
| Styling | Tailwind CSS v4 (Kahoot orange `#ea580c`, slate dark palette) |
| Design Language | Kahoot signature 4 shapes (▲ Red, ◆ Blue, ● Yellow, ■ Green), chunky 2px borders |
| Icons | Lucide React (SVG-only — zero raw Unicode emojis) |
| Animations | Framer Motion (card transitions, stage entrance effects) |
| Routing | React Router v6 |
| State Management | React Context API (`AuthContext`) |
| HTTP Client | Native Fetch API wrapper (`client/src/utils/api.js`) |
| Diagram Rendering | Mermaid.js (memory-flow, AST, algorithm diagrams) |
| Whiteboard | HTML5 Canvas (`WhiteboardCanvas.jsx` — pen, highlighter, eraser, PNG export) |
| Code Viewer | Custom `CodeSnippetViewer.jsx` (syntax-highlighted, copyable) |

### Real-Time

| Layer | Technology |
| :--- | :--- |
| Live Sync | Socket.IO (client + server) — live doubts, classroom broadcast sync |

### Audio & Voice

| Layer | Technology |
| :--- | :--- |
| Narration | Browser Web Speech API (`window.speechSynthesis`) — speeds: 0.75×, 1×, 1.25×, 1.5× |
| Voice Input | Web Speech Recognition API (`webkitSpeechRecognition`) — Doubts Chat drawer |

### Backend

| Layer | Technology |
| :--- | :--- |
| Runtime | Node.js + Express |
| ORM / Database | Prisma ORM → Supabase PostgreSQL |
| Auth | JWT (Bearer token + HttpOnly cookie), `authMiddleware.js`, 5s in-memory user cache |

### AI / LLM Engine

| Layer | Technology |
| :--- | :--- |
| Curated CS Library | `ecosyncCuratedLibrary.js` — 8 core CS topics with deep 10-stage curricula |
| Domain Inference | `ecosyncCurriculumTemplates.js` — dynamic synthesizer for SQL, Web, AI, Systems |
| Primary LLM | Google Gemini API (`gemini-2.0-flash` / `gemini-1.5-pro`) |
| Fallback LLM | Groq — Llama 3.3-70B-Versatile |
| Gateway | Multi-provider circuit-breaker router (auto-fails over to Groq on throttle) |
| Mastery Model | Custom Bayesian Knowledge Tracing (`server/services/mastery/`) — monotonic scoring |

### Testing

| Layer | Technology |
| :--- | :--- |
| Framework | Node.js built-in test runner (`node:test`) |
| Property Tests | `fast-check` — generative randomised property testing |
| Coverage | 8 test suites, 86 tests — all passing ✅ |

---

## 7. How It Should Be Improved (Actionable Roadmap)

| Improvement | Problem It Solves | How to Implement | Cost / Impact |
| :--- | :--- | :--- | :--- |
| **1. Progressive Streaming** | Generating a full 10-stage lesson currently takes 8–12 seconds on live LLMs. | Use Server-Sent Events (SSE) to deliver Stage 1 in ~1.2s and begin voice playback while Stages 2–10 load in the background. | **Zero Cost** &rarr; 90% latency reduction. |
| **2. Smart Blueprint Caching** | Multiple students asking for "Binary Search" trigger identical, repeated LLM API calls. | Cache canonical topic lessons in memory/Redis. If a student asks for an existing topic, serve it instantly. | **Zero Cost** &rarr; Sub-50ms loading, saves 70% API quota. |
| **3. Auto-Remediation from Quizzes** | Students currently have to manually go to EduSync and type what they missed. | Add a one-click button on the Quiz Results screen: *"Review Missed Concepts in EduSync"* to launch a tailored 3-minute lesson. | High Impact &rarr; Seamless user flow. |
| **4. Live Classroom Broadcast Mode** | The live session is currently single-player only. | Allow teachers to broadcast EduSync on a projector where stage changes and whiteboard sketches sync to all student screens in real time. | Transforms EduSync into a smart lecture tool. |
| **5. Edge Neural Audio** | Browser default text-to-speech can sound robotic depending on the device. | Integrate free Edge TTS neural voices to provide human-like pedagogical narration. | Zero Cost &rarr; Premium learning experience. |

---

## 8. Recent Enhancements & Bug Fixes Log

- **Curated CS Library Added**: Built `ecosyncCuratedLibrary.js` providing in-depth, verified 10-stage curricula for Recursion, BSTs, Dynamic Programming, Graphs, Pointers, Virtual Functions, and Stacks/Queues.
- **Dynamic Domain Inference Engine**: Replaced static generic "airport luggage" fallbacks with semantic topic detection covering Databases/SQL, Web Development, Systems/OS, and AI/Data Science.
- **Distinct 3-Mode Architecture**: Built dedicated ChatGPT Conversational Blueprint & Q&A Chat, Socratic Diagnostic Arena, and Live Teaching 10-Stage Classroom with top-bar mode switching.
- **Kahoot UI Design Realignment**: Added Kahoot's 4 geometric shape badges (▲ Red, ◆ Blue, ● Yellow, ■ Green), custom SVG dropdown selectors, 2px chunky tactile borders, and eliminated all raw Unicode emojis in favor of Lucide React SVGs.
- **Field Normalization**: Defensively normalized `analogyTitle`, `tieredProblems`, `complexityMatrix`, and `commonGotchas` across backend and frontend to eliminate blank/empty cards.
