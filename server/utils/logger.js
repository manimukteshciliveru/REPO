/**
 * server/utils/logger.js
 * 
 * Production Structured JSON Logger powered by Pino.
 * Fields on every log: reqId, timestamp, level, module, message, error stack.
 */

'use strict';

let pino;
try {
    pino = require('pino');
} catch (_) {}

const baseLogger = pino ? pino({
    level: process.env.LOG_LEVEL || 'info',
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
        level(label) {
            return { level: label };
        }
    }
}) : {
    info: (obj, msg) => console.log(JSON.stringify({ level: 'info', timestamp: new Date().toISOString(), ...obj, message: msg || obj.message })),
    warn: (obj, msg) => console.warn(JSON.stringify({ level: 'warn', timestamp: new Date().toISOString(), ...obj, message: msg || obj.message })),
    error: (obj, msg) => console.error(JSON.stringify({ level: 'error', timestamp: new Date().toISOString(), ...obj, message: msg || obj.message })),
    debug: (obj, msg) => console.debug(JSON.stringify({ level: 'debug', timestamp: new Date().toISOString(), ...obj, message: msg || obj.message })),
    child: (bindings) => ({
        info: (obj, msg) => console.log(JSON.stringify({ level: 'info', timestamp: new Date().toISOString(), ...bindings, ...obj, message: msg || obj?.message })),
        warn: (obj, msg) => console.warn(JSON.stringify({ level: 'warn', timestamp: new Date().toISOString(), ...bindings, ...obj, message: msg || obj?.message })),
        error: (obj, msg) => console.error(JSON.stringify({ level: 'error', timestamp: new Date().toISOString(), ...bindings, ...obj, message: msg || obj?.message })),
        debug: (obj, msg) => console.debug(JSON.stringify({ level: 'debug', timestamp: new Date().toISOString(), ...bindings, ...obj, message: msg || obj?.message }))
    })
};

function getModuleLogger(moduleName) {
    if (typeof baseLogger.child === 'function') {
        return baseLogger.child({ module: moduleName });
    }
    return baseLogger;
}

module.exports = {
    logger: baseLogger,
    getModuleLogger
};
