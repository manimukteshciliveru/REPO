const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '..', 'services', 'teacherDepthEngine.js');
let code = fs.readFileSync(file, 'utf8');

// Replace readJson and writeJson definitions
const helpers = `async function ensureDir() {
    await fs.promises.mkdir(TEACHER_DATA_DIR, { recursive: true }).catch(() => {});
}

async function readJson(filePath, def = {}) {
    try {
        await ensureDir();
        const raw = await fs.promises.readFile(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (_) {
        return def;
    }
}

async function writeJson(filePath, data) {
    try {
        await ensureDir();
        const tmp = \`\${filePath}.tmp.\${Date.now()}\`;
        await fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
        await fs.promises.rename(tmp, filePath);
        return true;
    } catch (e) {
        try {
            await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
            return true;
        } catch (_) {
            return false;
        }
    }
}`;

code = code.replace(
    /const tdMemCache[\s\S]*?return true;\s*\}/,
    helpers
);

// Make submitDispute async and await readJson/writeJson
code = code.replace(
    /static submitDispute\(([\s\S]*?)\) \{([\s\S]*?)const disputes = readJson\(([\s\S]*?)\);([\s\S]*?)writeJson\(([\s\S]*?)\);([\s\S]*?)const sessions = readJson\(([\s\S]*?)\);([\s\S]*?)writeJson\(([\s\S]*?)\);/,
    `static async submitDispute($1) {$2const disputes = await readJson($3);$4await writeJson($5);$6const sessions = await readJson($7);$8await writeJson($9);`
);

// Make getDisputes async and await readJson
code = code.replace(
    /static getDisputes\(teacherId = null\) \{[\s\S]*?const disputes = readJson\(DISPUTES_FILE, \[\]\);/,
    `static async getDisputes(teacherId = null) {\n        const disputes = await readJson(DISPUTES_FILE, []);`
);

// In _assessPrerequisiteGaps: await readJson
code = code.replace(
    /const allLedgers = readJson\(LEDGER_FILE, \{\}\);/g,
    'const allLedgers = await readJson(LEDGER_FILE, {});'
);

// In _persistSession: make it async and await
code = code.replace(
    /static _persistSession\(sessionId, record\) \{/,
    'static async _persistSession(sessionId, record) {'
);

code = code.replace(
    /const all = readJson\(SESSIONS_FILE, \{\}\);[\s\S]*?writeJson\(SESSIONS_FILE, all\);[\s\S]*?const all = readJson\(PROFILES_FILE, \{\}\);[\s\S]*?writeJson\(PROFILES_FILE, all\);[\s\S]*?const all = readJson\(LEDGER_FILE, \{\}\);[\s\S]*?writeJson\(LEDGER_FILE, all\);/,
    `const all = await readJson(SESSIONS_FILE, {});
        all[sessionId] = record;
        await writeJson(SESSIONS_FILE, all);

        // Update teacher rolling metrics profile
        const teacherId = record.teacherId;
        if (teacherId) {
            const allProfiles = await readJson(PROFILES_FILE, {});
            const prof = allProfiles[teacherId] || {
                teacherId,
                totalSessions: 0,
                rollingAverages: {},
                lastSessionDate: null,
                strengthsConsolidated: [],
                weaknessesConsolidated: []
            };

            prof.totalSessions += 1;
            prof.lastSessionDate = record.createdAt;

            for (const [dim, score] of Object.entries(record.scores || {})) {
                const prevAvg = prof.rollingAverages[dim] || score;
                prof.rollingAverages[dim] = Math.round(((prevAvg * (prof.totalSessions - 1)) + score) / prof.totalSessions);
            }

            prof.strengthsConsolidated = Array.from(new Set([...(prof.strengthsConsolidated || []), ...(record.strengths || [])])).slice(0, 10);
            prof.weaknessesConsolidated = Array.from(new Set([...(prof.weaknessesConsolidated || []), ...(record.weaknesses || [])])).slice(0, 10);

            allProfiles[teacherId] = prof;
            await writeJson(PROFILES_FILE, allProfiles);
        }

        // Update class curriculum ledger if applicable
        if (record.className && record.teacherId) {
            const ledgerKey = \`\${record.teacherId}_\${record.className}\`;
            const allLedgersMap = await readJson(LEDGER_FILE, {});
            const classLedger = allLedgersMap[ledgerKey] || {
                teacherId: record.teacherId,
                className: record.className,
                lectureHistory: []
            };

            classLedger.lectureHistory.push({
                sessionId,
                unit: record.unit,
                topic: record.topic,
                date: record.createdAt,
                conceptsCovered: record.conceptsCovered || [],
                depthScores: record.scores
            });

            allLedgersMap[ledgerKey] = classLedger;
            await writeJson(LEDGER_FILE, allLedgersMap);
        }`
);

// In getTeacherProfile: await readJson
code = code.replace(
    /const profile = readJson\(PROFILES_FILE, \{\}\)\[teacherId\];/,
    'const profile = (await readJson(PROFILES_FILE, {}))[teacherId];'
);

// In getSession: await readJson
code = code.replace(
    /static getSession\(sessionId\) \{[\s\S]*?const all = readJson\(SESSIONS_FILE, \{\}\);/,
    'static async getSession(sessionId) {\n        const all = await readJson(SESSIONS_FILE, {});'
);

// In getClassLedger: await readJson
code = code.replace(
    /static getClassLedger\(teacherId, className\) \{[\s\S]*?const all = readJson\(LEDGER_FILE, \{\}\);/,
    'static async getClassLedger(teacherId, className) {\n        const all = await readJson(LEDGER_FILE, {});'
);

// In listRecentSessions: await readJson
code = code.replace(
    /static listRecentSessions\(teacherId, limit = 10\) \{[\s\S]*?const all = readJson\(SESSIONS_FILE, \{\}\);/,
    'static async listRecentSessions(teacherId, limit = 10) {\n        const all = await readJson(SESSIONS_FILE, {});'
);

// In analyzeDepth: await _persistSession
code = code.replace(
    /this\._persistSession\(sessionId, sessionRecord\);/,
    'await this._persistSession(sessionId, sessionRecord);'
);

fs.writeFileSync(file, code, 'utf8');
console.log('Successfully updated teacherDepthEngine.js to async fs');

