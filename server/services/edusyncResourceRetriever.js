/**
 * server/services/edusyncResourceRetriever.js
 *
 * Free, Legal Open-Access Educational RAG Retriever & Local BM25 Grounding.
 * Uses ONLY zero-cost open REST APIs & official educational portals (never scrapes):
 *  - Wikipedia REST & MediaWiki API (factual summaries & canonical URLs)
 *  - arXiv Atom API (Physics, Mathematics, CS & AI literature)
 *  - Local Okapi BM25Retriever over student-uploaded materials
 *  - Verified Free Educational Portals (OpenStax, MIT OCW, Khan Academy, PhET, Desmos, MDN)
 */

'use strict';

const axios = require('axios');
const BM25Retriever = require('../engine/evidence/bm25Retriever');

const ragCache = new Map();
const RAG_CACHE_TTL_MS = 60 * 60 * 1000;
const HTTP_TIMEOUT_MS = 2200;

async function fetchWikipediaSummary(topic = '', signal = null) {
    if (!topic) return null;
    try {
        const searchResp = await axios.get('https://en.wikipedia.org/w/api.php', {
            params: {
                action: 'query',
                list: 'search',
                srsearch: topic,
                format: 'json',
                srlimit: 2,
                origin: '*'
            },
            timeout: HTTP_TIMEOUT_MS,
            signal,
            headers: { 'User-Agent': 'EduSyncLearningAssistant/1.0 (Educational App)' }
        });

        const topHit = searchResp.data?.query?.search?.[0];
        const title = topHit?.title || topic;
        const encoded = encodeURIComponent(title.replace(/\s+/g, '_'));

        const summaryResp = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
            timeout: HTTP_TIMEOUT_MS,
            signal,
            headers: { 'User-Agent': 'EduSyncLearningAssistant/1.0 (Educational App)' }
        });

        const d = summaryResp.data;
        if (!d?.extract || d.type === 'disambiguation') return null;

        return {
            source: 'Wikipedia',
            title: d.title || title,
            url: d.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encoded}`,
            snippet: String(d.extract).slice(0, 650)
        };
    } catch (_) {
        return null;
    }
}

async function fetchArxivPapers(topic = '', signal = null) {
    if (!topic) return [];
    try {
        const resp = await axios.get('http://export.arxiv.org/api/query', {
            params: {
                search_query: `all:${topic}`,
                start: 0,
                max_results: 2
            },
            timeout: HTTP_TIMEOUT_MS,
            signal
        });

        const xml = String(resp.data || '');
        const entries = xml.split('<entry>').slice(1);
        const results = [];

        for (const entry of entries) {
            const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
            const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
            const sumMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
            if (titleMatch && idMatch && sumMatch) {
                results.push({
                    source: 'arXiv',
                    title: titleMatch[1].replace(/\s+/g, ' ').trim(),
                    url: idMatch[1].replace('http://', 'https://').trim(),
                    snippet: sumMatch[1].replace(/\s+/g, ' ').trim().slice(0, 380)
                });
            }
        }
        return results;
    } catch (_) {
        return [];
    }
}

function getRelevantFreePortals(domainAnalysis = {}) {
    const domain = String(domainAnalysis.domain || '').toLowerCase();
    const subject = String(domainAnalysis.subject || '').toLowerCase();
    const q = encodeURIComponent(domainAnalysis.topic || '');
    const resources = [];

    if (/(physics|chemistry|biology|math|calculus|statistics|economics|science)/.test(`${domain} ${subject}`)) {
        resources.push({ name: 'OpenStax Free Textbooks', url: `https://openstax.org/subjects` });
        resources.push({ name: 'Khan Academy', url: `https://www.khanacademy.org/search?page_search_query=${q}` });
    }
    if (/(physics|chemistry|biology|waves|circuit|motion|optics)/.test(`${domain} ${subject} ${q}`)) {
        resources.push({ name: 'PhET Interactive Simulations', url: `https://phet.colorado.edu/en/simulations/filter?type=html` });
    }
    if (/(math|calculus|algebra|regression|linear|equation|probability|graph)/.test(`${domain} ${subject} ${q}`)) {
        resources.push({ name: 'Desmos Graphing Calculator', url: `https://www.desmos.com/calculator` });
    }
    if (/(computer science|software|algorithm|network|ai|machine learning|cyber|electronics)/.test(`${domain} ${subject}`)) {
        resources.push({ name: 'MIT OpenCourseWare', url: `https://ocw.mit.edu/search/?q=${q}` });
    }
    if (/(web|html|css|javascript|http|api|browser)/.test(`${domain} ${subject} ${q}`)) {
        resources.push({ name: 'MDN Web Docs', url: `https://developer.mozilla.org/en-US/search?q=${q}` });
    }

    if (resources.length === 0) {
        resources.push({ name: 'MIT OpenCourseWare', url: `https://ocw.mit.edu/search/?q=${q}` });
    }
    return resources.slice(0, 3);
}

function retrieveFromUploadedMaterial(query = '', materialText = '') {
    if (!materialText || materialText.trim().length < 20) return [];
    const paragraphs = materialText
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(p => p.length > 20);

    if (paragraphs.length === 0) {
        return [{
            source: 'Uploaded Study Material',
            title: 'Student Notes Excerpt',
            url: null,
            snippet: materialText.slice(0, 1200)
        }];
    }

    const bm25 = new BM25Retriever();
    bm25.index(paragraphs.map((text, idx) => ({ id: `mat_chunk_${idx}`, text })));
    const topMatches = bm25.search(query, 4);

    return (topMatches.length > 0 ? topMatches : paragraphs.slice(0, 3).map((text, idx) => ({ id: `mat_${idx}`, text })))
        .map((m, idx) => ({
            source: 'Uploaded Study Material',
            title: `Uploaded Notes Excerpt #${idx + 1}`,
            url: null,
            snippet: String(m.text || '').slice(0, 800)
        }));
}

/**
 * Retrieves grounded excerpts & official resource portals ONLY when beneficial.
 */
async function retrieveEducationalContext({
    query = '',
    domainAnalysis = {},
    materialText = '',
    signal = null
} = {}) {
    const startMs = Date.now();
    const citations = [];
    const localExcerpts = retrieveFromUploadedMaterial(query, materialText);
    citations.push(...localExcerpts);

    const freePortals = getRelevantFreePortals(domainAnalysis);

    // Gate external retrieval cleanly: skip for trivial/follow-up queries
    if (!domainAnalysis.needsRetrieval || signal?.aborted) {
        return {
            retrievalUsed: localExcerpts.length > 0,
            citations,
            freePortals,
            contextBlock: localExcerpts.map(c => `[${c.title}]\n${c.snippet}`).join('\n\n'),
            latencyMs: Date.now() - startMs
        };
    }

    const searchTopic = domainAnalysis.topic || query;
    const cacheKey = searchTopic.toLowerCase().trim();
    const cached = ragCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < RAG_CACHE_TTL_MS) {
        const merged = [...localExcerpts, ...cached.citations];
        return {
            retrievalUsed: merged.length > 0,
            citations: merged,
            freePortals,
            contextBlock: merged.map(c => `[${c.source}: ${c.title}]\n${c.snippet}`).join('\n\n'),
            latencyMs: 1
        };
    }

    const domainStr = `${domainAnalysis.domain || ''} ${domainAnalysis.subject || ''}`.toLowerCase();
    const shouldQueryArxiv = /(ai|machine learning|neural|quantum|physics|math|algorithm|distributed|cryptography)/.test(domainStr);

    const [wikiRes, arxivRes] = await Promise.all([
        fetchWikipediaSummary(searchTopic, signal),
        shouldQueryArxiv ? fetchArxivPapers(searchTopic, signal) : Promise.resolve([])
    ]);

    const externalCitations = [];
    if (wikiRes) externalCitations.push(wikiRes);
    if (Array.isArray(arxivRes) && arxivRes.length > 0) externalCitations.push(...arxivRes);

    if (externalCitations.length > 0) {
        ragCache.set(cacheKey, { ts: Date.now(), citations: externalCitations });
    }

    const allCitations = [...localExcerpts, ...externalCitations];
    return {
        retrievalUsed: allCitations.length > 0,
        citations: allCitations,
        freePortals,
        contextBlock: allCitations.map(c => `[${c.source}: ${c.title}]\n${c.snippet}`).join('\n\n'),
        latencyMs: Date.now() - startMs
    };
}

module.exports = {
    retrieveEducationalContext,
    retrieveFromUploadedMaterial,
    getRelevantFreePortals,
    fetchWikipediaSummary,
    fetchArxivPapers
};
