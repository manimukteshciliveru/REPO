/**
 * server/scripts/lint-no-sync.js
 *
 * Lint rule banning synchronous fs methods (fs.*Sync) in routes/ and services/.
 * In production Express services, synchronous filesystem operations block the
 * event loop, preventing timely processing of concurrent requests.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const TARGET_DIRS = [
    path.resolve(__dirname, '..', 'routes'),
    path.resolve(__dirname, '..', 'services')
];

const SYNC_PATTERN = /\bfs\.(?:read(?:File)?Sync|write(?:File)?Sync|existsSync|mkdirSync|unlinkSync|rmdirSync|renameSync|appendFileSync|statSync|copyFileSync|openSync|closeSync)\b/;

let violationCount = 0;
const violations = [];

function scanDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            scanDirectory(fullPath);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            checkFile(fullPath);
        }
    }
}

function checkFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, index) => {
        // Ignore comments
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

        if (SYNC_PATTERN.test(line)) {
            violationCount++;
            const relPath = path.relative(path.resolve(__dirname, '..'), filePath);
            violations.push({
                file: relPath,
                line: index + 1,
                content: trimmed
            });
        }
    });
}

for (const dir of TARGET_DIRS) {
    scanDirectory(dir);
}

if (violationCount > 0) {
    console.error(`\n❌ [LINT ERROR] Found ${violationCount} forbidden fs.*Sync call(s) in routes/services:`);
    violations.forEach(v => {
        console.error(`  - ${v.file}:${v.line} -> ${v.content}`);
    });
    console.error('\nSynchronous fs calls block the Node.js event loop. Replace with fs.promises or async alternatives.\n');
    process.exit(1);
} else {
    console.log('✓ [LINT PASS] Zero fs.*Sync calls found in routes/ and services/.');
    process.exit(0);
}

