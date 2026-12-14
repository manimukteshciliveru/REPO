/**
 * server/services/edusyncMaterialExtractor.js
 *
 * Unified Multimodal Student Input Extractor for EduSync.
 * Reuses existing DocumentRouter (PDF, DOCX, Images w/ OCR+Vision AI), officeParser (PPT/PPTX),
 * and WhisperPipeline / Gemini Audio STT (MP3, WAV, M4A, WEBM, OGG, AAC, FLAC).
 * Synthesizes extracted materials into structured topics + personalized Study Plan steps.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DocumentRouter = require('../engine/documentRouter/documentRouter');
const WhisperPipeline = require('./audio/whisperPipeline');
const { classifyDomainProfile } = require('./edusyncDomainProfile');

let officeParser = null;
try { officeParser = require('officeparser'); } catch (_) {}

const MAX_CONTEXT_CHARS = 24000;
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.aac', '.flac']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SLIDE_EXTS = new Set(['.pptx', '.ppt', '.xlsx']);

/**
 * Extracts text from PowerPoint / Office slides via officeParser with binary fallback.
 */
async function extractSlideText(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (officeParser && (ext === '.pptx' || ext === '.xlsx')) {
        try {
            const data = await officeParser.parseOffice(filePath);
            if (typeof data === 'string' && data.trim().length > 0) return data;
            if (data && typeof data === 'object') return JSON.stringify(data);
        } catch (_) {}
    }

    const buffer = await fs.promises.readFile(filePath);
    const parts = [];
    const asciiMatches = buffer.toString('binary').match(/[\x20-\x7E\t\r\n]{4,}/g) || [];
    for (const m of asciiMatches) {
        const cleaned = m.trim();
        if (cleaned.length >= 4) parts.push(cleaned);
    }
    const u16Matches = buffer.toString('utf16le').match(/[\u0020-\u007E\t\r\n]{4,}/g) || [];
    for (const m of u16Matches) {
        const cleaned = m.trim();
        if (cleaned.length >= 4 && !parts.includes(cleaned)) parts.push(cleaned);
    }
    return parts.join('\n');
}

/**
 * Transcribes student-uploaded audio files using WhisperPipeline (Groq/OpenAI)
 * with Gemini multimodal audio fallback if configured.
 */
async function extractAudioTranscript(filePath, language = 'en') {
    if (process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY) {
        try {
            const res = await WhisperPipeline.transcribe(filePath, { language });
            if (res?.text && !String(res.provider || '').startsWith('mock:')) {
                return { text: res.text, provider: res.provider };
            }
        } catch (_) {}
    }

    if (process.env.GEMINI_API_KEY) {
        try {
            const { GoogleGenerativeAI } = require('@google/generative-ai');
            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
            const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
            const audioBuf = await fs.promises.readFile(filePath);
            const ext = path.extname(filePath).toLowerCase().replace('.', '');
            const mimeMap = {
                mp3: 'audio/mp3', wav: 'audio/wav', m4a: 'audio/mp4',
                webm: 'audio/webm', ogg: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac'
            };
            const result = await model.generateContent([
                { inlineData: { data: audioBuf.toString('base64'), mimeType: mimeMap[ext] || 'audio/mp3' } },
                'Provide a clean verbatim transcript of all spoken educational concepts and explanations in this audio.'
            ]);
            const txt = result.response?.text() || '';
            if (txt.trim()) return { text: txt.trim(), provider: 'gemini:1.5-flash-audio' };
        } catch (_) {}
    }

    const fallbackRes = await WhisperPipeline.transcribe(filePath, { language, mock: true });
    return { text: fallbackRes?.text || '', provider: fallbackRes?.provider || 'offline_audio' };
}

/**
 * Extracts text content and modality metadata from a single uploaded file.
 */
async function extractSingleFile(file, language = 'en') {
    const ext = path.extname(file.originalname || file.path).toLowerCase();
    const absPath = path.resolve(file.path);
    let modality = 'document';
    let text = '';
    let provider = 'document_router';

    if (AUDIO_EXTS.has(ext)) {
        modality = 'audio';
        const res = await extractAudioTranscript(absPath, language);
        text = res.text;
        provider = res.provider;
    } else if (SLIDE_EXTS.has(ext)) {
        modality = 'document';
        text = await extractSlideText(absPath);
        provider = 'office_parser';
    } else {
        modality = IMAGE_EXTS.has(ext) ? 'image' : 'document';
        try {
            const docModel = await DocumentRouter.ingestDocument(absPath, { filename: file.originalname });
            text = docModel ? docModel.toUnifiedText() : '';
            provider = modality === 'image' ? 'ocr_or_vision' : 'document_router';
        } catch (_) {
            if (ext === '.txt' || ext === '.md') {
                text = await fs.promises.readFile(absPath, 'utf8');
                provider = 'utf8_text';
            }
        }
    }

    return {
        filename: file.originalname || path.basename(absPath),
        ext,
        modality,
        provider,
        text: (text || '').trim(),
        charCount: (text || '').trim().length
    };
}

/**
 * Derives key topic headings / syllabus units and a structured student Study Plan
 * from combined input text.
 */
function buildStructuredStudyPlan(rawTopicOrOpts = '', combinedTextArg = '', fileSummariesArg = []) {
    let rawTopic = '';
    let combinedText = combinedTextArg;
    let fileSummaries = fileSummariesArg;
    let preDetected = [];

    if (rawTopicOrOpts && typeof rawTopicOrOpts === 'object') {
        rawTopic = String(rawTopicOrOpts.primaryTopic || rawTopicOrOpts.rawTopic || '');
        combinedText = String(rawTopicOrOpts.combinedText || combinedTextArg || '');
        fileSummaries = Array.isArray(rawTopicOrOpts.fileSummaries) ? rawTopicOrOpts.fileSummaries : fileSummariesArg;
        preDetected = Array.isArray(rawTopicOrOpts.detectedTopics) ? rawTopicOrOpts.detectedTopics : [];
    } else {
        rawTopic = String(rawTopicOrOpts || '');
    }

    const lines = String(combinedText || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);

    const candidateTopics = [];
    const seen = new Set();

    const pushTopic = (label) => {
        const cleaned = String(label || '')
            .replace(/^#+\s*/, '')
            .replace(/^(unit|chapter|module|section|topic|part|lecture)\s*\d*[:.\-]\s*/i, '')
            .replace(/^\d+[.)]\s*/, '')
            .trim();
        if (cleaned.length < 3 || cleaned.length > 90) return;
        const key = cleaned.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            candidateTopics.push(cleaned);
        }
    };

    if (rawTopic && rawTopic.trim().length >= 3) {
        pushTopic(rawTopic.trim());
    }
    preDetected.forEach(t => pushTopic(t));

    for (const line of lines) {
        if (/^(#+\s+|(unit|chapter|module|section|topic|part)\s*\d+[:.\-]|\d+[.)]\s+[A-Z])/i.test(line)) {
            pushTopic(line);
        } else if (line.length <= 65 && /^[A-Z][A-Za-z0-9\s,&()\-/:]+$/.test(line) && !line.endsWith('.')) {
            pushTopic(line);
        }
        if (candidateTopics.length >= 6) break;
    }

    // Comma or newline separated explicit syllabus items in short user text
    if (candidateTopics.length <= 1 && rawTopic && (rawTopic.includes(',') || rawTopic.includes('\n'))) {
        rawTopic.split(/[,\n]+/).forEach(part => pushTopic(part));
    }

    const primaryTopic = candidateTopics[0] || rawTopic || (fileSummaries[0]?.filename?.replace(/\.[^.]+$/, '') || 'Custom Study Material');
    const planTopics = candidateTopics.length > 0 ? candidateTopics.slice(0, 6) : [primaryTopic];

    const steps = planTopics.map((topicTitle, idx) => ({
        stepNumber: idx + 1,
        topic: topicTitle,
        goal: idx === 0
            ? `Build clear intuition and core structure of ${topicTitle}`
            : idx === planTopics.length - 1
            ? `Master edge cases, integration & checkup questions for ${topicTitle}`
            : `Step-by-step guided explanation and recall check on ${topicTitle}`,
        estimatedMinutes: 5,
        status: idx === 0 ? 'current' : 'upcoming'
    }));

    const units = steps.map((s, idx) => ({
        unitNumber: idx + 1,
        title: s.topic,
        summary: s.goal,
        stepNumber: s.stepNumber,
        estimatedMinutes: s.estimatedMinutes,
        status: s.status
    }));

    return {
        title: `Study Plan: ${primaryTopic}`,
        totalUnits: units.length,
        primaryTopic,
        detectedTopics: planTopics,
        steps,
        units
    };
}

/**
 * Ingests text + multiple uploaded files, deletes temp files immediately after extraction,
 * and returns merged normalized study context + structured Study Plan.
 */
async function extractStudentMaterials({ rawText = '', files = [], language = 'en' } = {}) {
    const fileSummaries = [];
    const chunks = [];

    if (rawText && String(rawText).trim()) {
        const cleanRaw = String(rawText).trim();
        chunks.push(`[Student Prompt / Pasted Notes]\n${cleanRaw}`);
    }

    try {
        for (const file of (files || [])) {
            const extracted = await extractSingleFile(file, language);
            fileSummaries.push({
                filename: extracted.filename,
                modality: extracted.modality,
                provider: extracted.provider,
                charCount: extracted.charCount,
                preview: extracted.text.slice(0, 200)
            });
            if (extracted.text) {
                chunks.push(`[Uploaded ${extracted.modality.toUpperCase()}: ${extracted.filename}]\n${extracted.text}`);
            }
        }
    } finally {
        await Promise.all(
            (files || [])
                .filter(f => f?.path)
                .map(f => fs.promises.unlink(path.resolve(f.path)).catch(() => {}))
        );
    }

    const combinedRaw = chunks.join('\n\n---\n\n');
    const combinedText = combinedRaw.length > MAX_CONTEXT_CHARS
        ? combinedRaw.slice(0, MAX_CONTEXT_CHARS) + '\n...[excerpt truncated for tutor context]'
        : combinedRaw;

    const plan = buildStructuredStudyPlan(rawText, combinedText, fileSummaries);
    const domainProfile = classifyDomainProfile(plan.primaryTopic, combinedText);
    const materialId = `mat_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    return {
        materialId,
        combinedText,
        fileSummaries,
        modalities: Array.from(new Set(fileSummaries.map(f => f.modality))),
        primaryTopic: plan.primaryTopic,
        detectedTopics: plan.detectedTopics,
        studyPlan: {
            title: plan.title,
            totalUnits: plan.totalUnits,
            primaryTopic: plan.primaryTopic,
            detectedTopics: plan.detectedTopics,
            steps: plan.steps,
            units: plan.units
        },
        domainProfile
    };
}

module.exports = {
    extractStudentMaterials,
    buildStructuredStudyPlan,
    extractSingleFile
};
