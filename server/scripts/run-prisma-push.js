/**
 * server/scripts/run-prisma-push.js
 *
 * Runs `prisma db push` with real credentials loaded from .env
 */

'use strict';

const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

console.log('Running prisma db push with DATABASE_URL loaded...');

const prismaBuild = path.resolve(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
const schemaPath = path.resolve(__dirname, '..', 'prisma', 'schema.prisma');

const res = spawnSync(process.execPath, [prismaBuild, 'db', 'push', `--schema=${schemaPath}`, '--accept-data-loss'], {
    env: { ...process.env },
    encoding: 'utf8'
});

console.log(res.stdout);
if (res.stderr) console.error(res.stderr);

const outPath = path.resolve(__dirname, '..', '..', 'docs', 'verification', 'prisma-db-push.txt');
fs.writeFileSync(outPath, (res.stdout || '') + '\n' + (res.stderr || ''), 'utf8');
console.log('Saved migration output to:', outPath);

process.exit(res.status || 0);
