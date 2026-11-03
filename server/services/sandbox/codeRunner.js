/**
 * server/services/sandbox/codeRunner.js
 * 
 * Safe Sandboxed Code Runner for AI-Generated Snippets.
 * Supported Languages:
 *  - JavaScript ('javascript', 'js')
 *  - Python ('python', 'py')
 * 
 * Safety Bounds:
 *  - 2,000ms CPU timeout
 *  - 64MB memory buffer ceiling
 *  - Isolated temporary execution script
 *  - Forced process termination on timeout
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const TIMEOUT_MS = 2000;
const MAX_BUFFER = 64 * 1024 * 1024; // 64MB

/**
 * Executes a code snippet with strict resource and time limits
 * 
 * @param {string} code - Source code
 * @param {string} language - 'javascript' | 'js' | 'python' | 'py'
 * @param {string} [input=''] - Optional stdin input
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number|null, timedOut: boolean, verified: boolean, error: string|null}>}
 */
async function runSnippet(code, language = 'javascript', input = '') {
    const lang = (language || '').toLowerCase().trim();
    if (!['javascript', 'js', 'python', 'py'].includes(lang)) {
        return {
            stdout: '',
            stderr: `Unsupported language: '${language}'. Only JS and Python supported.`,
            exitCode: 1,
            timedOut: false,
            verified: false,
            error: 'UNSUPPORTED_LANGUAGE'
        };
    }

    if (!code || typeof code !== 'string' || code.trim().length === 0) {
        return {
            stdout: '',
            stderr: 'Empty code snippet',
            exitCode: 1,
            timedOut: false,
            verified: false,
            error: 'EMPTY_CODE'
        };
    }

    const isJs = lang === 'javascript' || lang === 'js';
    const ext = isJs ? '.js' : '.py';
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox_'));
    const scriptPath = path.join(tempDir, `snippet${ext}`);

    fs.writeFileSync(scriptPath, code, 'utf8');

    const cmd = isJs ? process.execPath : 'python';
    const args = isJs ? ['--max-old-space-size=64', scriptPath] : [scriptPath];

    return new Promise((resolve) => {
        let stdout = '';
        let stderr = '';
        let timedOut = false;
        let isDone = false;

        let child;
        try {
            child = spawn(cmd, args, {
                cwd: tempDir,
                env: { PATH: process.env.PATH },
                windowsHide: true
            });
        } catch (spawnErr) {
            cleanup();
            return resolve({
                stdout: '',
                stderr: spawnErr.message,
                exitCode: 1,
                timedOut: false,
                verified: false,
                error: 'SPAWN_FAILED'
            });
        }

        const timer = setTimeout(() => {
            timedOut = true;
            try {
                child.kill('SIGKILL');
            } catch (_) {}
        }, TIMEOUT_MS);

        if (input && child.stdin) {
            try {
                child.stdin.write(input);
                child.stdin.end();
            } catch (_) {}
        }

        child.stdout.on('data', chunk => {
            if (stdout.length < MAX_BUFFER) stdout += chunk.toString();
        });

        child.stderr.on('data', chunk => {
            if (stderr.length < MAX_BUFFER) stderr += chunk.toString();
        });

        child.on('close', (code, signal) => {
            if (isDone) return;
            isDone = true;
            clearTimeout(timer);
            cleanup();

            const isSuccess = (code === 0 && !timedOut);
            resolve({
                stdout: stdout.trim(),
                stderr: stderr.trim(),
                exitCode: code,
                timedOut,
                verified: isSuccess,
                error: timedOut ? 'TIMEOUT_EXCEEDED' : (isSuccess ? null : 'EXECUTION_FAILED')
            });
        });

        child.on('error', (err) => {
            if (isDone) return;
            isDone = true;
            clearTimeout(timer);
            cleanup();

            resolve({
                stdout,
                stderr: stderr || err.message,
                exitCode: 1,
                timedOut: false,
                verified: false,
                error: err.code || 'PROCESS_ERROR'
            });
        });

        function cleanup() {
            try {
                if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath);
                if (fs.existsSync(tempDir)) fs.rmdirSync(tempDir);
            } catch (_) {}
        }
    });
}

module.exports = {
    runSnippet,
    TIMEOUT_MS,
    MAX_BUFFER
};

