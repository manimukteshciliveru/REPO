import { useState, useEffect, useRef, useCallback } from 'react';

export function useAiVoice(initialLanguage = 'en') {
    const [currentLanguage, setCurrentLanguage] = useState(initialLanguage);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [speechRate, setSpeechRate] = useState(1.0);
    const [isListening, setIsListening] = useState(false);
    const [isInterrupted, setIsInterrupted] = useState(false);
    const [hasSupport, setHasSupport] = useState(false);
    const [voices, setVoices] = useState([]);
    const [selectedVoice, setSelectedVoice] = useState(null);

    const recognitionRef = useRef(null);
    const onEndCallbackRef = useRef(null);
    const keepAliveRef = useRef(null);
    const lastSpokenTextRef = useRef('');

    const clearKeepAlive = useCallback(() => {
        if (keepAliveRef.current) {
            clearInterval(keepAliveRef.current);
            keepAliveRef.current = null;
        }
    }, []);

    const setLanguage = useCallback((langCode) => {
        if (!langCode) return;
        setCurrentLanguage(langCode);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            const available = window.speechSynthesis.getVoices();
            const prefix = langCode.toLowerCase().split('-')[0];
            const matching = available.find(v => v.lang.toLowerCase().startsWith(prefix))
                || available.find(v => v.lang.startsWith('en'))
                || available[0];
            if (matching) setSelectedVoice(matching);
        }
    }, []);


    // Initialize Web Speech API Synthesis & Voices
    useEffect(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            setHasSupport(true);

            const updateVoices = () => {
                const available = window.speechSynthesis.getVoices();
                setVoices(available);
                // Prefer natural English voices (Google, Microsoft, Natural)
                const preferred = available.find(v => 
                    (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('David')) &&
                    v.lang.startsWith('en')
                ) || available.find(v => v.lang.startsWith('en')) || available[0];

                if (preferred) setSelectedVoice(preferred);
            };

            updateVoices();
            if (window.speechSynthesis.onvoiceschanged !== undefined) {
                window.speechSynthesis.onvoiceschanged = updateVoices;
            }
        }

        return () => {
            clearKeepAlive();
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
            if (recognitionRef.current) {
                try { recognitionRef.current.abort(); } catch (_) {}
            }
        };
    }, [clearKeepAlive]);

    // Speak Function
    const speak = useCallback((text, onEnd) => {
        if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
            if (onEnd) onEnd();
            return;
        }

        // Cancel any current utterance and reset keep-alive
        clearKeepAlive();
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        setIsPaused(false);

        // Sanitize text from markdown formatting or raw code symbols
        const cleanText = text
            .replace(/```[\s\S]*?```/g, 'Code block omitted for brevity.')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/[#*_~>]/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/\s+/g, ' ')
            .trim();

        if (!cleanText) {
            if (onEnd) onEnd();
            return;
        }

        lastSpokenTextRef.current = text;
        setIsInterrupted(false);
        const utterance = new SpeechSynthesisUtterance(cleanText);
        const prefix = (currentLanguage || 'en').toLowerCase().split('-')[0];
        const voiceForLang = voices.find(v => v.lang.toLowerCase().startsWith(prefix)) || selectedVoice;
        if (voiceForLang) utterance.voice = voiceForLang;
        utterance.lang = voiceForLang?.lang || (prefix === 'hi' ? 'hi-IN' : prefix === 'te' ? 'te-IN' : 'en-US');
        utterance.rate = speechRate;
        utterance.pitch = 1.0;

        utterance.onstart = () => {
            setIsSpeaking(true);
            setIsPaused(false);

            // Chrome/Chromium 15-second cutoff bug fix:
            // Periodically ping pause/resume to keep the native speech synthesizer alive
            clearKeepAlive();
            keepAliveRef.current = setInterval(() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    if (!window.speechSynthesis.speaking) {
                        clearKeepAlive();
                    } else {
                        window.speechSynthesis.pause();
                        window.speechSynthesis.resume();
                    }
                }
            }, 10000);
        };

        utterance.onend = () => {
            clearKeepAlive();
            setIsSpeaking(false);
            setIsPaused(false);
            if (onEnd) onEnd();
        };

        utterance.onerror = (e) => {
            clearKeepAlive();
            console.warn('[useAiVoice] Speech synthesis error:', e);
            setIsSpeaking(false);
            setIsPaused(false);
            if (onEnd) onEnd();
        };

        onEndCallbackRef.current = onEnd;
        window.speechSynthesis.speak(utterance);
    }, [selectedVoice, speechRate, currentLanguage, voices, clearKeepAlive]);

    const pause = useCallback(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && isSpeaking && !isPaused) {
            window.speechSynthesis.pause();
            setIsPaused(true);
        }
    }, [isSpeaking, isPaused]);

    const resume = useCallback(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && isPaused) {
            window.speechSynthesis.resume();
            setIsPaused(false);
        }
    }, [isPaused]);

    const stop = useCallback(() => {
        clearKeepAlive();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
            setIsPaused(false);
        }
    }, [clearKeepAlive]);

    // Barge-In interrupt: immediately halts TTS so student can ask a question mid-sentence
    const interrupt = useCallback(() => {
        clearKeepAlive();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
        setIsPaused(false);
        setIsInterrupted(true);
    }, [clearKeepAlive]);

    // Speech Recognition (Mic Input, language-matched)
    const startListening = useCallback((onResult, onError) => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            if (onError) onError('Speech recognition not supported in this browser.');
            return;
        }

        try {
            if (recognitionRef.current) {
                recognitionRef.current.abort();
            }

            const rec = new SpeechRec();
            const prefix = (currentLanguage || 'en').toLowerCase().split('-')[0];
            rec.lang = prefix === 'hi' ? 'hi-IN' : prefix === 'te' ? 'te-IN' : 'en-US';
            rec.continuous = false;
            rec.interimResults = false;

            rec.onstart = () => setIsListening(true);
            rec.onend = () => setIsListening(false);
            rec.onerror = (event) => {
                setIsListening(false);
                if (onError) onError(event.error);
            };

            rec.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                if (onResult) onResult(transcript);
            };

            recognitionRef.current = rec;
            rec.start();
        } catch (err) {
            setIsListening(false);
            if (onError) onError(err.message);
        }
    }, [currentLanguage]);

    const stopListening = useCallback(() => {
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            } catch (_) {}
            setIsListening(false);
        }
    }, []);

    return {
        hasSupport,
        isSpeaking,
        isPaused,
        speechRate,
        setSpeechRate,
        voices,
        selectedVoice,
        setSelectedVoice,
        speak,
        pause,
        resume,
        stop,
        interrupt,
        isInterrupted,
        setIsInterrupted,
        lastSpokenText: lastSpokenTextRef.current,
        isListening,
        startListening,
        stopListening,
        currentLanguage,
        setLanguage
    };
}

export default useAiVoice;
