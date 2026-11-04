const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '..', 'routes', 'teacherDepth.js');
let code = fs.readFileSync(file, 'utf8');

// /profile
code = code.replace(
  /router\.get\('\/profile', \(req, res\) => \{[\s\S]*?const profile\s*=\s*TeacherDepthEngine\.getTeacherProfile\(teacherId\);/,
  `router.get('/profile', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const profile   = await TeacherDepthEngine.getTeacherProfile(teacherId);`
);

// /session/:id
code = code.replace(
  /router\.get\('\/session\/:id', \(req, res\) => \{[\s\S]*?const session = TeacherDepthEngine\.getSession\(req\.params\.id\);/,
  `router.get('/session/:id', async (req, res) => {
    try {
        const session = await TeacherDepthEngine.getSession(req.params.id);`
);

// /sessions/:id/dispute
code = code.replace(
  /router\.post\('\/sessions\/:id\/dispute', \(req, res\) => \{[\s\S]*?const session = TeacherDepthEngine\.getSession\(req\.params\.id\);/,
  `router.post('/sessions/:id/dispute', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const session = await TeacherDepthEngine.getSession(req.params.id);`
);

code = code.replace(
  /const dispute = TeacherDepthEngine\.submitDispute\(req\.params\.id, teacherId, \{/,
  'const dispute = await TeacherDepthEngine.submitDispute(req.params.id, teacherId, {'
);

// /sessions
code = code.replace(
  /router\.get\('\/sessions', \(req, res\) => \{[\s\S]*?const sessions\s*=\s*TeacherDepthEngine\.getTeacherSessions\(teacherId, limit\);/,
  `router.get('/sessions', async (req, res) => {
    try {
        const teacherId = String(req.user.id || req.user._id);
        const limit     = Math.min(50, parseInt(req.query.limit, 10) || 10);
        const sessions  = await TeacherDepthEngine.getTeacherSessions(teacherId, limit);`
);

// /ledger
code = code.replace(
  /router\.get\('\/ledger', \(req, res\) => \{[\s\S]*?const ledger\s*=\s*TeacherDepthEngine\.getClassLedger\(teacherId, className\);/,
  `router.get('/ledger', async (req, res) => {
    try {
        const teacherId  = String(req.user.id || req.user._id);
        const className  = req.query.class || null;
        const ledger     = await TeacherDepthEngine.getClassLedger(teacherId, className);`
);

fs.writeFileSync(file, code, 'utf8');
console.log('Fixed async/await in teacherDepth.js routes');

