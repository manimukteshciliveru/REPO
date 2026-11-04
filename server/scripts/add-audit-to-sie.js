const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '..', 'services', 'studentIntelligenceEngine.js');
let code = fs.readFileSync(file, 'utf8');

const auditMethods = `
    // ─── GDPR & FERPA Data Rights & Audit Logging ─────────────────────────────────

    static recordAccessAudit({ studentId, accessorId, accessorRole, action = 'READ_PROFILE' }) {
        if (!this._accessAuditLog) this._accessAuditLog = [];
        const entry = {
            id: \`audit_\${Date.now()}_\${Math.random().toString(36).substring(2, 7)}\`,
            studentId: String(studentId),
            accessorId: String(accessorId || 'anonymous'),
            accessorRole: String(accessorRole || 'unknown'),
            action,
            timestamp: new Date().toISOString()
        };
        this._accessAuditLog.push(entry);
        return entry;
    }

    static getAccessAuditLog(studentId = null) {
        if (!this._accessAuditLog) this._accessAuditLog = [];
        if (studentId) return this._accessAuditLog.filter(a => a.studentId === String(studentId));
        return this._accessAuditLog;
    }

    static purgeStudentData(studentId) {
        const sid = String(studentId);
        const profiles = readProfiles();
        let removed = false;
        if (profiles[sid]) {
            delete profiles[sid];
            writeProfiles(profiles);
            removed = true;
        }
        return { success: true, removed, studentId: sid };
    }
}

StudentIntelligenceEngine._accessAuditLog = [];`;

code = code.replace(
  /\n\}\s*\nensureDir\(\);/,
  auditMethods + '\n\nensureDir();'
);

fs.writeFileSync(file, code, 'utf8');
console.log('Added audit and purge methods to StudentIntelligenceEngine');
