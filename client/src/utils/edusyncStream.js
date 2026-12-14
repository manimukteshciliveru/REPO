import { API_BASE_URL } from './api';

/**
 * Connects to an EduSync SSE streaming endpoint (`POST /edusync/learn/stream` or `POST /edusync/doubt/stream`)
 * with full JWT auth headers, credential cookies, and clean AbortController cancellation.
 */
export async function streamEduSyncSse({
    endpoint,
    body = {},
    signal,
    onMeta,
    onDelta,
    onDone,
    onError
}) {
    let token = null;
    try {
        token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    } catch (_) {}

    const url = `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...(token ? {
                'Authorization': `Bearer ${token}`,
                'x-auth-token': token
            } : {})
        },
        credentials: 'include',
        body: JSON.stringify(body),
        signal
    });

    if (!response.ok) {
        let errMsg = `Stream failed (${response.status})`;
        try {
            const parsed = await response.json();
            errMsg = parsed?.error || parsed?.message || errMsg;
        } catch (_) {}
        const err = new Error(errMsg);
        err.status = response.status;
        if (onError) onError(err);
        throw err;
    }

    if (!response.body || !response.body.getReader) {
        throw new Error('Readable stream unavailable in this browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalPayload = null;

    const processEventBlock = (rawBlock) => {
        if (!rawBlock.trim()) return;
        const lines = rawBlock.split(/\r?\n/);
        let eventName = 'message';
        const dataLines = [];

        for (const line of lines) {
            if (line.startsWith(':')) continue; // heartbeat comment
            if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
            }
        }

        if (dataLines.length === 0) return;
        const dataStr = dataLines.join('\n');
        let payload = null;
        try {
            payload = JSON.parse(dataStr);
        } catch (_) {
            payload = { raw: dataStr };
        }

        if (eventName === 'meta') {
            if (onMeta) onMeta(payload);
        } else if (eventName === 'chunk') {
            if (onDelta && typeof payload?.delta === 'string') {
                onDelta(payload.delta);
            }
        } else if (eventName === 'done') {
            finalPayload = payload;
            if (onDone) onDone(payload);
        } else if (eventName === 'error') {
            const err = new Error(payload?.message || 'Streaming error');
            if (onError) onError(err);
            throw err;
        }
    };

    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            // Normalize CRLF and split SSE frames separated by blank line
            const normalized = buffer.replace(/\r\n/g, '\n');
            const parts = normalized.split('\n\n');
            buffer = parts.pop() || '';
            for (const block of parts) {
                processEventBlock(block);
            }
        }

        // Flush any remaining complete frame
        if (buffer.trim()) {
            processEventBlock(buffer);
        }
    } finally {
        try {
            reader.releaseLock();
        } catch (_) {}
    }

    return finalPayload;
}
