const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '..', 'middleware', 'authMiddleware.js');
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
  '// SECURITY: Strict tokenVersion check — default null/undefined versions to 0',
  `if (!user) {
            return res.status(401).json({ msg: 'Session expired or user not found. Please login again.', code: 'USER_NOT_FOUND' });
        }

        // SECURITY: Strict tokenVersion check — default null/undefined versions to 0`
);

code = code.replace(
  'module.exports.clearUserCache = clearUserCache;',
  'module.exports.clearUserCache = clearUserCache;\nmodule.exports.setCachedUser = setCachedUser;'
);

fs.writeFileSync(file, code, 'utf8');
console.log('Successfully updated authMiddleware.js');

