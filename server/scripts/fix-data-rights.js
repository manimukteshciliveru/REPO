const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '..', 'routes', 'userDataRights.js');
let code = fs.readFileSync(file, 'utf8');

code = code.replace(
  '// Anonymize/Clear student intelligence profile',
  'StudentIntelligenceEngine.purgeStudentData(userId);\n        // Anonymize/Clear student intelligence profile'
);

fs.writeFileSync(file, code, 'utf8');
console.log('Updated userDataRights.js with purgeStudentData');
