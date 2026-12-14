const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const quizController = require('../controllers/quizController');
const { getTask, onTaskEvent, removeTaskListener, cancelTask } = require('../services/taskManager');
const { upload, verifyUploadedFile, verifyUploadedFiles } = require('../middleware/uploadMiddleware');
const path = require('path');
const crypto = require('crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { check, validationResult } = require('express-validator');

// ── SECURITY: Role-based access control for teacher-only operations ───────────
const teacherOrAdmin = (req, res, next) => {
    if (!req.user || !['teacher', 'admin'].includes(req.user.role)) {
        return res.status(403).json({ msg: 'Teacher or admin access required' });
    }
    next();
};

const isDevQuizLimitsDisabled = process.env.NODE_ENV !== 'production' && process.env.DISABLE_LIMITS === 'true';

// Rate limiter for joining quizzes (prevents brute force on codes)
const joinLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isDevQuizLimitsDisabled ? 100000000 : 20,
    message: 'Too many attempts to join quizzes. Please try again later.'
});

// Rate limiter for expensive generation workloads
const generationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isDevQuizLimitsDisabled ? 100000000 : 30,
    keyGenerator: (req, res) => req.user?.id || ipKeyGenerator(req, res),
    message: { msg: 'Rate limit exceeded: too many generation requests. Please wait a few minutes before submitting again.' }
});

// Rate limiter for document uploads
const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isDevQuizLimitsDisabled ? 100000000 : 60,
    keyGenerator: (req, res) => req.user?.id || ipKeyGenerator(req, res),
    message: { msg: 'Too many upload requests. Please slow down.' }
});


const quizValidation = [
    check('title', 'Title must be at least 1 character').optional().isLength({ min: 1 }).trim(),
    check('questionCount', 'Question count must be between 1 and 50').optional().isInt({ min: 1, max: 50 }),
    check('difficulty', 'Invalid difficulty').optional().isIn(['Easy', 'Medium', 'Thinkable', 'Hard', 'Balanced', 'balanced']),
    check('timerPerQuestion', 'Timer must be between 0 and 300 seconds').optional().isInt({ min: 0, max: 300 }),
];

const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    next();
};

// Multimodal Voice + Slides upload fields configuration
const voiceUploadFields = upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
    { name: 'slides', maxCount: 1 },
    { name: 'slides_file', maxCount: 1 }
]);

const normalizeVoiceUploads = (req, res, next) => {
    if (req.files) {
        if (req.files['file'] && req.files['file'][0]) {
            req.file = req.files['file'][0];
        } else if (req.files['audio'] && req.files['audio'][0]) {
            req.file = req.files['audio'][0];
        }
        if (req.files['slides'] && req.files['slides'][0]) {
            req.slidesFile = req.files['slides'][0];
        } else if (req.files['slides_file'] && req.files['slides_file'][0]) {
            req.slidesFile = req.files['slides_file'][0];
        }
    }
    next();
};

// @route   GET api/quiz/health
// @desc    Deployment health & version telemetry
router.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        version: 'v2.2-key-pool-fast',
        timestamp: new Date().toISOString(),
        watchdogFloorSec: 360,
        watchdogCeilingSec: 600
    });
});

// @route   POST api/quiz/analyze-sources
// @desc    Analyze multiple mixed input sources (PDFs, texts)
router.post('/analyze-sources', auth, upload.array('files', 10), verifyUploadedFiles, quizController.analyzeSources);

// @route   POST api/quiz/transcribe
// @desc    Transcribe audio for inputs docket
router.post('/transcribe', auth, upload.single('file'), verifyUploadedFile, quizController.transcribe);

// @route   POST api/quiz/analyze-depth
// @desc    Analyze lecture text/transcript for pedagogical depth and focus
router.post('/analyze-depth', auth, quizController.analyzeDepth);

// @route   POST api/quiz/file-metadata
// @desc    Get total pages / slides metadata for an uploaded file
router.post('/file-metadata', auth, upload.single('file'), verifyUploadedFile, quizController.getFileMetadata);

// Middleware: Prevents socket termination on long-running AI operations (5 min max)
const extendTimeout = (ms = 300000) => (req, res, next) => {
    if (req.setTimeout) req.setTimeout(ms);
    if (res.setTimeout) res.setTimeout(ms);
    next();
};

// @route   POST api/quiz/generate-voice
// @desc    Transcribe audio (with optional companion slides/notes) and generate quiz questions via Architecture E
router.post('/generate-voice', auth, extendTimeout(), voiceUploadFields, verifyUploadedFiles, normalizeVoiceUploads, quizController.generateQuizFromVoice);

// @route   POST api/quiz/analyze-lecture
// @desc    Two-Task Lecture Understanding: Clean non-academic content & Reconstruct pedagogical structure
router.post('/analyze-lecture', auth, extendTimeout(), upload.single('file'), verifyUploadedFile, quizController.analyzeLectureRecording);

// @route   GET api/quiz/lecture-analysis/:taskId
// @desc    Poll status for two-task lecture analysis
router.get('/lecture-analysis/:taskId', auth, quizController.getLectureAnalysisStatus);

// @route   POST api/quiz/generate-from-lecture
// @desc    Generate quiz from cleaned lecture concepts & transcript
router.post('/generate-from-lecture', auth, teacherOrAdmin, extendTimeout(), quizController.generateQuizFromCleanedLecture);

// @route   GET api/quiz/docket
// @desc    Retrieve persistent user docket items
router.get('/docket', auth, quizController.getUserDocket);

// @route   POST api/quiz/docket
// @desc    Save/sync persistent user docket items
router.post('/docket', auth, quizController.saveUserDocket);

// @route   DELETE api/quiz/docket
// @desc    Clear user docket items
router.delete('/docket', auth, quizController.clearUserDocket);
router.delete('/docket/:id', auth, quizController.deleteDocketItem);

// @route   POST api/quiz/create
// @desc    Create a new quiz (Manual or AI generated)
router.post('/create', auth, teacherOrAdmin, extendTimeout(), upload.single('file'), verifyUploadedFile, quizValidation, validate, quizController.createQuiz);

// @route   POST api/quiz/join
// @desc    Join a quiz by code
router.post('/join', auth, joinLimiter, quizController.joinByCode);

// @route   POST api/quiz/submit
// @desc    Submit a quiz attempt
router.post('/submit', auth, quizController.submitAttempt);

// @route   POST api/quiz/generate
// @desc    Generate quiz questions (async — returns taskId immediately)
router.post('/generate', auth, teacherOrAdmin, extendTimeout(), generationLimiter, upload.fields([{ name: 'files', maxCount: 10 }, { name: 'file', maxCount: 10 }]), verifyUploadedFiles, quizValidation, validate, quizController.generateQuizQuestions);
// SECURITY: Require auth on callback to prevent injection of fake task results
router.post('/generate/callback/:taskId', auth, quizController.taskCompleteCallback);

// @route   GET api/quiz/generate/status/:taskId
// @desc    Poll status of an async generation task with multi-tenant ownership verification

// @route   GET api/quiz/generate/active-tasks
// @desc    Get all in-progress and recent generation tasks for the authenticated teacher across any device
router.get('/generate/active-tasks', auth, (req, res) => {
    try {
        const { getUserActiveTasks } = require('../services/taskManager');
        const userTasks = getUserActiveTasks(req.user?.id);
        res.json(userTasks);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch active tasks: ' + err.message });
    }
});


// @route   POST api/quiz/generate/cancel/:taskId
// @desc    Cancel an in-flight generation task
router.post('/generate/cancel/:taskId', auth, (req, res) => {
    try {
        const cancelled = cancelTask(req.params.taskId, req.user?.id);
        if (cancelled) {
            return res.json({ success: true, message: 'Generation cancelled successfully.' });
        }
        return res.status(400).json({ success: false, message: 'Task cannot be cancelled or is not in progress.' });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
});

router.post('/cancel-task/:taskId', auth, (req, res) => {
    try {
        const cancelled = cancelTask(req.params.taskId, req.user?.id);
        if (cancelled) {
            return res.json({ success: true, message: 'Generation cancelled successfully.' });
        }
        return res.status(400).json({ success: false, message: 'Task cannot be cancelled or is not in progress.' });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
});

router.get('/generate/status/:taskId', auth, (req, res) => {
    let task;
    try {
        task = getTask(req.params.taskId, req.user?.id);
    } catch (authErr) {
        return res.status(authErr.statusCode || 403).json({ status: 'FORBIDDEN', msg: authErr.message });
    }
    if (!task) {
        return res.status(404).json({ status: 'NOT_FOUND', msg: 'Task not found or expired' });
    }
    if (task.status === 'EXPIRED') {
        return res.status(410).json({ status: 'EXPIRED', msg: 'Generation result expired. Please generate again.' });
    }
    // Return full result payload when completed
    if (task.status === 'COMPLETED') {
        return res.json({
            status: task.status,
            state: task.state || 'COMPLETED',
            progressPct: task.progressPct || 100,
            stage: task.stage,
            stageLabel: task.stageLabel,
            representation_mode: task.representation_mode || (task.result && task.result.representation_mode) || null,
            stages: task.stages || (task.result && task.result.stages) || [],
            stageMap: task.stageMap || (task.result && task.result.stageMap) || {},
            liveArtifacts: task.liveArtifacts || (task.result && task.result.liveArtifacts) || {},
            result: task.result,
        });
    }
    // RUNNING or FAILED
    res.json({
        status: task.status,
        state: task.state || task.status,
        progressPct: task.progressPct || 0,
        stage: task.stage,
        stageLabel: task.stageLabel,
        representation_mode: task.representation_mode || null,
        stages: task.stages || [],
        stageMap: task.stageMap || {},
        liveArtifacts: task.liveArtifacts || {},
        error: task.error || null,
        errorCode: task.errorCode || null,
    });
});

// @route   GET api/quiz/generate/events/:taskId
// @desc    Real-time Server-Sent Events stream for pipeline stage observability
router.get('/generate/events/:taskId', auth, (req, res) => {
    let task;
    try {
        task = getTask(req.params.taskId, req.user?.id);
    } catch (authErr) {
        return res.status(authErr.statusCode || 403).json({ status: 'FORBIDDEN', msg: authErr.message });
    }
    if (!task) {
        return res.status(404).json({ status: 'NOT_FOUND', msg: 'Task not found or expired' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    // Send initial snapshot
    const initialPayload = {
        type: 'snapshot',
        taskId: task.id,
        status: task.status,
        stage: task.stage,
        stageLabel: task.stageLabel,
        progressPct: task.progressPct,
        representation_mode: task.representation_mode,
        stages: task.stages || (task.result && task.result.stages) || [],
        stageMap: task.stageMap || (task.result && task.result.stageMap) || {},
        liveArtifacts: task.liveArtifacts || (task.result && task.result.liveArtifacts) || {},
        result: task.result || null
    };
    res.write(`data: ${JSON.stringify(initialPayload)}\n\n`);

    if (task.status === 'COMPLETED' || task.status === 'FAILED' || task.status === 'EXPIRED') {
        res.write(`event: done\ndata: ${JSON.stringify({ status: task.status })}\n\n`);
        return res.end();
    }

    const handleEvent = (evt) => {
        try {
            res.write(`data: ${JSON.stringify(evt)}\n\n`);
            if (evt.type === 'completed' || evt.type === 'failed') {
                res.write(`event: done\ndata: ${JSON.stringify({ status: evt.type })}\n\n`);
                cleanup();
                res.end();
            }
        } catch (_) {
            cleanup();
        }
    };

    const cleanup = () => {
        removeTaskListener(req.params.taskId, handleEvent);
    };

    onTaskEvent(req.params.taskId, handleEvent);

    req.on('close', cleanup);
});

// @route   POST api/quiz/save-template
// @desc    Save quiz template to Saved Quizzes Repository
router.post('/save-template', auth, quizController.saveTemplate);

// @route   GET api/quiz/templates
// @desc    Get all saved quiz templates created by current teacher
router.get('/templates', auth, quizController.getSavedTemplates);

// @route   POST api/quiz/templates/:id/instantiate
// @desc    Instantiate / clone a saved quiz template to a live broadcast session
router.post('/templates/:id/instantiate', auth, quizController.instantiateTemplate);

// @route   GET api/quiz/my-quizzes
// @desc    Get all quizzes created by current user
router.get('/my-quizzes', auth, quizController.getMyQuizzes);

// @route   GET api/quiz/documents
// @desc    Get all unique sources of ingested documents
router.get('/documents', auth, quizController.getIngestedDocuments);

// @route   GET api/quiz/live/active-teacher
// @desc    Get currently active live quiz for current teacher to resume/control
router.get('/live/active-teacher', auth, quizController.getActiveTeacherLiveQuiz);

// @route   GET api/quiz/live
// @desc    Get all active quizzes for students
router.get('/live', auth, quizController.getLiveQuizzes);

// @route   GET api/quiz/available
// @desc    Get all available quizzes for the assessment arena
router.get('/available', auth, quizController.getLiveQuizzes);

// @route   GET api/quiz/stats
// @desc    Get performance stats for teacher
router.get('/stats', auth, quizController.getTeacherStats);

// @route   GET api/quiz/leaderboard/:quizId
// @desc    Get leaderboard for a quiz
router.get('/leaderboard/:quizId', auth, quizController.getLeaderboard);

// @route   GET api/quiz/history/student
// @desc    Get current student's quiz history (completed and missed)
router.get('/history/student', auth, quizController.getStudentHistory);

// @route   GET api/quiz/result/:quizId
// @desc    Get the latest completed result for a quiz (student review)
// NOTE: Must be above the /:id wildcard route or Express will match "result" as an id!
router.get('/result/:quizId', auth, quizController.getLatestResult);

// ── Wildcard param routes – must come LAST so specific paths above are matched first ──

// @route   PATCH api/quiz/:id/schedule
// @desc    Securely edit a quiz schedule if permitted
router.patch('/:id/schedule', auth, quizController.updateSchedule);

// @route   GET api/quiz/:id/suspicious-activities
// @desc    Get all persistent cheating logs / suspicious activities for a quiz
router.get('/:id/suspicious-activities', auth, quizController.getSuspiciousActivities);

// @route   GET api/quiz/:id/schedule-status
// @desc    Get the current scheduling lock status
router.get('/:id/schedule-status', auth, quizController.getScheduleStatus);

// @route   GET api/quiz/:id
// @desc    Get quiz by ID
router.get('/:id', auth, quizController.getQuizById);

// @route   PUT api/quiz/publish/:id
// @desc    Publish/Unpublish a quiz
router.put('/publish/:id', auth, teacherOrAdmin, quizController.publishQuiz);

// @route   POST api/quiz/:id/approve
// @desc    Explicit instructor approval for quizzes generated under capacity deficit
router.post('/:id/approve', auth, teacherOrAdmin, quizController.approveQuiz);
router.post('/approve/:id', auth, teacherOrAdmin, quizController.approveQuiz);

// @route   DELETE api/quiz/:id
// @desc    Delete a quiz
router.delete('/:id', auth, teacherOrAdmin, quizController.deleteQuiz);

// @route   POST api/quiz/:id/end
// @desc    End/conclude an active live quiz room
router.post('/:id/end', auth, teacherOrAdmin, quizController.endQuiz);
router.put('/:id/end', auth, teacherOrAdmin, quizController.endQuiz);

// @route   PUT api/quiz/:id
// @desc    Update a quiz
router.put('/:id', auth, teacherOrAdmin, quizController.updateQuiz);

// @route   POST api/quiz/assign/:id
// @desc    Assign quiz to specific students or groups
router.post('/assign/:id', auth, teacherOrAdmin, quizController.assignQuiz);
router.post('/:id/assign', auth, teacherOrAdmin, quizController.assignQuiz);

module.exports = router;
