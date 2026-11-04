const fs = require('fs');

// 1. whisperPipeline.js
let wp = fs.readFileSync('server/services/audio/whisperPipeline.js', 'utf8');
wp = wp.replace(/let fixturePath = path\.join\(FIXTURES_DIR, 'sample_transcription\.json'\);[\s\S]*?\/\/ Default synthetic/,
`let fixturePath = path.join(FIXTURES_DIR, 'sample_transcription.json');
        try {
            return require(fixturePath);
        } catch (_) {}

        // Default synthetic`);
fs.writeFileSync('server/services/audio/whisperPipeline.js', wp, 'utf8');

// 2. codeRunner.js
let cr = fs.readFileSync('server/services/sandbox/codeRunner.js', 'utf8');
cr = cr.replace(/function cleanup\(\) \{[\s\S]*?module\.exports = \{/,
`function cleanup() {
            fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
    });
}

module.exports = {`);
fs.writeFileSync('server/services/sandbox/codeRunner.js', cr, 'utf8');

// 3. teacherDepthEngine.js
let td = fs.readFileSync('server/services/teacherDepthEngine.js', 'utf8');
td = td.replace(/return true;\s*\}\s*\}\s*\/\/ ─── 7-Dimension/, 'return true;\n}\n\n// ─── 7-Dimension');
fs.writeFileSync('server/services/teacherDepthEngine.js', td, 'utf8');

console.log('Cleaned up syntax artifacts.');

