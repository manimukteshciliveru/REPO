const prisma = require('../lib/prisma');

let isConnected = null;
let lastCheck = 0;
let checkPromise = null;
const CHECK_INTERVAL = 30000; // 30s

async function isDatabaseAvailable() {
    const now = Date.now();
    if (isConnected !== null && (now - lastCheck) < CHECK_INTERVAL) {
        return isConnected;
    }

    if (!process.env.DATABASE_URL) {
        isConnected = false;
        lastCheck = now;
        return false;
    }

    if (checkPromise) {
        return checkPromise;
    }

    checkPromise = (async () => {
        try {
            // Short 1-second timeout probe
            await Promise.race([
                prisma.$queryRaw`SELECT 1`,
                new Promise((_, reject) => setTimeout(() => reject(new Error('DB_TIMEOUT')), 1000))
            ]);
            isConnected = true;
        } catch (err) {
            isConnected = false;
        } finally {
            lastCheck = Date.now();
            checkPromise = null;
        }
        return isConnected;
    })();

    return checkPromise;
}

function forceDbStatus(status) {
    isConnected = status;
    lastCheck = Date.now();
    checkPromise = null;
}

module.exports = {
    isDatabaseAvailable,
    forceDbStatus
};
