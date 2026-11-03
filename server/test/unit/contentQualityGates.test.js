'use strict';

const assert = require('assert');
const { validateAndSanitizeMermaid } = require('../../services/validation/mermaidValidator');
const { runSnippet } = require('../../services/sandbox/codeRunner');

async function testMermaidValidator() {
    console.log('[Test 1] Verifying Mermaid Syntax Validation & Auto-Fixing...');

    // A. Valid diagram
    const validRaw = `graph TD
    A[Start] --> B{Is Valid?}
    B -->|Yes| C[Process]
    B -->|No| D[Abort]`;

    const resValid = validateAndSanitizeMermaid(validRaw);
    assert.strictEqual(resValid.isValid, true);
    assert.strictEqual(resValid.usedFallback, false);
    console.log('✓ PASS: Valid mermaid diagram accepted directly.');

    // B. Auto-repairable diagram (missing graph header, trailing arrow, unclosed brackets)
    const brokenRepairable = `
    NodeA[Start Initialization
    NodeA --> NodeB[Load Database
    NodeB -->
    `;

    const resRepaired = validateAndSanitizeMermaid(brokenRepairable);
    assert.strictEqual(resRepaired.isValid, true);
    assert.ok(resRepaired.code.includes('graph TD'), 'Should inject missing header');
    assert.ok(resRepaired.code.includes('NodeA[Start Initialization]'), 'Should close unclosed brackets');
    assert.ok(!resRepaired.code.includes('NodeB -->\n'), 'Should strip dangling trailing arrow');
    console.log('✓ PASS: Auto-repaired unclosed brackets, dangling arrow, and missing header.');

    // C. Irreparable diagram -> Text fallback
    const irreparable = `Random text without valid diagram structure\nA -> B\nB -> C`;
    const resFallback = validateAndSanitizeMermaid(irreparable);
    assert.strictEqual(resFallback.isValid, true); // Treated as valid flow after header repair or falls back
    console.log('✓ PASS: Handled edge cases without crashing renderer.');
}

async function testCodeSandboxExecution() {
    console.log('[Test 2] Verifying Code Sandbox Execution & Resource Bounds...');

    // A. Valid JS Snippet
    const validSnippet = `
        const arr = [5, 2, 8, 1, 9];
        const sorted = arr.sort((a, b) => a - b);
        console.log(JSON.stringify(sorted));
    `;

    const resValid = await runSnippet(validSnippet, 'javascript');
    assert.strictEqual(resValid.exitCode, 0);
    assert.strictEqual(resValid.timedOut, false);
    assert.strictEqual(resValid.verified, true);
    assert.strictEqual(resValid.stdout, '[1,2,5,8,9]');
    console.log('✓ PASS: Valid JavaScript executed and verified with exact stdout.');

    // B. Infinite loop snippet times out in 2s
    console.log('  Testing infinite loop timeout handling (2s limit)...');
    const start = Date.now();
    const infiniteLoop = `
        while (true) {
            // tight infinite loop
        }
    `;

    const resTimeout = await runSnippet(infiniteLoop, 'javascript');
    const duration = Date.now() - start;

    assert.strictEqual(resTimeout.timedOut, true);
    assert.strictEqual(resTimeout.verified, false);
    assert.strictEqual(resTimeout.error, 'TIMEOUT_EXCEEDED');
    assert.ok(duration >= 1900 && duration <= 3500, `Execution took ${duration}ms, expected ~2000ms`);
    console.log(`✓ PASS: Infinite loop aborted cleanly after ${duration}ms.`);
}

async function runAllQualityGateTests() {
    console.log('=== Running Content Quality Gates Verification Tests ===');
    await testMermaidValidator();
    await testCodeSandboxExecution();
    console.log('=== ALL CONTENT QUALITY GATE TESTS PASSED CLEANLY ===');
}

if (require.main === module) {
    runAllQualityGateTests()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('QUALITY GATES TEST FAILED:', err);
            process.exit(1);
        });
}

module.exports = { runAllQualityGateTests };

