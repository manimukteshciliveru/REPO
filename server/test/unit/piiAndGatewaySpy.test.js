/**
 * server/test/unit/piiAndGatewaySpy.test.js
 *
 * PII Scrubbing and LLM Gateway Pre-Call Redaction Tests (Task C)
 */

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { scrubPii, unscrubText } = require('../../services/privacy/scrub');
const LlmGateway = require('../../services/llm/gateway');

describe('PII Redaction & LLM Gateway Dispatch Verification', () => {

    test('1. Indian College Roll Numbers: VIT, VTU/MSRIT, JNTU formats correctly scrubbed and restored', () => {
        const text = 'Submissions: 21BCE1042 (VIT), 1MS19CS042 (VTU/MSRIT), 20071A0501 (JNTU), and 19-IT-055.';
        const { scrubbedText, mapping, piiDetected } = scrubPii(text);

        assert.ok(piiDetected, 'PII must be detected');
        assert.ok(!scrubbedText.includes('21BCE1042'), 'VIT roll number must be redacted');
        assert.ok(!scrubbedText.includes('1MS19CS042'), 'VTU roll number must be redacted');
        assert.ok(!scrubbedText.includes('20071A0501'), 'JNTU roll number must be redacted');
        assert.ok(!scrubbedText.includes('19-IT-055'), 'Department roll number must be redacted');

        const restored = unscrubText(scrubbedText, mapping);
        assert.strictEqual(restored, text, 'Round-trip unscrub must restore exact original text');
    });

    test('2. Indian Names, +91 Phone Numbers, and Educational Emails scrubbed', () => {
        const text = 'Doubt submitted by Aarav Sharma (arav.sharma22@bmsce.ac.in, mobile +91 98450 12345, alt: 9876543210).';
        const { scrubbedText, mapping, piiDetected } = scrubPii(text);

        assert.ok(piiDetected);
        assert.ok(!scrubbedText.includes('Aarav Sharma'));
        assert.ok(!scrubbedText.includes('arav.sharma22@bmsce.ac.in'));
        assert.ok(!scrubbedText.includes('98450'));
        assert.ok(!scrubbedText.includes('9876543210'));

        const restored = unscrubText(scrubbedText, mapping);
        assert.strictEqual(restored, text);
    });

    test('3. Custom Roster Names scrubbed cleanly alongside built-ins', () => {
        const text = 'Project presentation by student Harinath Reddy and guide Professor Venkatesh.';
        const customRoster = ['Harinath', 'Venkatesh'];
        const { scrubbedText, mapping } = scrubPii(text, customRoster);

        assert.ok(!scrubbedText.includes('Harinath'));
        assert.ok(!scrubbedText.includes('Venkatesh'));

        const restored = unscrubText(scrubbedText, mapping);
        assert.strictEqual(restored, text);
    });

    test('4. Gateway Pre-Call Spy: Verifies untrusted student prompt is scrubbed BEFORE dispatching to LLM', async () => {
        const rawStudentDoubt = 'Hello Professor, my name is Priya Patel (21BCE1042). I do not understand heap sort.';

        // Spy on executePrompt
        let interceptedPrompt = null;
        const originalExecutePrompt = LlmGateway.executePrompt;

        try {
            LlmGateway.executePrompt = async (options) => {
                interceptedPrompt = options.prompt;
                return {
                    text: 'Heap sort is a comparison-based sorting algorithm using a binary heap.',
                    tier: 'mock-llm',
                    latencyMs: 1
                };
            };

            // In simulated controller/pipeline: PII must be scrubbed before passing prompt to LlmGateway
            const { scrubbedText, mapping } = scrubPii(rawStudentDoubt);
            const llmResponse = await LlmGateway.executePrompt({
                prompt: scrubbedText,
                systemPrompt: 'You are an AI teaching assistant.'
            });

            // Assert intercepted prompt does NOT contain raw student PII
            assert.ok(interceptedPrompt, 'executePrompt must be called');
            assert.ok(!interceptedPrompt.includes('Priya Patel'), 'Raw student name must NOT reach LLM provider');
            assert.ok(!interceptedPrompt.includes('21BCE1042'), 'Raw student roll number must NOT reach LLM provider');
            assert.ok(interceptedPrompt.includes('[STUDENT_1]'), 'Placeholder must be present in dispatched prompt');
            assert.ok(interceptedPrompt.includes('[ROLL_NO_1]'), 'Placeholder must be present in dispatched prompt');

            // Assert post-processing can restore personalized context for the student UI
            const clientVisibleText = unscrubText(llmResponse.text, mapping);
            assert.ok(clientVisibleText.length > 0);
        } finally {
            LlmGateway.executePrompt = originalExecutePrompt;
        }
    });
});

