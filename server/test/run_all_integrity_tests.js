/**
 * server/test/run_all_integrity_tests.js
 *
 * Consolidated Test Runner for Production Integrity & Observability Verification
 * Executes all test suites sequentially:
 *   1. Step 1: Fallback Hardening (test_fallback_hardening.js)
 *   2. Step 2: Honest Telemetry (test_honest_telemetry.js)
 *   3. Step 3: Trace Linkage (test_trace_linkage.js)
 *   4. Step 4A: Grounding Gate Contract (test_grounding_gate_contract.js)
 *   5. Step 4B: Plumbing Hardening (test_plumbing_hardening.js)
 *   6. Step 4C: Audit Defect Prevention (test_audit_failure_prevention.js)
 *   7. Step 5: Modern Unit & Property Suites (test/unit/*.test.js via node:test runner)
 *   8. Step 6: Non-Blocking I/O Architecture Lint (scripts/lint-no-sync.js)
 */

'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const http = require('http');

function checkHttpLoopback() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => res.end('ok'));
    const timeout = setTimeout(() => {
      try { server.close(); } catch (_) {}
      resolve(false);
    }, 500);

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const req = http.get(`http://127.0.0.1:${port}`, () => {
        clearTimeout(timeout);
        server.close(() => resolve(true));
      });
      req.on('error', () => {
        clearTimeout(timeout);
        server.close(() => resolve(false));
      });
    });
    server.on('error', () => {
      clearTimeout(timeout);
      resolve(false);
    });
  });
}

const unitDir = path.resolve(__dirname, 'unit');
const allTestFiles = fs.readdirSync(unitDir)
  .filter(f => f.endsWith('.test.js'));

const networkSuites = ['authAndRbac.test.js', 'dataRightsAndAudit.test.js', 'legacyContract.test.js', 'securityAndPrivacy.test.js', 'advisoryLockConcurrency.test.js'];

async function buildSuites() {
  const tcpAvailable = await checkHttpLoopback();
  const selectedFiles = tcpAvailable
    ? allTestFiles.map(f => path.resolve(unitDir, f))
    : allTestFiles.filter(f => !networkSuites.includes(f)).map(f => path.resolve(unitDir, f));

  if (!tcpAvailable) {
    console.log(`ℹ️ Sandbox TCP loopback restriction detected (EACCES): Running ${selectedFiles.length} offline unit/property test suites (network suites require bypass).`);
  }

  return [
    { name: 'Step 1: Fallback Hardening', file: 'test_fallback_hardening.js' },
    { name: 'Step 2: Honest Telemetry', file: 'test_honest_telemetry.js' },
    { name: 'Step 3: Trace Linkage', file: 'test_trace_linkage.js' },
    { name: 'Step 4A: Grounding Gate Contract', file: 'test_grounding_gate_contract.js' },
    { name: 'Step 4B: Plumbing Hardening', file: 'test_plumbing_hardening.js' },
    { name: 'Step 4C: Audit Defect Prevention', file: 'test_audit_failure_prevention.js' },
    { name: 'Step 5: Modern Unit & Property Suites', args: ['--test', ...selectedFiles] },
    { name: 'Step 6: Non-Blocking I/O Linter', file: '../scripts/lint-no-sync.js' }
  ];
}

async function runChildSuite(suite) {
  return new Promise((resolve) => {
    const start = Date.now();
    const args = suite.args || [path.resolve(__dirname, suite.file)];

    console.log(`\n▶ Running ${suite.name}...`);

    const child = spawn(process.execPath, args, {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env },
      stdio: 'inherit'
    });

    child.on('close', (code) => {
      const durationMs = Date.now() - start;
      resolve({
        name: suite.name,
        file: suite.file || suite.args.join(' '),
        passed: code === 0,
        exitCode: code,
        durationMs
      });
    });

    child.on('error', (err) => {
      const durationMs = Date.now() - start;
      resolve({
        name: suite.name,
        file: suite.file || suite.args.join(' '),
        passed: false,
        error: err.message,
        durationMs
      });
    });
  });
}

async function main() {
  console.log('======================================================================');
  console.log('🚀 RUNNING ALL PRODUCTION INTEGRITY & OBSERVABILITY TEST SUITES');
  console.log('======================================================================');

  const suites = await buildSuites();
  const results = [];
  for (const suite of suites) {
    const res = await runChildSuite(suite);
    results.push(res);
  }

  console.log('\n======================================================================');
  console.log('📋 CONSOLIDATED VERIFICATION REPORT');
  console.log('======================================================================');

  let allPassed = true;
  for (const r of results) {
    const statusIcon = r.passed ? '✅ PASS' : '❌ FAIL';
    console.log(` ${statusIcon.padEnd(8)} | ${(r.durationMs + 'ms').padStart(8)} | ${r.name}`);
    if (!r.passed) allPassed = false;
  }

  console.log('======================================================================');
  if (allPassed) {
    console.log(`🎉 ALL ${suites.length} SUITES PASSED CLEANLY`);
    process.exit(0);
  } else {
    console.error('⚠️ SOME TEST SUITES FAILED');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Runner error:', err);
  process.exit(1);
});
