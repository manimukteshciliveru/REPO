import { Suspense, useContext, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AdminProvider } from './context/AdminContext';
import { Toaster, toast } from 'react-hot-toast';
import AuthContext from './context/AuthContext';
import { AnimatePresence } from 'framer-motion';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import NavigationProgress from './components/NavigationProgress';
import NavigationSkeleton from './components/NavigationSkeleton';
import lazyWithSuspense from './utils/LazyWithSuspense';
import {
    PageTransition,
    FadeTransition,
    SlideUpTransition,
} from './components/PageTransition';

const NotFound = lazyWithSuspense(() => import('./pages/NotFound'));

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────
const Login             = lazyWithSuspense(() => import('./pages/Login'));
const RoleSelection     = lazyWithSuspense(() => import('./pages/RoleSelection'));
const TeacherDashboard  = lazyWithSuspense(() => import('./pages/TeacherDashboard'));
const CreateQuizText    = lazyWithSuspense(() => import('./pages/CreateQuizText'));
const CreateQuizTopic   = lazyWithSuspense(() => import('./pages/CreateQuizTopic'));
const CreateQuizMode    = lazyWithSuspense(() => import('./pages/CreateQuizMode'));
const StudentDashboard  = lazyWithSuspense(() => import('./pages/StudentDashboard'));
const Assessments       = lazyWithSuspense(() => import('./pages/Assessments'));
const MyQuizzes         = lazyWithSuspense(() => import('./pages/MyQuizzes'));
const AttemptQuiz       = lazyWithSuspense(() => import('./pages/AttemptQuiz'));
const QuizAttemptSelector = lazyWithSuspense(() => import('./pages/QuizAttemptSelector'));
const AssessmentReview  = lazyWithSuspense(() => import('./pages/AssessmentReview'));
const Profile           = lazyWithSuspense(() => import('./pages/Profile'));
const AdminDashboard    = lazyWithSuspense(() => import('./pages/AdminDashboard'));
const LiveRoomTeacher   = lazyWithSuspense(() => import('./pages/LiveRoomTeacher'));
const LiveRoomStudent   = lazyWithSuspense(() => import('./pages/LiveRoomStudent'));
const AssessmentsHistory = lazyWithSuspense(() => import('./pages/AssessmentsHistory'));
const QuizAnalytics     = lazyWithSuspense(() => import('./pages/QuizAnalytics'));
const QuestionAnalysis  = lazyWithSuspense(() => import('./pages/QuestionAnalysis'));
const AnimationPreview  = lazyWithSuspense(() => import('./pages/AnimationPreview'));
const CyberQuest        = lazyWithSuspense(() => import('./pages/CyberQuest'));
const SprintArena       = lazyWithSuspense(() => import('./pages/SprintArena'));
const MatchUpArena      = lazyWithSuspense(() => import('./pages/MatchUpArena'));
const TelemetryPage     = lazyWithSuspense(() => import('./pages/TelemetryPage'));
const PipelineOutput    = lazyWithSuspense(() => import('./pages/PipelineOutput'));
const AdminUserForm     = lazyWithSuspense(() => import('./pages/AdminUserForm'));
const AdminStudentImport  = lazyWithSuspense(() => import('./pages/AdminStudentImport'));
const AdminStudentPromote = lazyWithSuspense(() => import('./pages/AdminStudentPromote'));
const AdminStudentProfile = lazyWithSuspense(() => import('./pages/AdminStudentProfile'));

// ─── EduSync / EcoSync AI Classroom ─────────────────────────────────────────
const EcoSyncHub              = lazyWithSuspense(() => import('./pages/EcoSync/EcoSyncHub'));
const LiveTeachingSession     = lazyWithSuspense(() => import('./pages/EcoSync/LiveTeachingSession'));
const StudentCognitiveProfile = lazyWithSuspense(() => import('./pages/EcoSync/StudentCognitiveProfile'));
const WhiteboardStudio        = lazyWithSuspense(() => import('./pages/EcoSync/WhiteboardStudio'));

// ─── Teacher Depth Analysis ───────────────────────────────────────────────────
const TeacherDepthUpload  = lazyWithSuspense(() => import('./pages/TeacherDepth/TeacherDepthUpload'));
const TeacherDepthReport  = lazyWithSuspense(() => import('./pages/TeacherDepth/TeacherDepthReport'));
const TeacherDepthHistory = lazyWithSuspense(() => import('./pages/TeacherDepth/TeacherDepthHistory'));

// ─── Home redirect ────────────────────────────────────────────────────────────
const Home = () => {
    const { user, loading } = useContext(AuthContext);
    if (loading) return <NavigationSkeleton />;
    if (!user) return <Navigate to="/login" replace />;
    const role = (user.role || '').toLowerCase().trim();
    const homes = { teacher: '/teacher-dashboard', student: '/student-dashboard', admin: '/admin-dashboard' };
    if (role === 'none') return <Navigate to="/select-role" replace />;
    return <Navigate to={homes[role] ?? '/login'} replace />;
};

// ─── Toast Cleanup on Navigation ─────────────────────────────────────────────
// Dismisses ALL toasts whenever the route changes.
// This prevents toasts from quiz/form pages from persisting/freezing on the next page.
function NavigationToastCleaner() {
    const location = useLocation();
    useEffect(() => {
        toast.dismiss();
    }, [location.pathname]);
    return null;
}

// ─── Animated Routes ──────────────────────────────────────────────────────────
// KEY CHANGE: mode="sync" instead of mode="wait"
//   "wait" = old page must FULLY EXIT before new page starts entering
//             → adds 120ms of dead time on EVERY navigation
//   "sync" = exit + enter run simultaneously
//             → navigation feels instant, half the perceived duration
function AnimatedRoutes() {
    const location = useLocation();

    return (
        <>
            {/* Dismiss all toasts on every route change to prevent stuck/frozen toasts */}
            <NavigationToastCleaner />
            {/* Top progress bar — gives instant feedback before JS even starts rendering */}
            <NavigationProgress />

            <AnimatePresence mode="sync">
                <Routes location={location} key={location.pathname}>
                    <Route path="/animation-preview" element={<AnimationPreview />} />
                    {/* Auth pages — fullscreen, fade only */}
                    <Route path="/login"       element={<FadeTransition><Login /></FadeTransition>} />
                    <Route path="/select-role" element={<FadeTransition><ProtectedRoute allowNone><RoleSelection /></ProtectedRoute></FadeTransition>} />

                    {/* Teacher pages — standard slide transition */}
                    <Route path="/teacher-dashboard" element={<PageTransition><ProtectedRoute roles={['teacher']}><TeacherDashboard /></ProtectedRoute></PageTransition>} />
                    <Route path="/create-quiz"       element={<PageTransition><ProtectedRoute roles={['teacher']}><CreateQuizMode /></ProtectedRoute></PageTransition>} />
                    <Route path="/create-quiz/text"  element={<PageTransition><ProtectedRoute roles={['teacher']}><CreateQuizText /></ProtectedRoute></PageTransition>} />
                    <Route path="/create-quiz/pdf"   element={<Navigate to="/create-quiz/topic" replace />} />
                    <Route path="/create-quiz/topic" element={<PageTransition><ProtectedRoute roles={['teacher']}><CreateQuizTopic /></ProtectedRoute></PageTransition>} />
                    <Route path="/create-quiz/voice" element={<Navigate to="/create-quiz/topic" replace />} />
                    <Route path="/pipeline-output"   element={<PageTransition><ProtectedRoute roles={['teacher']}><PipelineOutput /></ProtectedRoute></PageTransition>} />
                    <Route path="/telemetry/:sessionId" element={<PageTransition><ProtectedRoute roles={['teacher', 'admin']}><TelemetryPage /></ProtectedRoute></PageTransition>} />
                    <Route path="/my-quizzes"        element={<PageTransition><ProtectedRoute roles={['teacher']}><MyQuizzes /></ProtectedRoute></PageTransition>} />
                    <Route path="/live-room-teacher/:joinCode" element={<FadeTransition><ProtectedRoute roles={['teacher']}><LiveRoomTeacher /></ProtectedRoute></FadeTransition>} />
                    <Route path="/analytics/quiz/:id" element={<PageTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><QuizAnalytics /></ProtectedRoute></PageTransition>} />
                    <Route path="/analytics/question/:quizId/:questionIndex" element={<SlideUpTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><QuestionAnalysis /></ProtectedRoute></SlideUpTransition>} />

                    {/* Student pages */}
                    <Route path="/student-dashboard"  element={<PageTransition><ProtectedRoute roles={['student']}><StudentDashboard /></ProtectedRoute></PageTransition>} />
                    <Route path="/assessments"         element={<PageTransition><ProtectedRoute roles={['student']}><Assessments /></ProtectedRoute></PageTransition>} />
                    <Route path="/quiz/attempt/:id"    element={<FadeTransition><ProtectedRoute roles={['student']}><QuizAttemptSelector /></ProtectedRoute></FadeTransition>} />
                    <Route path="/quiz/review/:id"     element={<SlideUpTransition><ProtectedRoute roles={['student']}><AssessmentReview /></ProtectedRoute></SlideUpTransition>} />
                    <Route path="/history"            element={<PageTransition><ProtectedRoute roles={['student']}><AssessmentsHistory /></ProtectedRoute></PageTransition>} />
                    <Route path="/report/:id"         element={<SlideUpTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><QuizAnalytics /></ProtectedRoute></SlideUpTransition>} />
                    <Route path="/live-room-student/:joinCode" element={<FadeTransition><ProtectedRoute roles={['student']}><LiveRoomStudent /></ProtectedRoute></FadeTransition>} />
                    <Route path="/cyber-quest"        element={<FadeTransition><ProtectedRoute roles={['student']}><CyberQuest /></ProtectedRoute></FadeTransition>} />
                    <Route path="/sprint-arena"       element={<FadeTransition><ProtectedRoute roles={['student']}><SprintArena /></ProtectedRoute></FadeTransition>} />
                    <Route path="/match-up-arena"     element={<FadeTransition><ProtectedRoute roles={['student']}><MatchUpArena /></ProtectedRoute></FadeTransition>} />

                    {/* Unified Admin Master Route & Dedicated Management Pages */}
                    <Route path="/admin-dashboard" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/users/new" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminUserForm /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/users/:id/edit" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminUserForm /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/students/import" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminStudentImport /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/students/promote" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminStudentPromote /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/students/:id/profile" element={<PageTransition><ProtectedRoute roles={['admin']}><AdminStudentProfile /></ProtectedRoute></PageTransition>} />
                    <Route path="/admin/students/new" element={<Navigate to="/admin/users/new?role=student" replace />} />
                    <Route path="/admin/teachers/new" element={<Navigate to="/admin/users/new?role=teacher" replace />} />
                    <Route path="/admin/admins/new" element={<Navigate to="/admin/users/new?role=admin" replace />} />
                    <Route path="/admin/students"  element={<Navigate to="/admin-dashboard?tab=students" replace />} />
                    <Route path="/admin/teachers"  element={<Navigate to="/admin-dashboard?tab=teachers" replace />} />
                    <Route path="/admin/admins"    element={<Navigate to="/admin-dashboard?tab=admins" replace />} />
                    <Route path="/admin/users"     element={<Navigate to="/admin-dashboard?tab=directory" replace />} />

                    {/* Shared pages */}
                    <Route path="/profile"             element={<PageTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><Profile /></ProtectedRoute></PageTransition>} />

                    {/* ── EduSync / EcoSync AI Classroom ── */}
                    <Route path="/edusync"                 element={<FadeTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><EcoSyncHub /></ProtectedRoute></FadeTransition>} />
                    <Route path="/ecosync"                 element={<Navigate to="/edusync" replace />} />
                    <Route path="/edusync/session/:id"     element={<FadeTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><LiveTeachingSession /></ProtectedRoute></FadeTransition>} />
                    <Route path="/ecosync/session/:id"     element={<Navigate to="/edusync" replace />} />
                    <Route path="/edusync/whiteboard/:id"  element={<FadeTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><WhiteboardStudio /></ProtectedRoute></FadeTransition>} />
                    <Route path="/edusync/profile"         element={<FadeTransition><ProtectedRoute roles={['student', 'teacher', 'admin']}><StudentCognitiveProfile /></ProtectedRoute></FadeTransition>} />
                    <Route path="/ecosync/profile"         element={<Navigate to="/edusync/profile" replace />} />

                    {/* ── Teacher Depth Analysis ── */}
                    <Route path="/teacher-depth"            element={<FadeTransition><ProtectedRoute roles={['teacher', 'admin']}><TeacherDepthUpload /></ProtectedRoute></FadeTransition>} />
                    <Route path="/teacher-depth/report/:id" element={<FadeTransition><ProtectedRoute roles={['teacher', 'admin']}><TeacherDepthReport /></ProtectedRoute></FadeTransition>} />
                    <Route path="/teacher-depth/history"    element={<FadeTransition><ProtectedRoute roles={['teacher', 'admin']}><TeacherDepthHistory /></ProtectedRoute></FadeTransition>} />

                    <Route path="/" element={<Home />} />

                    {/* 404 — catches ALL unmatched routes */}
                    <Route path="*" element={<FadeTransition><NotFound /></FadeTransition>} />
                </Routes>
            </AnimatePresence>
        </>
    );
}

// ─── App Root ─────────────────────────────────────────────────────────────────
function App() {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <AdminProvider>
                    <Router>
                        <Toaster
                            position="top-right"
                            reverseOrder={false}
                            gutter={8}
                            limit={2}
                            containerStyle={{ top: 20, right: 20 }}
                            toastOptions={{
                                duration: 2400,
                                style: {
                                    background: 'rgba(15, 23, 42, 0.95)',
                                    backdropFilter: 'blur(16px)',
                                    color: '#ffffff',
                                    borderRadius: '16px',
                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                    fontSize: '14px',
                                    fontWeight: '600',
                                    padding: '14px 20px',
                                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 25px rgba(255, 255, 255, 0.03)',
                                    fontFamily: 'var(--app-font, system-ui, sans-serif)',
                                    maxWidth: '440px',
                                },
                                success: {
                                    style: {
                                        border: '1px solid rgba(16, 185, 129, 0.35)',
                                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 25px rgba(16, 185, 129, 0.15)',
                                    },
                                    iconTheme: {
                                        primary: '#10b981',
                                        secondary: '#0f172a',
                                    }
                                },
                                error: {
                                    style: {
                                        border: '1px solid rgba(244, 63, 94, 0.35)',
                                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 25px rgba(244, 63, 94, 0.15)',
                                    },
                                    iconTheme: {
                                        primary: '#f43f5e',
                                        secondary: '#0f172a',
                                    }
                                }
                            }}
                        />
                        {/* ErrorBoundary catches runtime JS errors — prevents white screen crashes */}
                        <ErrorBoundary>
                            <Suspense fallback={<NavigationSkeleton />}>
                                <AnimatedRoutes />
                            </Suspense>
                        </ErrorBoundary>
                    </Router>
                </AdminProvider>
            </AuthProvider>
        </ErrorBoundary>
    );
}

export default App;
