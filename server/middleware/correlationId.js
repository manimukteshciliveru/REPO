/**
 * server/middleware/correlationId.js
 * 
 * Injects request correlation ID and creates scoped child logger.
 */

'use strict';

const crypto = require('crypto');
const { logger } = require('../utils/logger');

function correlationIdMiddleware(req, res, next) {
    const reqId = req.headers['x-request-id'] || crypto.randomUUID();
    req.id = reqId;
    res.setHeader('X-Request-Id', reqId);

    if (typeof logger.child === 'function') {
        req.log = logger.child({ reqId });
    } else {
        req.log = logger;
    }

    next();
}

module.exports = correlationIdMiddleware;

