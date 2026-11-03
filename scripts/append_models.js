const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '..', 'server', 'prisma', 'schema.prisma');
let content = fs.readFileSync(schemaPath, 'utf8');

const modelsToAdd = `

// ==========================================
// EduSync & Student/Teacher Intelligence Models (Phase 2.1)
// ==========================================

model LearningEvent {
  id         String   @id @default(uuid())
  studentId  String   @map("student_id")
  conceptId  String   @map("concept_id")
  eventType  String   @map("event_type") // ATTEMPT, LESSON_VIEW, REMEDIATION, GAME_ROUND, ASSIGNMENT
  score      Float
  maxScore   Float    @default(100.0) @map("max_score")
  difficulty String?
  source     String?
  timestamp  DateTime @default(now())
  metadata   Json?

  @@index([studentId])
  @@index([conceptId])
  @@index([studentId, conceptId])
  @@index([timestamp])
  @@map("learning_events")
}

model ConceptMastery {
  id          String   @id @default(uuid())
  studentId   String   @map("student_id")
  conceptId   String   @map("concept_id")
  score       Float
  status      String
  factors     Json
  lastUpdated DateTime @default(now()) @updatedAt @map("last_updated")
  version     Int      @default(1)

  @@unique([studentId, conceptId])
  @@index([studentId])
  @@index([conceptId])
  @@index([status])
  @@map("concept_masteries")
}

model StudentProfile {
  id            String   @id @default(uuid())
  userId        String   @unique @map("user_id")
  targetGrade   String?  @map("target_grade")
  learningStyle String?  @map("learning_style")
  weakConcepts  Json?    @map("weak_concepts")
  streakDays    Int      @default(0) @map("streak_days")
  updatedAt     DateTime @default(now()) @updatedAt @map("updated_at")

  @@map("student_profiles")
}

model ClassroomSession {
  id          String    @id @default(uuid())
  teacherId   String    @map("teacher_id")
  classId     String    @map("class_id")
  subject     String
  unit        String
  status      String    @default("ACTIVE")
  startedAt   DateTime  @default(now()) @map("started_at")
  endedAt     DateTime? @map("ended_at")
  transcript  String?   @db.Text
  metadata    Json?

  @@index([teacherId])
  @@index([classId])
  @@index([startedAt])
  @@map("classroom_sessions")
}

model Doubt {
  id         String    @id @default(uuid())
  sessionId  String    @map("session_id")
  studentId  String    @map("student_id")
  question   String    @db.Text
  response   String?   @db.Text
  upvotes    Int       @default(0)
  status     String    @default("PENDING")
  resolvedAt DateTime? @map("resolved_at")
  createdAt  DateTime  @default(now()) @map("created_at")

  @@index([sessionId])
  @@index([studentId])
  @@index([status])
  @@map("doubts")
}

model ReExplanation {
  id            String   @id @default(uuid())
  doubtId       String?  @map("doubt_id")
  conceptId     String   @map("concept_id")
  promptUsed    String?  @map("prompt_used") @db.Text
  response      String   @db.Text
  variant       String
  feedbackScore Float?   @map("feedback_score")
  createdAt     DateTime @default(now()) @map("created_at")

  @@index([doubtId])
  @@index([conceptId])
  @@map("re_explanations")
}

model CurriculumCache {
  id             String    @id @default(uuid())
  subject        String
  grade          String
  curriculumJson Json      @map("curriculum_json")
  version        String    @default("1.0")
  hash           String    @unique
  expiresAt      DateTime? @map("expires_at")

  @@index([subject, grade])
  @@map("curriculum_caches")
}

model TeacherDepthSession {
  id             String   @id @default(uuid())
  teacherId      String   @map("teacher_id")
  unit           String
  subject        String
  transcriptHash String?  @map("transcript_hash")
  durationSec    Int?     @map("duration_sec")
  overallScore   Float    @map("overall_score")
  scores         Json
  strengths      Json
  weaknesses     Json
  improvements   Json
  status         String   @default("COMPLETED")
  createdAt      DateTime @default(now()) @map("created_at")

  @@index([teacherId])
  @@index([createdAt])
  @@map("teacher_depth_sessions")
}

model TeacherProfile {
  id                String   @id @default(uuid())
  teacherId         String   @unique @map("teacher_id")
  historicalLedger  Json?    @map("historical_ledger")
  aggregatedScores  Json?    @map("aggregated_scores")
  updatedAt         DateTime @default(now()) @updatedAt @map("updated_at")

  @@map("teacher_profiles")
}

model ClassLedgerEntry {
  id                    String   @id @default(uuid())
  classId               String   @map("class_id")
  unit                  String
  topic                 String
  concepts              Json
  verifiedPrerequisites Json?    @map("verified_prerequisites")
  createdAt             DateTime @default(now()) @map("created_at")

  @@index([classId])
  @@index([unit])
  @@map("class_ledger_entries")
}

model DisputeTicket {
  id              String    @id @default(uuid())
  sessionId       String    @map("session_id")
  teacherId       String    @map("teacher_id")
  dimension       String
  reason          String    @db.Text
  status          String    @default("OPEN")
  resolutionNotes String?   @map("resolution_notes") @db.Text
  createdAt       DateTime  @default(now()) @map("created_at")
  resolvedAt      DateTime? @map("resolved_at")

  @@index([sessionId])
  @@index([teacherId])
  @@index([status])
  @@map("dispute_tickets")
}

model EduSyncAuditLog {
  id         String   @id @default(uuid())
  actorId    String?  @map("actor_id")
  action     String
  entityType String   @map("entity_type")
  entityId   String?  @map("entity_id")
  payload    Json?
  ipAddress  String?  @map("ip_address")
  timestamp  DateTime @default(now())

  @@index([actorId])
  @@index([action])
  @@index([timestamp])
  @@map("edusync_audit_logs")
}

model ConsentRecord {
  id          String    @id @default(uuid())
  userId      String    @map("user_id")
  purpose     String
  consented   Boolean   @default(true)
  ipAddress   String?   @map("ip_address")
  consentedAt DateTime  @default(now()) @map("consented_at")
  revokedAt   DateTime? @map("revoked_at")

  @@index([userId])
  @@index([purpose])
  @@map("consent_records")
}

model LlmUsage {
  id               String   @id @default(uuid())
  requestId        String?  @map("request_id")
  provider         String
  model            String
  promptTokens     Int      @default(0) @map("prompt_tokens")
  completionTokens Int      @default(0) @map("completion_tokens")
  costUsd          Float    @default(0.0) @map("cost_usd")
  latencyMs        Int      @default(0) @map("latency_ms")
  success          Boolean  @default(true)
  timestamp        DateTime @default(now())

  @@index([provider])
  @@index([model])
  @@index([timestamp])
  @@map("llm_usages")
}
`;

if (!content.includes('model LearningEvent')) {
  fs.writeFileSync(schemaPath, content.trimEnd() + modelsToAdd + '\n', 'utf8');
  console.log('Appended 14 models to schema.prisma successfully');
} else {
  console.log('Models already present in schema.prisma');
}

