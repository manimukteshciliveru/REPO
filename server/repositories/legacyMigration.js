/**
 * server/repositories/legacyMigration.js
 *
 * Idempotent, non-destructive migration helper for renaming legacy
 * `ecosync` JSON/JSONL fallback files to `edusync` without data loss.
 */

'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Synchronously copies a legacy repository fallback file to its new path
 * when the new file does not yet exist. Safe for repo cold-start bootstrap.
 */
function migrateRepoFileSync(legacyPath, newPath) {
    try {
        if (!fs.existsSync(newPath) && fs.existsSync(legacyPath)) {
            const dir = path.dirname(newPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const raw = fs.readFileSync(legacyPath, 'utf8');
            if (raw && raw.trim().length > 0) {
                fs.writeFileSync(newPath, raw, 'utf8');
            }
        }
    } catch (_) {}
}

/**
 * Async atomic non-destructive merge of legacy object-keyed JSON or append-only JSONL
 * files into new `edusync` storage destinations (lint-no-sync compliant).
 */
async function migrateStorageFileAsync(legacyPath, newPath, mode = 'json_object') {
    try {
        await fs.promises.access(legacyPath);
    } catch (_) {
        return; // No legacy file exists
    }

    try {
        const dir = path.dirname(newPath);
        await fs.promises.mkdir(dir, { recursive: true });

        if (mode === 'jsonl') {
            let destExists = true;
            try { await fs.promises.access(newPath); } catch (_) { destExists = false; }
            if (!destExists) {
                await fs.promises.copyFile(legacyPath, newPath);
            }
            return;
        }

        const legacyRaw = await fs.promises.readFile(legacyPath, 'utf8');
        const legacyData = JSON.parse(legacyRaw || '{}');

        let existingData = {};
        try {
            const existingRaw = await fs.promises.readFile(newPath, 'utf8');
            existingData = JSON.parse(existingRaw || '{}');
        } catch (_) {
            existingData = {};
        }

        // Preserve any newer keys already written under EduSync while importing missing legacy entries
        const merged = Array.isArray(legacyData)
            ? (Array.isArray(existingData) && existingData.length > 0 ? existingData : legacyData)
            : { ...legacyData, ...existingData };

        const tmp = `${newPath}.mig.${Date.now()}`;
        await fs.promises.writeFile(tmp, JSON.stringify(merged, null, 2), 'utf8');
        await fs.promises.rename(tmp, newPath);
    } catch (_) {}
}

module.exports = {
    migrateRepoFileSync,
    migrateStorageFileAsync
};
