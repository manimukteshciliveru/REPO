# EduSync: Feature Overview & Strategic Roadmap

---

## 1. What is EduSync? (In Plain Words)

**EduSync** is an adaptive, multimodal AI private tutor built directly inside the platform for **both students and teachers**. 

While Kahoot traditionally **tests** knowledge through competitive quizzes, EduSync **teaches** concepts from scratch. When a learner struggles with a topic or fails a quiz, EduSync steps in as a personalized one-on-one tutor that explains the concept according to what the learner already knows and how they learn best.

---

## 2. Core Functionalities (The 3 Teaching Styles)

EduSync adapts to different learning preferences through **3 distinct teaching styles**:

| Teaching Style | How It Works | Best For |
| :--- | :--- | :--- |
| **1. ChatGPT Style** | Interactive conversational tutor providing structured syntax blueprints, parameter tables, and side-by-side code traces in 5 programming languages (Python, JS, Java, C++, Go). | Rapid reference, visual code dry-runs, and quick Q&A. |
| **2. Live Teaching Style** | Multimodal virtual classroom with **audio voice narration**, interactive **drawing whiteboard**, Feynman real-world analogies, Big-O trade-offs, and a **Live Doubts drawer** to ask questions anytime. | In-depth understanding, auditory and visual learners. |
| **3. Questions-Based Style** | Socratic learning where the AI teaches through diagnostic challenge questions, detects the root cause behind wrong answers (misconception forensics), and adapts question difficulty dynamically. | Active recall, test preparation, and interview practice. |

### Continuous Database Memory
EduSync is **not a generic stateless chatbot**. For every user account, the database tracks:
- Concepts already mastered vs. concepts with prerequisite gaps.
- Memory decay over time (Ebbinghaus forgetting curve).
- Preferred explanation style (Feynman analogies, visual diagrams, polyglot code, or ELI5 simple language).

---

## 3. Why It Is Unique & Why It Should Be Kept

### 1. Closes the Assessment Loop (Test &rarr; Diagnose &rarr; Teach)
Standard platforms (Kahoot, Quizizz, Google Forms) only **test** students. If a student scores 40%, the platform offers no remediation. EduSync turns assessment into mastery: quiz mistakes automatically inform EduSync what foundational prerequisites need to be taught.

### 2. Solves the Classroom Scaling Problem
A teacher cannot tutor 60 students individually at 60 different speeds. EduSync provides every student with an infinite-patience 24/7 personal tutor, while giving teachers a **Class Prerequisite Dashboard** showing collective class weaknesses.

### 3. Structured Pedagogy vs. Generic Chatbots
Asking ChatGPT *"Teach me recursion"* produces an unstructured, overwhelming wall of text. EduSync breaks learning down into structured cognitive milestones: **Intuition &rarr; Metaphor &rarr; Visual Diagram &rarr; Worked Proofs &rarr; Gotchas &rarr; Practice**.

---

## 4. Tech Stack

### Frontend

| Layer | Technology |
| :--- | :--- |
| Framework | React 18 + Vite 7.3.1 |
| Styling | Tailwind CSS v4 (Kahoot orange `#ea580c`, slate dark palette) |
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

## 5. How It Should Be Improved

| Improvement | Problem It Solves | How to Implement | Cost / Impact |
| :--- | :--- | :--- | :--- |
| **1. Progressive Streaming** | Generating a full 10-stage lesson currently takes 8–12 seconds of waiting. | Use Server-Sent Events (SSE) to deliver Stage 1 in ~1.2s and begin voice playback while Stages 2–10 load in the background. | **Zero Cost** &rarr; 90% latency reduction. |
| **2. Smart Blueprint Caching** | Multiple students asking for "Binary Search" trigger identical, repeated LLM API calls. | Cache canonical topic lessons in memory/Redis. If a student asks for an existing topic, serve it instantly. | **Zero Cost** &rarr; Sub-50ms loading, saves 70% API quota. |
| **3. Auto-Remediation from Quizzes** | Students currently have to manually go to EduSync and type what they missed. | Add a one-click button on the Quiz Results screen: *"Review Missed Concepts in EduSync"* to launch a tailored 3-minute lesson. | High Impact &rarr; Seamless user flow. |
| **4. Live Classroom Broadcast Mode** | The live session is currently single-player only. | Allow teachers to broadcast EduSync on a projector where stage changes and whiteboard sketches sync to all student screens in real time. | Transforms EduSync into a smart lecture tool. |
| **5. Edge Neural Audio** | Browser default text-to-speech can sound robotic depending on the device. | Integrate free Edge TTS neural voices to provide human-like pedagogical narration. | Zero Cost &rarr; Premium learning experience. |
