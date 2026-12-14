/**
 * server/middleware/optionalAuth.js
 *
 * Shared optional JWT authentication with signed anonymous guest fallback.
 * Supports cookies (`token`), `x-auth-token`, `Authorization: Bearer`,
 * and falls back to a 90-day signed `guest_token` HTTP-only cookie.
 */

'use strict';

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const GUEST_COOKIE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Resolves `req.user` and `req.userId` from JWT or signed guest cookie.
 */
function optionalAuth(req, res, next) {
    try {
        const token = req.cookies?.token ||
                      req.header('x-auth-token') ||
                      req.header('authorization')?.replace(/^Bearer\s+/i, '');

        if (token && process.env.JWT_SECRET) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.user = decoded.user || decoded;
                req.userId = String(req.user.id || req.user._id || 'guest');
                return next();
            } catch (_) {}
        }
    } catch (_) {}

    let guestId = null;
    const guestSecret = process.env.JWT_SECRET || 'edusync_guest_signature_secret';
    const existingGuestToken = req.cookies?.guest_token;

    if (existingGuestToken) {
        try {
            const decodedGuest = jwt.verify(existingGuestToken, guestSecret);
            if (decodedGuest?.guestId) {
                guestId = decodedGuest.guestId;
            }
        } catch (_) {}
    }

    if (!guestId) {
        guestId = `guest_${crypto.randomUUID()}`;
        try {
            const signedGuest = jwt.sign({ guestId, role: 'guest' }, guestSecret, { expiresIn: '90d' });
            res.cookie('guest_token', signedGuest, {
                httpOnly: true,
                sameSite: 'lax',
                maxAge: GUEST_COOKIE_TTL_MS
            });
        } catch (_) {}
    }

    req.user = {
        id: guestId,
        role: 'guest',
        name: 'Student Learner'
    };
    req.userId = guestId;
    next();
}

module.exports = {
    optionalAuth,
    GUEST_COOKIE_TTL_MS
};
