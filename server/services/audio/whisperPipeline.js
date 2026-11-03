/**
 * server/services/audio/whisperPipeline.js
 * 
 * Audio Transcription Pipeline with Word-Level Grounding Telemetry.
 * Adapters:
 *  - Groq Whisper (whisper-large-v3-turbo / whisper-large-v3)
 *  - OpenAI Whisper (whisper-1)
 *  - Offline Mock / Fixture Adapter (deterministic for testing & offline mode)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const Groq = require('groq-sdk');
const OpenAI = require('openai');

const FIXTURES_DIR = path.join(__dirname, '..', '..', 'test', 'fixtures', 'audio');

class WhisperPipeline {
    /**
     * Transcribe an audio file and return word-level timestamps when available.
     * 
     * @param {string|Buffer} audioInput - File path or buffer
     * @param {Object} [options={}]
     * @param {string} [options.language='en']
     * @param {string} [options.prompt]
     * @param {string} [options.preferredProvider='groq']
     * @returns {Promise<{text: string, words: Array<{w: string, start: number, end: number}>, durationSec: number, language: string}>}
     */
    static async transcribe(audioInput, options = {}) {
        const {
            language = 'en',
            prompt = '',
            preferredProvider = 'groq',
            mock = false
        } = options;

        // 1. Check for explicit mock or test environment
        if (mock || process.env.NODE_ENV === 'test' || !process.env.GROQ_API_KEY) {
            return this.mockTranscribe(audioInput, options);
        }

        // 2. Groq Whisper (Tier 1)
        if (process.env.GROQ_API_KEY && (preferredProvider === 'groq' || !process.env.OPENAI_API_KEY)) {
            try {
                const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
                const fileStream = typeof audioInput === 'string' ? fs.createReadStream(audioInput) : audioInput;
                
                const transcription = await groq.audio.transcriptions.create({
                    file: fileStream,
                    model: 'whisper-large-v3-turbo',
                    response_format: 'verbose_json',
                    language
                });

                const words = (transcription.words || []).map(item => ({
                    w: item.word,
                    start: item.start,
                    end: item.end
                }));

                return {
                    text: transcription.text || '',
                    words,
                    durationSec: transcription.duration || (words.length > 0 ? words[words.length - 1].end : 0),
                    language: transcription.language || language,
                    provider: 'groq:whisper-large-v3-turbo'
                };
            } catch (err) {
                console.warn('[WhisperPipeline] Groq whisper failed, falling back:', err.message);
            }
        }

        // 3. OpenAI Whisper (Tier 2)
        if (process.env.OPENAI_API_KEY) {
            try {
                const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
                const fileStream = typeof audioInput === 'string' ? fs.createReadStream(audioInput) : audioInput;

                const transcription = await openai.audio.transcriptions.create({
                    file: fileStream,
                    model: 'whisper-1',
                    response_format: 'verbose_json',
                    timestamp_granularities: ['word'],
                    language
                });

                const words = (transcription.words || []).map(item => ({
                    w: item.word,
                    start: item.start,
                    end: item.end
                }));

                return {
                    text: transcription.text || '',
                    words,
                    durationSec: transcription.duration || 0,
                    language: transcription.language || language,
                    provider: 'openai:whisper-1'
                };
            } catch (err) {
                console.warn('[WhisperPipeline] OpenAI whisper failed, falling back:', err.message);
            }
        }

        // 4. Offline Fallback
        return this.mockTranscribe(audioInput, options);
    }

    /**
     * Deterministic Mock Adapter using fixtures
     */
    static mockTranscribe(audioInput, options = {}) {
        let fixturePath = path.join(FIXTURES_DIR, 'sample_transcription.json');
        if (fs.existsSync(fixturePath)) {
            try {
                const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
                return fixture;
            } catch (_) {}
        }

        // Default synthetic structured transcript with word timestamps
        const text = "Good morning class. Today we will explore object oriented programming and class inheritance. For example, a subclass extends a base class to inherit fields and methods.";
        const tokens = text.split(/\s+/);
        let currentTime = 1.0;
        const words = tokens.map(token => {
            const start = Math.round(currentTime * 100) / 100;
            currentTime += 0.35;
            const end = Math.round(currentTime * 100) / 100;
            return { w: token, start, end };
        });

        return {
            text,
            words,
            durationSec: Math.round(currentTime),
            language: options.language || 'en',
            provider: 'mock:fixture'
        };
    }
}

module.exports = WhisperPipeline;

