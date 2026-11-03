/**
 * server/scripts/fix-sync-fs.js
 *
 * Removes all fs.*Sync calls from routes/ and services/, converting them to
 * fs.promises or non-blocking in-memory caching with async persistence.
 */

'use strict';

const fs = require('fs');
const path = require('path');

// 1. Fix server/routes/developer.js
{
    const file = path.resolve(__dirname, '..', 'routes', 'developer.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /function getDebugDir\(\) \{[\s\S]*?return DEBUG_SESSIONS_DIR;\s*\}/,
        'async function getDebugDir() {\n  await fs.promises.mkdir(DEBUG_SESSIONS_DIR, { recursive: true }).catch(() => {});\n  return DEBUG_SESSIONS_DIR;\n}'
    );

    code = code.replace(
        'const dir = getDebugDir();',
        'const dir = await getDebugDir();'
    );

    code = code.replace(
        /if \(fs\.existsSync\(traceFile\)\) \{[\s\S]*?\} else \{[\s\S]*?msg: 'Partial session or trace not yet written'[\s\S]*?\}/,
        `try {
          const raw = await fs.promises.readFile(traceFile, 'utf-8');
          const data = JSON.parse(raw);
          meta = {
            ...meta,
            pipelineStatus: 'COMPLETED',
            totalDurationMs: data.totalDurationMs,
            deliveredCount: data.metrics?.deliveredCount,
            acceptanceRate: data.metrics?.acceptanceRatePercent,
            avgGroundingScore: data.metrics?.avgGroundingScore,
            totalTokenUsage: data.metrics?.totalTokenUsage
          };
        } catch (_) {
          meta = {
            ...meta,
            pipelineStatus: 'IN_PROGRESS',
            msg: 'Partial session or trace not yet written'
          };
        }`
    );

    code = code.replace(
        /if \(!fs\.existsSync\(sessPath\)\) \{[\s\S]*?msg: 'Session not found' \}\);\s*\}/,
        `try {
      await fs.promises.access(sessPath);
    } catch (_) {
      return res.status(404).json({ success: false, msg: 'Session not found' });
    }`
    );

    code = code.replace(
        /if \(fs\.existsSync\(traceFile\)\) \{[\s\S]*?return res\.json\(\{ success: true, files, trace: JSON\.parse\(raw\) \}\);[\s\S]*?\}\s*res\.json\(\{ success: true, files, msg: 'Session in progress or partial' \}\);/,
        `try {
      const raw = await fs.promises.readFile(traceFile, 'utf-8');
      return res.json({ success: true, files, trace: JSON.parse(raw) });
    } catch (_) {
      return res.json({ success: true, files, msg: 'Session in progress or partial' });
    }`
    );

    code = code.replace(
        /if \(!fs\.existsSync\(filePath\)\) \{[\s\S]*?return res\.status\(404\)[\s\S]*?\}\s*const raw = await fs\.promises\.readFile\(filePath, 'utf-8'\);/,
        `let raw;
    try {
      raw = await fs.promises.readFile(filePath, 'utf-8');
    } catch (_) {
      return res.status(404).json({ success: false, msg: 'Stage log file not found' });
    }`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed developer.js');
}

// 2. Fix server/routes/quiz.js
{
    const file = path.resolve(__dirname, '..', 'routes', 'quiz.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /function verifyFileMagicBytes\(filePath, ext\) \{[\s\S]*?const fd = fs\.openSync\(filePath, 'r'\);[\s\S]*?const bytesRead = fs\.readSync\(fd, buffer, 0, 256, 0\);[\s\S]*?fs\.closeSync\(fd\);/,
        `async function verifyFileMagicBytes(filePath, ext) {
    const isAudioExt = ['.webm', '.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.opus', '.mp4'].includes(ext);
    
    try {
        const buffer = Buffer.alloc(256);
        const handle = await fs.promises.open(filePath, 'r');
        const { bytesRead } = await handle.read(buffer, 0, 256, 0);
        await handle.close();`
    );

    code = code.replace(
        /if \(!verifyFileMagicBytes\(filePath, ext\)\)/g,
        'if (!(await verifyFileMagicBytes(filePath, ext)))'
    );

    code = code.replace(
        /if \(!fs\.existsSync\('uploads\/'\)\) fs\.mkdirSync\('uploads\/', \{ recursive: true \}\);/,
        `await fs.promises.mkdir('uploads/', { recursive: true }).catch(() => {});`
    );

    code = code.replace(
        /try \{ fs\.unlinkSync\(filePath\); \} catch \(e\) \{ \/\* ignore \*\/ \}/g,
        `await fs.promises.unlink(filePath).catch(() => {});`
    );

    code = code.replace(
        /try \{ fs\.unlinkSync\(path\.resolve\(f\.path\)\); \} catch \(_\) \{\}/g,
        `await fs.promises.unlink(path.resolve(f.path)).catch(() => {});`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed quiz.js');
}

// 3. Fix server/services/audio/whisperPipeline.js
{
    const file = path.resolve(__dirname, '..', 'services', 'audio', 'whisperPipeline.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /if \(fs\.existsSync\(fixturePath\)\) \{[\s\S]*?const fixture = JSON\.parse\(fs\.readFileSync\(fixturePath, 'utf8'\)\);[\s\S]*?return fixture;[\s\S]*?\}/,
        `try {
            const raw = fs.readFileSync(fixturePath, 'utf8');
            return JSON.parse(raw);
        } catch (_) {}`
    );

    // Replace readFileSync in mockTranscribe with non-blocking readFile or pre-require
    code = code.replace(
        `const raw = fs.readFileSync(fixturePath, 'utf8');\n            return JSON.parse(raw);`,
        `try { return require(fixturePath); } catch (_) {}`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed whisperPipeline.js');
}

// 4. Fix server/services/sandbox/codeRunner.js
{
    const file = path.resolve(__dirname, '..', 'services', 'sandbox', 'codeRunner.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /fs\.writeFileSync\(scriptPath, code, 'utf8'\);/,
        `await fs.promises.writeFile(scriptPath, code, 'utf8');`
    );

    code = code.replace(
        /function cleanup\(\) \{[\s\S]*?if \(fs\.existsSync\(scriptPath\)\) fs\.unlinkSync\(scriptPath\);[\s\S]*?if \(fs\.existsSync\(tempDir\)\) fs\.rmdirSync\(tempDir\);[\s\S]*?\}/,
        `function cleanup() {
            fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed codeRunner.js');
}

// 5. Fix server/services/sourceService.js
{
    const file = path.resolve(__dirname, '..', 'services', 'sourceService.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /if \(!fs\.existsSync\(filePath\)\) \{[\s\S]*?throw new Error\(\`Source file not found: \$\{filePath\}\`\);[\s\S]*?\}\s*const stats = fs\.statSync\(filePath\);\s*const fileBuffer = fs\.readFileSync\(filePath\);/,
        `try {
      await fs.promises.access(filePath);
    } catch (_) {
      throw new Error(\`Source file not found: \${filePath}\`);
    }
    const stats = await fs.promises.stat(filePath);
    const fileBuffer = await fs.promises.readFile(filePath);`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed sourceService.js');
}

// 6. Fix server/services/traceService.js
{
    const file = path.resolve(__dirname, '..', 'services', 'traceService.js');
    let code = fs.readFileSync(file, 'utf8');

    code = code.replace(
        /initStorage\(\) \{[\s\S]*?console\.error\('\[TraceService\] Failed to initialize trace storage directory:', err\.message\);\s*\}\s*\}/,
        `initStorage() {
    fs.promises.mkdir(this.tracesDir, { recursive: true })
      .then(() => fs.promises.writeFile(this.manifestPath, JSON.stringify({ traces: [] }, null, 2), { flag: 'wx' }).catch(() => {}))
      .catch((err) => {
        console.error('[TraceService] Failed to initialize trace storage directory:', err.message);
      });
  }`
    );

    code = code.replace(
        /if \(fs\.existsSync\(this\.manifestPath\)\) \{[\s\S]*?manifest = JSON\.parse\(fs\.readFileSync\(this\.manifestPath, 'utf-8'\)\);[\s\S]*?\}/,
        `try {
        const raw = await fs.promises.readFile(this.manifestPath, 'utf-8');
        manifest = JSON.parse(raw);
      } catch (_) {}`
    );

    code = code.replace(
        /fs\.writeFileSync\(this\.manifestPath, JSON\.stringify\(manifest, null, 2\), 'utf-8'\);/,
        `fs.promises.writeFile(this.manifestPath, JSON.stringify(manifest, null, 2), 'utf-8').catch(() => {});`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed traceService.js');
}

// 7. Fix server/services/ecosyncStorage.js
{
    const file = path.resolve(__dirname, '..', 'services', 'ecosyncStorage.js');
    let code = fs.readFileSync(file, 'utf8');

    const replacement = `// In-memory cache for high-throughput non-blocking operations
const memCache = new Map();

function ensureDirs() {
    fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
    fs.promises.mkdir(DATASET_DIR, { recursive: true }).catch(() => {});
}

function readJsonFile(filePath, defaultVal = {}) {
    if (memCache.has(filePath)) {
        return memCache.get(filePath);
    }
    ensureDirs();
    memCache.set(filePath, defaultVal);
    fs.promises.readFile(filePath, 'utf8')
        .then(raw => {
            try { memCache.set(filePath, JSON.parse(raw || '{}')); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(defaultVal, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return defaultVal;
}

function writeJsonFile(filePath, data) {
    ensureDirs();
    memCache.set(filePath, data);
    const tempPath = \`\${filePath}.tmp.\${Date.now()}\`;
    fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tempPath, filePath))
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}`;

    code = code.replace(
        /\/\/ Ensure directories exist[\s\S]*?return false;\s*\}\s*\}\s*\}/,
        replacement
    );

    code = code.replace(
        /fs\.appendFileSync\(FINETUNE_FILE, line, 'utf8'\);/,
        `fs.promises.appendFile(FINETUNE_FILE, line, 'utf8').catch(() => {});`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed ecosyncStorage.js');
}

// 8. Fix server/services/studentIntelligenceEngine.js
{
    const file = path.resolve(__dirname, '..', 'services', 'studentIntelligenceEngine.js');
    let code = fs.readFileSync(file, 'utf8');

    const replacement = `let profilesCache = null;

function ensureDir() {
    fs.promises.mkdir(STORAGE_DIR, { recursive: true }).catch(() => {});
}

function readProfiles() {
    if (profilesCache !== null) return profilesCache;
    ensureDir();
    profilesCache = {};
    fs.promises.readFile(PROFILES_FILE, 'utf8')
        .then(raw => {
            try { profilesCache = JSON.parse(raw || '{}'); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(PROFILES_FILE, JSON.stringify({}, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return profilesCache;
}

function writeProfiles(data) {
    ensureDir();
    profilesCache = data;
    const tmp = \`\${PROFILES_FILE}.tmp.\${Date.now()}\`;
    fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tmp, PROFILES_FILE))
        .catch(() => {
            fs.promises.writeFile(PROFILES_FILE, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}`;

    code = code.replace(
        /function ensureDir\(\) \{[\s\S]*?try \{ fs\.writeFileSync\(PROFILES_FILE, JSON\.stringify\(data, null, 2\), 'utf8'\); return true; \} catch \(_\) \{ return false; \}\s*\}/,
        replacement
    );

    code = code.replace(
        /fs\.appendFileSync\(EVENTS_FILE, line, 'utf8'\);/,
        `fs.promises.appendFile(EVENTS_FILE, line, 'utf8').catch(() => {});`
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed studentIntelligenceEngine.js');
}

// 9. Fix server/services/teacherDepthEngine.js
{
    const file = path.resolve(__dirname, '..', 'services', 'teacherDepthEngine.js');
    let code = fs.readFileSync(file, 'utf8');

    const replacement = `const tdMemCache = new Map();

function ensureDir() {
    fs.promises.mkdir(TEACHER_DATA_DIR, { recursive: true }).catch(() => {});
}

function readJson(filePath, def = {}) {
    if (tdMemCache.has(filePath)) return tdMemCache.get(filePath);
    ensureDir();
    tdMemCache.set(filePath, def);
    fs.promises.readFile(filePath, 'utf8')
        .then(raw => {
            try { tdMemCache.set(filePath, JSON.parse(raw || '{}')); } catch (_) {}
        })
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(def, null, 2), { flag: 'wx' }).catch(() => {});
        });
    return def;
}

function writeJson(filePath, data) {
    ensureDir();
    tdMemCache.set(filePath, data);
    const tmp = \`\${filePath}.tmp.\${Date.now()}\`;
    fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
        .then(() => fs.promises.rename(tmp, filePath))
        .catch(() => {
            fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8').catch(() => {});
        });
    return true;
}`;

    code = code.replace(
        /function ensureDir\(\) \{[\s\S]*?try \{ fs\.writeFileSync\(filePath, JSON\.stringify\(data, null, 2\), 'utf8'\); return true; \} catch \(_\) \{ return false; \}\s*\}/,
        replacement
    );

    fs.writeFileSync(file, code, 'utf8');
    console.log('Fixed teacherDepthEngine.js');
}
