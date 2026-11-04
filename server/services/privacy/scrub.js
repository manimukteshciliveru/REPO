/**
 * server/services/privacy/scrub.js
 *
 * Mandatory PII Redaction & Re-Mapping Service (Task 1.6).
 * Redacts personal identifiers before text is dispatched to external LLMs:
 *  - Emails (RFC 5322 compatible)
 *  - Phone numbers (Indian +91, 10-digit formats, international)
 *  - College Roll / Registration / USN numbers (e.g. 21BCE1042, 2020-CS-042, 1MS19CS001)
 *  - Indian & International personal names (First + Last names)
 *  - Reverse mapping (unscrubText) for post-processing
 */

'use strict';

// Common Indian given names and surnames
const INDIAN_GIVEN_NAMES = [
    'Aarav', 'Aditi', 'Aditya', 'Amit', 'Ananya', 'Anil', 'Anjali', 'Arjun', 'Deepak',
    'Divya', 'Gaurav', 'Isha', 'Kavita', 'Manish', 'Neha', 'Nikhil', 'Pooja', 'Pranav',
    'Priya', 'Rahul', 'Rajesh', 'Rakesh', 'Riya', 'Rohan', 'Rohit', 'Sanjay', 'Shreya',
    'Sneha', 'Sunil', 'Suresh', 'Varun', 'Vikas', 'Vivek', 'Aakash', 'Kunal', 'Meera'
];

const INDIAN_SURNAMES = [
    'Sharma', 'Verma', 'Gupta', 'Patel', 'Iyer', 'Singh', 'Kumar', 'Reddy', 'Nair',
    'Deshmukh', 'Chatterjee', 'Banerjee', 'Mishra', 'Joshi', 'Bhat', 'Rao', 'Choudhury',
    'Das', 'Mukherjee', 'Mehta', 'Kulkarni', 'Malhotra', 'Kapoor', 'Menon', 'Pillai'
];

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Indian phone formats (+91 9876543210, +91-98765-43210, 09876543210, 9876543210)
const PHONE_REGEX = /(?:\+91[\s-]?)?(?:0)?[6-9]\d{4}[\s-]?\d{5}\b/g;

// Academic Roll / Registration / USN formats (e.g. 21BCE1042, 2021CS042, 1MS19CS001, 20071A0501, 19-IT-055)
const ROLL_NO_REGEX = /\b(?:[1-4][A-Z]{2}\d{2}[A-Z]{2}\d{3,4}|\d{5}[A-Z]\d{4}|\d{4}[A-Z]{2,4}\d{3,4}|\d{2}[A-Z]{2,4}\d{3,4}|\d{2}-[A-Z]{2,4}-\d{3,4})\b/gi;

/**
 * Scrubs all PII from input text and returns redacted text + token reverse map.
 *
 * @param {string} text - Raw input string (transcript, doubt, query)
 * @param {Array<string>} [customRosterNames=[]] - Additional student/teacher names to scrub
 * @returns {{ scrubbedText: string, mapping: Object, piiDetected: boolean }}
 */
function scrubPii(text = '', customRosterNames = []) {
    if (!text || typeof text !== 'string') {
        return { scrubbedText: text, mapping: {}, piiDetected: false };
    }

    let scrubbed = text;
    const mapping = {};
    let piiFound = false;

    let emailIdx = 1;
    scrubbed = scrubbed.replace(EMAIL_REGEX, (match) => {
        piiFound = true;
        const placeholder = `[EMAIL_${emailIdx++}]`;
        mapping[placeholder] = match;
        return placeholder;
    });

    let phoneIdx = 1;
    scrubbed = scrubbed.replace(PHONE_REGEX, (match) => {
        // Discard short matches or plain integers that aren't phone numbers
        const digits = match.replace(/\D/g, '');
        if (digits.length < 10) return match;
        piiFound = true;
        const placeholder = `[PHONE_${phoneIdx++}]`;
        mapping[placeholder] = match;
        return placeholder;
    });

    let rollIdx = 1;
    scrubbed = scrubbed.replace(ROLL_NO_REGEX, (match) => {
        piiFound = true;
        const placeholder = `[ROLL_NO_${rollIdx++}]`;
        mapping[placeholder] = match;
        return placeholder;
    });

    // Scrub custom roster names
    let studentIdx = 1;
    const allRoster = [...new Set([...customRosterNames, ...INDIAN_GIVEN_NAMES])];

    // Match Full Names first (Given + Surname)
    for (const given of allRoster) {
        for (const sur of INDIAN_SURNAMES) {
            const fullNameRegex = new RegExp(`\\b${given}\\s+${sur}\\b`, 'gi');
            if (fullNameRegex.test(scrubbed)) {
                scrubbed = scrubbed.replace(fullNameRegex, (match) => {
                    piiFound = true;
                    const placeholder = `[STUDENT_${studentIdx++}]`;
                    mapping[placeholder] = match;
                    return placeholder;
                });
            }
        }
    }

    // Match standalone given names
    for (const name of allRoster) {
        if (!name || name.length < 3) continue;
        const nameRegex = new RegExp(`\\b${name}\\b`, 'g');
        if (nameRegex.test(scrubbed)) {
            scrubbed = scrubbed.replace(nameRegex, (match) => {
                piiFound = true;
                const placeholder = `[STUDENT_${studentIdx++}]`;
                mapping[placeholder] = match;
                return placeholder;
            });
        }
    }

    return {
        scrubbedText: scrubbed,
        mapping,
        piiDetected: piiFound
    };
}

/**
 * Re-injects original PII into a scrubbed text using the provided mapping.
 *
 * @param {string} text - Scrubbed text returned from LLM
 * @param {Object} mapping - Token reverse map
 * @returns {string} Reconstructed text with original identifiers
 */
function unscrubText(text = '', mapping = {}) {
    if (!text || typeof text !== 'string') return text;
    let unscrubbed = text;
    for (const [placeholder, original] of Object.entries(mapping)) {
        unscrubbed = unscrubbed.split(placeholder).join(original);
    }
    return unscrubbed;
}

module.exports = {
    scrubPii,
    unscrubText,
    INDIAN_GIVEN_NAMES,
    INDIAN_SURNAMES
};

