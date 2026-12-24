import { relations, sql } from "drizzle-orm";
import type { InvoiceContent } from "@/lib/reps/invoice";
import {
  AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  JudgeInfo,
  ProblemExample,
  ProblemSubtask,
  SubtaskResult,
  TimeMultipliers,
} from "../judge/types";

// ────────────────────────────────────────────────────────────────────────────
// Enums
// ────────────────────────────────────────────────────────────────────────────

export const roleEnum = pgEnum("role", [
  "super_admin",
  "admin",
  "coordinator",
  "participant",
  "partner_contact",
  "career_applicant",
  "question_provider",
  "exam_partner",
]);

export const cycleStatusEnum = pgEnum("cycle_status", [
  "planning",
  "registration_open",
  "active",
  "completed",
  "archived",
]);

export const roundFormatEnum = pgEnum("round_format", [
  "online",
  "onsite",
  "hybrid",
]);

export const roundRegistrationStatusEnum = pgEnum("round_registration_status", [
  "closed",
  "soon",
  "open",
]);

export const registrationStatusEnum = pgEnum("registration_status", [
  "draft",
  "submitted",
  "verified",
  "rejected",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "unpaid",
  "paid",
  "waived",
]);

export const awardEnum = pgEnum("award", [
  "gold",
  "silver",
  "bronze",
  "honorable_mention",
  "participation",
]);

export const partnerTypeEnum = pgEnum("partner_type", [
  "university",
  "school",
  "academic_institution",
  "organization",
]);

export const partnerStatusEnum = pgEnum("partner_status", [
  "pending",
  "approved",
  "rejected",
]);

export const positionTypeEnum = pgEnum("position_type", [
  "full_time",
  "part_time",
  "contract",
  "volunteer",
]);

export const careerStatusEnum = pgEnum("career_status", [
  "submitted",
  "reviewing",
  "shortlisted",
  "rejected",
  "hired",
]);

export const waitlistStatusEnum = pgEnum("waitlist_status", [
  "new",
  "contacted",
  "converted",
  "archived",
]);

export const stripePaymentStatusEnum = pgEnum("stripe_payment_status", [
  "pending",
  "paid",
  "failed",
  "refunded",
]);

export const documentTypeEnum = pgEnum("document_type", [
  "identity",
  "photo",
  "certificate",
  "invoice",
  "cv",
  "other",
]);

export const genderEnum = pgEnum("gender", [
  "male",
  "female",
  "prefer_not_to_say",
]);

export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "draft",
  "pending_payment",
  "confirmed",
  "cancelled",
]);

export const enrollmentPaymentStatusEnum = pgEnum("enrollment_payment_status", [
  "unpaid",
  "paid",
  "refunded",
]);

// ────────────────────────────────────────────────────────────────────────────
// Better Auth core tables
// ────────────────────────────────────────────────────────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),

  role: roleEnum("role").notNull().default("participant"),
  firstName: text("firstName"),
  lastName: text("lastName"),
  country: text("country"),
  phone: text("phone"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
}, (t) => ({
  userIdIdx: index("session_user_id_idx").on(t.userId),
}));

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  idToken: text("idToken"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

// ────────────────────────────────────────────────────────────────────────────
// Domain tables
// ────────────────────────────────────────────────────────────────────────────

export const cycles = pgTable("cycles", {
  id: serial("id").primaryKey(),
  year: integer("year").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: cycleStatusEnum("status").notNull().default("planning"),
  stripeFeePercent: integer("stripe_fee_percent").notNull().default(290),
  stripeFeeFixedCents: integer("stripe_fee_fixed_cents").notNull().default(30),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const rounds = pgTable("rounds", {
  id: serial("id").primaryKey(),
  cycleId: integer("cycle_id")
    .notNull()
    .references(() => cycles.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  order: integer("order").notNull().default(1),
  format: roundFormatEnum("format").notNull().default("online"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  venue: text("venue"),
  feeUsd: integer("fee_usd").notNull().default(0),
  registrationStatus: roundRegistrationStatusEnum("registration_status").notNull().default("closed"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  cycleIdIdx: index("rounds_cycle_id_idx").on(t.cycleId),
}));

export const cycleSubjects = pgTable(
  "cycle_subjects",
  {
    cycleId: integer("cycle_id")
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.cycleId, t.subjectId] }),
  }),
);

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  order: integer("order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const participants = pgTable("participants", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" })
    .unique(),
  cycleId: integer("cycle_id").references(() => cycles.id),
  roundId: integer("round_id").references(() => rounds.id),
  fullName: text("full_name").notNull(),
  dateOfBirth: date("date_of_birth"),
  country: text("country").notNull(),
  city: text("city"),
  school: text("school"),
  grade: text("grade"),
  phone: text("phone"),
  gender: genderEnum("gender"),
  registrationStatus: registrationStatusEnum("registration_status")
    .notNull()
    .default("draft"),
  paymentStatus: paymentStatusEnum("payment_status")
    .notNull()
    .default("unpaid"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  cycleIdIdx: index("participants_cycle_id_idx").on(t.cycleId),
  roundIdIdx: index("participants_round_id_idx").on(t.roundId),
  registrationStatusIdx: index("participants_registration_status_idx").on(t.registrationStatus),
  paymentStatusIdx: index("participants_payment_status_idx").on(t.paymentStatus),
}));

export const participantSubjects = pgTable(
  "participant_subjects",
  {
    participantId: integer("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    enrollmentId: integer("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.participantId, t.subjectId] }),
  }),
);

export const enrollments = pgTable("enrollments", {
  id: serial("id").primaryKey(),
  participantId: integer("participant_id")
    .notNull()
    .references(() => participants.id, { onDelete: "cascade" }),
  roundId: integer("round_id")
    .notNull()
    .references(() => rounds.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  enrollmentStatus: enrollmentStatusEnum("enrollment_status")
    .notNull()
    .default("draft"),
  paymentStatus: enrollmentPaymentStatusEnum("payment_status")
    .notNull()
    .default("unpaid"),
  paymentId: integer("payment_id").references(() => payments.id, { onDelete: "set null" }),
  enrolledAt: timestamp("enrolled_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  uniqueEnrollment: unique().on(t.participantId, t.roundId, t.subjectId),
  participantIdIdx: index("enrollments_participant_id_idx").on(t.participantId),
  roundIdIdx: index("enrollments_round_id_idx").on(t.roundId),
  participantStatusIdx: index("enrollments_participant_status_idx").on(t.participantId, t.enrollmentStatus),
  roundStatusIdx: index("enrollments_round_status_idx").on(t.roundId, t.enrollmentStatus),
}));

export const results = pgTable("results", {
  id: serial("id").primaryKey(),
  participantId: integer("participant_id")
    .notNull()
    .references(() => participants.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id")
    .notNull()
    .references(() => subjects.id),
  cycleId: integer("cycle_id")
    .notNull()
    .references(() => cycles.id),
  roundId: integer("round_id").references(() => rounds.id, { onDelete: "set null" }),
  score: numeric("score"),
  maxScore: numeric("max_score"),
  rank: integer("rank"),
  award: awardEnum("award"),
  certificateUrl: text("certificate_url"),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  participantIdIdx: index("results_participant_id_idx").on(t.participantId),
  cycleIdIdx: index("results_cycle_id_idx").on(t.cycleId),
  subjectIdIdx: index("results_subject_id_idx").on(t.subjectId),
}));

export const partners = pgTable("partners", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  organizationName: text("organization_name").notNull(),
  type: partnerTypeEnum("type").notNull(),
  country: text("country").notNull(),
  city: text("city"),
  website: text("website"),
  contactName: text("contact_name").notNull(),
  contactEmail: text("contact_email").notNull(),
  contactPhone: text("contact_phone"),
  cooperationType: text("cooperation_type"),
  message: text("message"),
  status: partnerStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const positions = pgTable("positions", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  location: text("location"),
  type: positionTypeEnum("type").notNull(),
  description: text("description"),
  requirements: text("requirements"),
  active: boolean("active").notNull().default(true),
  postedAt: timestamp("posted_at").notNull().defaultNow(),
});

export const careerApplications = pgTable("career_applications", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  positionId: integer("position_id").references(() => positions.id, {
    onDelete: "set null",
  }),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  country: text("country"),
  cvUrl: text("cv_url"),
  motivationText: text("motivation_text"),
  status: careerStatusEnum("status").notNull().default("submitted"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const waitlistSignups = pgTable(
  "waitlist_signups",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    // Stored lowercased/trimmed so the unique index actually de-duplicates.
    email: text("email").notNull().unique(),
    phone: text("phone").notNull(),
    phoneCountryIso: text("phone_country_iso").notNull(),
    countryName: text("country_name").notNull(),
    countryIso: text("country_iso").notNull(),
    detectedCountryIso: text("detected_country_iso"),
    source: text("source").notNull().default("homepage_hero"),
    status: waitlistStatusEnum("status").notNull().default("new"),
    ipHash: text("ip_hash"),
    userAgentClass: text("user_agent_class"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    createdAtIdx: index("waitlist_signups_created_at_idx").on(t.createdAt),
    statusIdx: index("waitlist_signups_status_idx").on(t.status),
  }),
);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  participantId: integer("participant_id").references(() => participants.id, {
    onDelete: "set null",
  }),
  cycleId: integer("cycle_id").references(() => cycles.id),
  roundId: integer("round_id").references(() => rounds.id, { onDelete: "set null" }),
  enrollmentId: integer("enrollment_id").references((): AnyPgColumn => enrollments.id, { onDelete: "set null" }),
  stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripeChargeId: text("stripe_charge_id"),
  cardLast4: text("card_last4"),
  cardBrand: text("card_brand"),
  amountCents: integer("amount_cents").notNull(),
  serviceFeeCents: integer("service_fee_cents").default(0),
  currency: text("currency").notNull().default("usd"),
  status: stripePaymentStatusEnum("stripe_payment_status")
    .notNull()
    .default("pending"),
  receiptUrl: text("receipt_url"),
  invoicePdfKey: text("invoice_pdf_key"),
  receiptPdfKey: text("receipt_pdf_key"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  userIdIdx: index("payments_user_id_idx").on(t.userId),
  participantIdIdx: index("payments_participant_id_idx").on(t.participantId),
  enrollmentIdIdx: index("payments_enrollment_id_idx").on(t.enrollmentId),
  statusIdx: index("payments_status_idx").on(t.status),
}));

export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  participantId: integer("participant_id").references(() => participants.id, {
    onDelete: "set null",
  }),
  type: documentTypeEnum("type").notNull().default("other"),
  name: text("name").notNull(),
  key: text("key").notNull().unique(),
  size: integer("size"),
  mimeType: text("mime_type"),
  archivedAt: timestamp("archived_at"),
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  recipientFilter: text("recipient_filter").notNull().default("all"),
  cycleId: integer("cycle_id").references(() => cycles.id, { onDelete: "set null" }),
  sentByUserId: text("sent_by_user_id").references(() => user.id, { onDelete: "set null" }),
  recipientCount: integer("recipient_count").notNull().default(0),
  sentAt: timestamp("sent_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const examTypeEnum = pgEnum("exam_type", ["practice", "exam"]);

export const questionTypeEnum = pgEnum("question_type", ["mcq", "numeric", "open"]);

export const examSessionStatusEnum = pgEnum("exam_session_status", [
  "active",
  "submitted",
  "timed_out",
]);

export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
  // Partner-owned exams (ArcMC). null = GATE-owned. See integration_partners.
  createdByPartnerId: integer("created_by_partner_id").references(() => integrationPartners.id, { onDelete: "set null" }),
  roundId: integer("round_id").references(() => rounds.id, { onDelete: "set null" }),
  subjectId: integer("subject_id").references(() => subjects.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  type: examTypeEnum("type").notNull().default("exam"),
  instructions: text("instructions"),
  durationMinutes: integer("duration_minutes"),
  windowStart: timestamp("window_start"),
  windowEnd: timestamp("window_end"),
  shuffleQuestions: boolean("shuffle_questions").notNull().default(true),
  questionsPerSession: integer("questions_per_session"),
  targetGrades: text("target_grades").array().notNull().default(sql`ARRAY[]::text[]`),
  published: boolean("published").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  roundIdIdx: index("exams_round_id_idx").on(t.roundId),
  subjectIdIdx: index("exams_subject_id_idx").on(t.subjectId),
  publishedIdx: index("exams_published_idx").on(t.published),
  createdByPartnerIdIdx: index("exams_created_by_partner_id_idx").on(t.createdByPartnerId),
}));

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id")
    .notNull()
    .references(() => exams.id, { onDelete: "cascade" }),
  type: questionTypeEnum("type").notNull().default("mcq"),
  order: integer("order").notNull().default(0),
  content: text("content").notNull(),
  options: jsonb("options").$type<{ id: string; text: string }[]>(),
  correctAnswer: text("correct_answer"),
  tolerance: numeric("tolerance"),
  grades: text("grades").array().notNull().default(sql`ARRAY[]::text[]`),
  points: integer("points").notNull().default(1),
  explanation: text("explanation"),
  // Pool metadata for browse/filter/sort (subject still derived via exam join).
  tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
  difficulty: text("difficulty"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  examIdOrderIdx: index("questions_exam_id_order_idx").on(t.examId, t.order),
}));

export const examSessions = pgTable("exam_sessions", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id")
    .notNull()
    .references(() => exams.id, { onDelete: "cascade" }),
  participantId: integer("participant_id")
    .notNull()
    .references(() => participants.id, { onDelete: "cascade" }),
  questionOrder: jsonb("question_order").$type<number[]>(),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  deadlineAt: timestamp("deadline_at"),
  submittedAt: timestamp("submitted_at"),
  status: examSessionStatusEnum("status").notNull().default("active"),
  score: numeric("score"),
  tabSwitchCount: integer("tab_switch_count").notNull().default(0),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  archivedAt: timestamp("archived_at"),
  // Partner (ArcMC) launch context + proctoring counters.
  partnerId: integer("partner_id").references(() => integrationPartners.id, { onDelete: "set null" }),
  externalAssignmentId: text("external_assignment_id"),
  partnerReturnUrl: text("partner_return_url"),
  copyAttempts: integer("copy_attempts").notNull().default(0),
  fullscreenExits: integer("fullscreen_exits").notNull().default(0),
  focusLossCount: integer("focus_loss_count").notNull().default(0),
  devToolsAttempts: integer("dev_tools_attempts").notNull().default(0),
  offlineResumeCount: integer("offline_resume_count").notNull().default(0),
  lastActivityAt: timestamp("last_activity_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  examIdIdx: index("exam_sessions_exam_id_idx").on(t.examId),
  participantIdIdx: index("exam_sessions_participant_id_idx").on(t.participantId),
  examParticipantIdx: index("exam_sessions_exam_participant_idx").on(t.examId, t.participantId),
  statusIdx: index("exam_sessions_status_idx").on(t.status),
  partnerIdIdx: index("exam_sessions_partner_id_idx").on(t.partnerId),
}));

export const examAnswers = pgTable(
  "exam_answers",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => examSessions.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    answer: text("answer"),
    isCorrect: boolean("is_correct"),
    pointsAwarded: numeric("points_awarded"),
    flagged: boolean("flagged").notNull().default(false),
    answeredAt: timestamp("answered_at"),
    gradedAt: timestamp("graded_at"),
    gradedByUserId: text("graded_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionQuestion: unique().on(t.sessionId, t.questionId),
    sessionIdIdx: index("exam_answers_session_id_idx").on(t.sessionId),
    questionIdIdx: index("exam_answers_question_id_idx").on(t.questionId),
  }),
);

// ────────────────────────────────────────────────────────────────────────────
// Relations
// ────────────────────────────────────────────────────────────────────────────

export const userRelations = relations(user, ({ one, many }) => ({
  participant: one(participants, {
    fields: [user.id],
    references: [participants.userId],
  }),
  partner: one(partners, {
    fields: [user.id],
    references: [partners.userId],
  }),
  sessions: many(session),
  accounts: many(account),
  payments: many(payments),
  documents: many(documents),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const cycleRelations = relations(cycles, ({ many }) => ({
  participants: many(participants),
  results: many(results),
  rounds: many(rounds),
  subjects: many(cycleSubjects),
  payments: many(payments),
}));

export const roundRelations = relations(rounds, ({ one, many }) => ({
  cycle: one(cycles, { fields: [rounds.cycleId], references: [cycles.id] }),
  participants: many(participants),
  results: many(results),
  payments: many(payments),
  enrollments: many(enrollments),
}));

export const cycleSubjectRelations = relations(cycleSubjects, ({ one }) => ({
  cycle: one(cycles, {
    fields: [cycleSubjects.cycleId],
    references: [cycles.id],
  }),
  subject: one(subjects, {
    fields: [cycleSubjects.subjectId],
    references: [subjects.id],
  }),
}));

export const subjectRelations = relations(subjects, ({ many }) => ({
  results: many(results),
  participants: many(participantSubjects),
  cycles: many(cycleSubjects),
  enrollments: many(enrollments),
}));

export const participantRelations = relations(participants, ({ one, many }) => ({
  user: one(user, { fields: [participants.userId], references: [user.id] }),
  cycle: one(cycles, {
    fields: [participants.cycleId],
    references: [cycles.id],
  }),
  round: one(rounds, {
    fields: [participants.roundId],
    references: [rounds.id],
  }),
  subjects: many(participantSubjects),
  results: many(results),
  payments: many(payments),
  documents: many(documents),
  enrollments: many(enrollments),
}));

export const participantSubjectRelations = relations(
  participantSubjects,
  ({ one }) => ({
    participant: one(participants, {
      fields: [participantSubjects.participantId],
      references: [participants.id],
    }),
    subject: one(subjects, {
      fields: [participantSubjects.subjectId],
      references: [subjects.id],
    }),
    enrollment: one(enrollments, {
      fields: [participantSubjects.enrollmentId],
      references: [enrollments.id],
    }),
  }),
);

export const enrollmentsRelations = relations(enrollments, ({ one, many }) => ({
  participant: one(participants, {
    fields: [enrollments.participantId],
    references: [participants.id],
  }),
  round: one(rounds, {
    fields: [enrollments.roundId],
    references: [rounds.id],
  }),
  subject: one(subjects, {
    fields: [enrollments.subjectId],
    references: [subjects.id],
  }),
  payment: one(payments, {
    fields: [enrollments.paymentId],
    references: [payments.id],
  }),
  participantSubjects: many(participantSubjects),
}));

export const resultRelations = relations(results, ({ one }) => ({
  participant: one(participants, {
    fields: [results.participantId],
    references: [participants.id],
  }),
  subject: one(subjects, {
    fields: [results.subjectId],
    references: [subjects.id],
  }),
  cycle: one(cycles, { fields: [results.cycleId], references: [cycles.id] }),
  round: one(rounds, { fields: [results.roundId], references: [rounds.id] }),
}));

export const partnerRelations = relations(partners, ({ one }) => ({
  user: one(user, { fields: [partners.userId], references: [user.id] }),
}));

export const positionRelations = relations(positions, ({ many }) => ({
  applications: many(careerApplications),
}));

export const careerApplicationRelations = relations(
  careerApplications,
  ({ one }) => ({
    user: one(user, {
      fields: [careerApplications.userId],
      references: [user.id],
    }),
    position: one(positions, {
      fields: [careerApplications.positionId],
      references: [positions.id],
    }),
  }),
);

export const paymentRelations = relations(payments, ({ one, many }) => ({
  user: one(user, { fields: [payments.userId], references: [user.id] }),
  participant: one(participants, {
    fields: [payments.participantId],
    references: [participants.id],
  }),
  cycle: one(cycles, { fields: [payments.cycleId], references: [cycles.id] }),
  round: one(rounds, { fields: [payments.roundId], references: [rounds.id] }),
  enrollment: one(enrollments, {
    fields: [payments.enrollmentId],
    references: [enrollments.id],
  }),
  enrollments: many(enrollments),
}));

export const notificationRelations = relations(notifications, ({ one }) => ({
  sentBy: one(user, { fields: [notifications.sentByUserId], references: [user.id] }),
  cycle: one(cycles, { fields: [notifications.cycleId], references: [cycles.id] }),
}));

export const documentRelations = relations(documents, ({ one }) => ({
  user: one(user, { fields: [documents.userId], references: [user.id] }),
  participant: one(participants, {
    fields: [documents.participantId],
    references: [participants.id],
  }),
}));

export const examRelations = relations(exams, ({ one, many }) => ({
  round: one(rounds, { fields: [exams.roundId], references: [rounds.id] }),
  subject: one(subjects, { fields: [exams.subjectId], references: [subjects.id] }),
  questions: many(questions),
  sessions: many(examSessions),
}));

export const questionRelations = relations(questions, ({ one, many }) => ({
  exam: one(exams, { fields: [questions.examId], references: [exams.id] }),
  answers: many(examAnswers),
}));

export const examSessionRelations = relations(examSessions, ({ one, many }) => ({
  exam: one(exams, { fields: [examSessions.examId], references: [exams.id] }),
  participant: one(participants, {
    fields: [examSessions.participantId],
    references: [participants.id],
  }),
  answers: many(examAnswers),
}));

export const examAnswerRelations = relations(examAnswers, ({ one }) => ({
  session: one(examSessions, {
    fields: [examAnswers.sessionId],
    references: [examSessions.id],
  }),
  question: one(questions, {
    fields: [examAnswers.questionId],
    references: [questions.id],
  }),
  gradedBy: one(user, {
    fields: [examAnswers.gradedByUserId],
    references: [user.id],
  }),
}));

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────────────
// Audit log
// ────────────────────────────────────────────────────────────────────────────

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  meta: jsonb("meta"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  userIdIdx: index("audit_log_user_id_idx").on(t.userId),
  createdAtIdx: index("audit_log_created_at_idx").on(t.createdAt),
}));

export type AuditLog = typeof auditLog.$inferSelect;

// ────────────────────────────────────────────────────────────────────────────
// Certificate Verification Portal
// ────────────────────────────────────────────────────────────────────────────

export const certificateVerificationStatusEnum = pgEnum(
  "certificate_verification_status",
  ["verified", "not_found", "revoked", "rate_limited"],
);

export const certificates = pgTable(
  "certificates",
  {
    id: serial("id").primaryKey(),
    resultId: integer("result_id")
      .notNull()
      .unique()
      .references(() => results.id, { onDelete: "cascade" }),
    verificationCode: text("verification_code").notNull().unique(),
    codeHash: text("code_hash").notNull(),
    participantName: text("participant_name").notNull(),
    subjectName: text("subject_name").notNull(),
    subjectCode: text("subject_code").notNull(),
    award: awardEnum("award").notNull(),
    scorePercentile: integer("score_percentile"),
    cycleId: integer("cycle_id")
      .notNull()
      .references(() => cycles.id),
    cycleYear: integer("cycle_year").notNull(),
    pdfKey: text("pdf_key"),
    issuedAt: timestamp("issued_at").notNull().defaultNow(),
    revokedAt: timestamp("revoked_at"),
    revokedReason: text("revoked_reason"),
  },
  (t) => ({
    codeHashIdx: index("certificates_code_hash_idx").on(t.codeHash),
    cycleAwardIdx: index("certificates_cycle_award_idx").on(t.cycleId, t.award),
  }),
);

export const certificateVerifications = pgTable(
  "certificate_verifications",
  {
    id: serial("id").primaryKey(),
    certificateId: integer("certificate_id").references(() => certificates.id, {
      onDelete: "set null",
    }),
    attemptedCode: text("attempted_code").notNull(),
    verifiedAt: timestamp("verified_at").notNull().defaultNow(),
    ipHash: text("ip_hash").notNull(),
    countryCode: text("country_code"),
    userAgentClass: text("user_agent_class").notNull(),
    resultStatus: certificateVerificationStatusEnum("result_status").notNull(),
  },
  (t) => ({
    certificateIdIdx: index("cert_verifications_certificate_id_idx").on(
      t.certificateId,
      t.verifiedAt,
    ),
    verifiedAtIdx: index("cert_verifications_verified_at_idx").on(t.verifiedAt),
  }),
);

// Public file downloads (sample papers on /prepare). Anonymous: no names or
// emails. `visitorId` is a random first-party cookie; `ipHash` is a salted
// SHA-256 of the IP (stable salt, so it can count unique devices over time).
export const fileDownloads = pgTable(
  "file_downloads",
  {
    id: serial("id").primaryKey(),
    fileId: text("file_id").notNull(),
    subject: text("subject"),
    category: integer("category"),
    fileKind: text("file_kind"),
    locale: text("locale"),
    visitorId: text("visitor_id"),
    ipHash: text("ip_hash").notNull(),
    countryCode: text("country_code"),
    region: text("region"),
    city: text("city"),
    userAgentClass: text("user_agent_class").notNull(),
    referrerHost: text("referrer_host"),
    downloadedAt: timestamp("downloaded_at").notNull().defaultNow(),
  },
  (t) => ({
    fileIdx: index("file_downloads_file_idx").on(t.fileId, t.downloadedAt),
    downloadedAtIdx: index("file_downloads_downloaded_at_idx").on(t.downloadedAt),
    countryIdx: index("file_downloads_country_idx").on(t.countryCode),
  }),
);

export const certificateRelations = relations(certificates, ({ one, many }) => ({
  result: one(results, {
    fields: [certificates.resultId],
    references: [results.id],
  }),
  cycle: one(cycles, {
    fields: [certificates.cycleId],
    references: [cycles.id],
  }),
  verifications: many(certificateVerifications),
}));

export const certificateVerificationRelations = relations(
  certificateVerifications,
  ({ one }) => ({
    certificate: one(certificates, {
      fields: [certificateVerifications.certificateId],
      references: [certificates.id],
    }),
  }),
);

export type Certificate = typeof certificates.$inferSelect;
export type NewCertificate = typeof certificates.$inferInsert;
export type CertificateVerification =
  typeof certificateVerifications.$inferSelect;
export type NewCertificateVerification =
  typeof certificateVerifications.$inferInsert;
export type Award = (typeof awardEnum.enumValues)[number];

// ────────────────────────────────────────────────────────────────────────────
// Event Badges (China Camp 2026 and future in-person events)
// ────────────────────────────────────────────────────────────────────────────

export const eventBadgeCategoryEnum = pgEnum("event_badge_category", [
  "PARTICIPANT",
  "DELEGATION",
  "GUEST",
  "OFFICIAL",
]);

export const eventBadgeRoleEnum = pgEnum("event_badge_role", [
  "CONTESTANT",
  "TEAM_LEADER",
  "PARENT",
  "COUNTRY_REP",
  "MEDIA",
  "STAFF",
]);

export const eventBadges = pgTable(
  "event_badges",
  {
    id: serial("id").primaryKey(),
    cardNo: text("card_no").notNull().unique(),
    category: eventBadgeCategoryEnum("category").notNull(),
    roleBadge: eventBadgeRoleEnum("role_badge").notNull(),
    fullName: text("full_name").notNull(),
    country: text("country").notNull(),
    gender: genderEnum("gender"),
    dateOfBirth: date("date_of_birth"),
    sourceNote: text("source_note"),
    badgeColorHex: text("badge_color_hex").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    cardNoIdx: index("event_badges_card_no_idx").on(t.cardNo),
  }),
);

export type EventBadge = typeof eventBadges.$inferSelect;
export type NewEventBadge = typeof eventBadges.$inferInsert;

// ────────────────────────────────────────────────────────────────────────────
// Event Badge Results (China Camp 2026 paper contest — Math + English)
// ────────────────────────────────────────────────────────────────────────────
// Scores for the physical, paper-based China Camp contest. This is a separate,
// standalone data source from the digital exam pipeline above (exams/
// examSessions/examAnswers) — that pipeline is for the online exam product and
// was never used for this in-person paper contest. Static reference content
// (what each question tests, the correct answer, diagnostic notes) lives in
// lib/badges/answer-keys.ts, not in the database — this table stores only the
// dynamic, per-student data: which letters they picked, their score, their
// medal. Diagnostics are computed at read time by joining `answers` against
// the matching static key (see lib/badges/results.ts).

export const examSubjectEnum = pgEnum("exam_subject", ["math", "english"]);

export const eventBadgeResults = pgTable(
  "event_badge_results",
  {
    id: serial("id").primaryKey(),
    eventBadgeId: integer("event_badge_id")
      .notNull()
      .references(() => eventBadges.id, { onDelete: "cascade" }),
    subject: examSubjectEnum("subject").notNull(),
    category: integer("category").notNull(), // 1–5, same grade-band scheme as eventBadges/CSV
    answers: jsonb("answers").$type<string[]>().notNull(), // given letters, in question order
    correctCount: integer("correct_count").notNull(),
    totalQuestions: integer("total_questions").notNull(),
    pointsEarned: integer("points_earned").notNull(),
    pointsMax: integer("points_max").notNull(),
    award: awardEnum("award").notNull(),
    notes: text("notes"),
    // Some China Camp 2026 answer sheets were re-graded after the original
    // OCR-by-eye pass found scoring mistakes — correctCount/pointsEarned/award
    // above already reflect the corrected total, but the per-question
    // `answers` breakdown hasn't been individually re-verified against which
    // question(s) changed, so the diagnostic report would show misleading
    // per-question detail. False hides "View Full Performance" behind a
    // "Coming Soon" state without affecting the score/medal shown anywhere
    // (badge card, certificate).
    performanceReady: boolean("performance_ready").notNull().default(true),
    // Platform-format verification code ("GATE-2026-MATH-A7K9X2") so these
    // certificates verify through the main /verify form like `certificates`
    // rows do. Assigned after the fact by scripts/issue-event-certificate-codes.ts.
    // Looked up by exact match on this unique column (no HMAC index): these
    // rows are written by a local script, and a hash computed with a local
    // CERT_HMAC_SECRET wouldn't be guaranteed to match production's.
    verificationCode: text("verification_code").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    eventBadgeIdx: index("event_badge_results_badge_idx").on(t.eventBadgeId),
    uniqueSubject: unique().on(t.eventBadgeId, t.subject),
  }),
);

export const eventBadgeResultsRelations = relations(
  eventBadgeResults,
  ({ one }) => ({
    eventBadge: one(eventBadges, {
      fields: [eventBadgeResults.eventBadgeId],
      references: [eventBadges.id],
    }),
  }),
);

export type EventBadgeResult = typeof eventBadgeResults.$inferSelect;
export type NewEventBadgeResult = typeof eventBadgeResults.$inferInsert;

// ────────────────────────────────────────────────────────────────────────────
// Event Badge Appreciations (China Camp 2026 — non-contestant badge holders)
// ────────────────────────────────────────────────────────────────────────────
// A "Certificate of Appreciation" for a badge holder who has no exam score —
// OFFICIAL/COUNTRY_REP, STAFF, MEDIA, and similar roles never sit the paper
// contest, so they can never get an eventBadgeResults row. This is the
// non-contestant counterpart to that table: one row per badge, no
// subject/answers/award, just the role it honors. /verify/certificate/[code]
// checks this after finding no eventBadgeResults for the badge.
export const eventBadgeAppreciations = pgTable(
  "event_badge_appreciations",
  {
    id: serial("id").primaryKey(),
    eventBadgeId: integer("event_badge_id")
      .notNull()
      .unique()
      .references(() => eventBadges.id, { onDelete: "cascade" }),
    roleLabel: text("role_label").notNull(), // e.g. "Country Representative"
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
);

export const eventBadgeAppreciationsRelations = relations(
  eventBadgeAppreciations,
  ({ one }) => ({
    eventBadge: one(eventBadges, {
      fields: [eventBadgeAppreciations.eventBadgeId],
      references: [eventBadges.id],
    }),
  }),
);

export type EventBadgeAppreciation = typeof eventBadgeAppreciations.$inferSelect;
export type NewEventBadgeAppreciation = typeof eventBadgeAppreciations.$inferInsert;

// ────────────────────────────────────────────────────────────────────────────
// Badge Verify Settings (superadmin on/off switch for the public badge-QR
// verify pages — /verify/[code]'s event-badge branch + /verify/[code]/performance)
// ────────────────────────────────────────────────────────────────────────────
// Single-row table. No row yet means "enabled" (today's default) — a row only
// appears once a super_admin has toggled it for the first time. Scoped to
// event badges only; the separate certificate-verification flow is unaffected.

export const badgeVerifySettings = pgTable("badge_verify_settings", {
  id: serial("id").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type BadgeVerifySettings = typeof badgeVerifySettings.$inferSelect;

export type Role = (typeof roleEnum.enumValues)[number];
export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;
export type Session = typeof session.$inferSelect;
export type Cycle = typeof cycles.$inferSelect;
export type Round = typeof rounds.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type Participant = typeof participants.$inferSelect;
export type Result = typeof results.$inferSelect;
export type Partner = typeof partners.$inferSelect;
export type Position = typeof positions.$inferSelect;
export type CareerApplication = typeof careerApplications.$inferSelect;
export type WaitlistSignup = typeof waitlistSignups.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type Exam = typeof exams.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type ExamSession = typeof examSessions.$inferSelect;
export type ExamAnswer = typeof examAnswers.$inferSelect;

// ────────────────────────────────────────────────────────────────────────────
// Partner integration (ArcMC) — multi-tenant exam authoring + SSO delivery
// ────────────────────────────────────────────────────────────────────────────

export const integrationPartnerStatusEnum = pgEnum("integration_partner_status", [
  "active",
  "disabled",
  "sandbox",
]);

export const integrationPartnerSigningAlgEnum = pgEnum(
  "integration_partner_signing_alg",
  ["HS256", "RS256"],
);

export const partnerWebhookStatusEnum = pgEnum("partner_webhook_status", [
  "pending",
  "delivered",
  "failed",
]);

/** A partner tenant (e.g. ArcMC). Secrets are stored encrypted-at-rest. */
export const integrationPartners = pgTable(
  "integration_partners",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    clientId: text("client_id").notNull().unique(), // = JWT `iss`
    signingAlg: integrationPartnerSigningAlgEnum("signing_alg")
      .notNull()
      .default("HS256"),
    sharedSecretEnc: text("shared_secret_enc"), // AES-GCM (HS256 verify)
    jwtPublicKey: text("jwt_public_key"), // PEM (future RS256)
    apiKeyHash: text("api_key_hash"), // sha256 only (compare-only)
    webhookUrl: text("webhook_url"),
    webhookSecretEnc: text("webhook_secret_enc"), // AES-GCM (outbound HMAC)
    allowedReturnOrigins: text("allowed_return_origins")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    status: integrationPartnerStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    clientIdIdx: index("integration_partners_client_id_idx").on(t.clientId),
    apiKeyHashIdx: index("integration_partners_api_key_hash_idx").on(t.apiKeyHash),
  }),
);

/** Portal login (exam_partner user) ↔ tenant. */
export const partnerStaff = pgTable(
  "partner_staff",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    partnerId: integer("partner_id")
      .notNull()
      .references(() => integrationPartners.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    partnerIdIdx: index("partner_staff_partner_id_idx").on(t.partnerId),
  }),
);

/** SSO map: ArcMC external user → GATE participant/user (idempotent). */
export const partnerParticipants = pgTable(
  "partner_participants",
  {
    id: serial("id").primaryKey(),
    partnerId: integer("partner_id")
      .notNull()
      .references(() => integrationPartners.id, { onDelete: "cascade" }),
    externalUserId: text("external_user_id").notNull(),
    participantId: integer("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    partnerManaged: boolean("partner_managed").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    uniqueExternal: unique().on(t.partnerId, t.externalUserId),
    participantIdIdx: index("partner_participants_participant_id_idx").on(
      t.participantId,
    ),
  }),
);

/** Single-use launch-token nonces (replay guard). */
export const partnerLaunchNonces = pgTable(
  "partner_launch_nonces",
  {
    jti: text("jti").primaryKey(),
    partnerId: integer("partner_id")
      .notNull()
      .references(() => integrationPartners.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at").notNull().defaultNow(),
  },
  (t) => ({
    expiresAtIdx: index("partner_launch_nonces_expires_at_idx").on(t.expiresAt),
  }),
);

/** Outbound webhook delivery queue (push + retry). */
export const partnerWebhookDeliveries = pgTable(
  "partner_webhook_deliveries",
  {
    id: serial("id").primaryKey(),
    partnerId: integer("partner_id")
      .notNull()
      .references(() => integrationPartners.id, { onDelete: "cascade" }),
    event: text("event").notNull(),
    payload: jsonb("payload").notNull(),
    deliveryId: text("delivery_id").notNull().unique(),
    status: partnerWebhookStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    partnerIdIdx: index("partner_webhook_deliveries_partner_id_idx").on(
      t.partnerId,
    ),
    statusIdx: index("partner_webhook_deliveries_status_idx").on(t.status),
  }),
);

export const integrationPartnerRelations = relations(
  integrationPartners,
  ({ many }) => ({
    staff: many(partnerStaff),
    participants: many(partnerParticipants),
    webhookDeliveries: many(partnerWebhookDeliveries),
  }),
);

export const partnerStaffRelations = relations(partnerStaff, ({ one }) => ({
  user: one(user, { fields: [partnerStaff.userId], references: [user.id] }),
  partner: one(integrationPartners, {
    fields: [partnerStaff.partnerId],
    references: [integrationPartners.id],
  }),
}));

export const partnerParticipantRelations = relations(
  partnerParticipants,
  ({ one }) => ({
    partner: one(integrationPartners, {
      fields: [partnerParticipants.partnerId],
      references: [integrationPartners.id],
    }),
    participant: one(participants, {
      fields: [partnerParticipants.participantId],
      references: [participants.id],
    }),
    user: one(user, {
      fields: [partnerParticipants.userId],
      references: [user.id],
    }),
  }),
);

export const partnerWebhookDeliveryRelations = relations(
  partnerWebhookDeliveries,
  ({ one }) => ({
    partner: one(integrationPartners, {
      fields: [partnerWebhookDeliveries.partnerId],
      references: [integrationPartners.id],
    }),
  }),
);

export type IntegrationPartner = typeof integrationPartners.$inferSelect;
export type NewIntegrationPartner = typeof integrationPartners.$inferInsert;
export type PartnerStaff = typeof partnerStaff.$inferSelect;
export type PartnerParticipant = typeof partnerParticipants.$inferSelect;
export type PartnerWebhookDelivery =
  typeof partnerWebhookDeliveries.$inferSelect;
export type IntegrationPartnerStatus =
  (typeof integrationPartnerStatusEnum.enumValues)[number];
export type PartnerSigningAlg =
  (typeof integrationPartnerSigningAlgEnum.enumValues)[number];

// ────────────────────────────────────────────────────────────────────────────
// Program applications (apply.* and partners.* subdomains)
//
// One table for every camp application, whether a family applied and paid
// online or a country representative registered the student. Applicants do
// not get user accounts; representatives sign in with their own email-OTP
// session (rep_sessions), separate from better-auth.
// ────────────────────────────────────────────────────────────────────────────

export const registrationSourceEnum = pgEnum("registration_source", [
  "individual",
  "representative",
]);

export const registrationStatusV2Enum = pgEnum("application_status", [
  "pending_payment",
  "paid",
  "submitted",
  "cancelled",
]);

export const contactMethodEnum = pgEnum("contact_method", [
  "whatsapp",
  "telegram",
  "instagram",
  "phone",
  "email",
]);

// Self-registered representatives start as "pending". Rows added by an admin
// (and every row that existed before self-registration) are "approved".
export const representativeStatusEnum = pgEnum("representative_status", [
  "pending",
  "approved",
  "rejected",
]);

export const representatives = pgTable("representatives", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  organization: text("organization"),
  phone: text("phone"),
  country: text("country"),
  // Printed on invoices. Asked for before the first payment.
  billingName: text("billing_name"),
  billingAddress: text("billing_address"),
  billingRegNo: text("billing_reg_no"),
  // Agreed prices in US cents; null means the standard price in lib/reps/pricing.ts.
  studentPriceCents: integer("student_price_cents"),
  parentPriceCents: integer("parent_price_cents"),
  teacherPriceCents: integer("teacher_price_cents"),
  status: representativeStatusEnum("status").notNull().default("approved"),
  // Null until the representative sets a password with an emailed code.
  passwordHash: text("password_hash"),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const repOtps = pgTable(
  "rep_otps",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ emailIdx: index("rep_otps_email_idx").on(t.email) }),
);

export const repSessions = pgTable("rep_sessions", {
  id: serial("id").primaryKey(),
  representativeId: integer("representative_id")
    .notNull()
    .references(() => representatives.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const repInviteLinks = pgTable(
  "rep_invite_links",
  {
    id: serial("id").primaryKey(),
    representativeId: integer("representative_id")
      .notNull()
      .references(() => representatives.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    label: text("label").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ repIdx: index("rep_invite_links_rep_idx").on(t.representativeId) }),
);

export const repPaymentPayerEnum = pgEnum("rep_payment_payer", ["representative", "family"]);
export const repPaymentStatusEnum = pgEnum("rep_payment_status", ["pending", "paid", "expired"]);
export const repPaymentMethodEnum = pgEnum("rep_payment_method", ["card", "bank"]);
export const repPaymentItemKindEnum = pgEnum("rep_payment_item_kind", ["student", "parent", "teacher"]);

// One payment for people registered by a representative. It is paid either by
// the representative (any number of people, by card or bank transfer) or by a
// family through the student's payment link (card). Every payment carries its
// EdSquare invoice, which is issued once the payment is paid, or straight away
// for a bank transfer.
export const repPayments = pgTable(
  "rep_payments",
  {
    id: text("id").primaryKey(),
    representativeId: integer("representative_id")
      .notNull()
      .references(() => representatives.id, { onDelete: "restrict" }),
    editionSlug: text("edition_slug").notNull(),
    payer: repPaymentPayerEnum("payer").notNull(),
    status: repPaymentStatusEnum("status").notNull().default("pending"),
    method: repPaymentMethodEnum("method").notNull().default("card"),
    amountCents: integer("amount_cents").notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    // Bank transfers: the bank's reference and the admin who confirmed the money.
    bankReference: text("bank_reference"),
    confirmedBy: text("confirmed_by").references(() => user.id, { onDelete: "set null" }),
    // Null only for payments made before invoices existed.
    invoiceNumber: text("invoice_number").unique(),
    invoice: jsonb("invoice").$type<InvoiceContent>(),
    receiptSentAt: timestamp("receipt_sent_at"),
    // Set when someone in this payment had already been paid for elsewhere,
    // so an admin must refund the difference.
    needsReview: boolean("needs_review").notNull().default(false),
    paidAt: timestamp("paid_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ repIdx: index("rep_payments_rep_idx").on(t.representativeId, t.status) }),
);

export const applications = pgTable(
  "applications",
  {
    id: serial("id").primaryKey(),
    reference: text("reference").notNull().unique(),
    editionSlug: text("edition_slug").notNull(),
    source: registrationSourceEnum("source").notNull(),
    representativeId: integer("representative_id").references(() => representatives.id, {
      onDelete: "set null",
    }),
    inviteLinkId: integer("invite_link_id").references(() => repInviteLinks.id, {
      onDelete: "set null",
    }),
    status: registrationStatusV2Enum("status").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: genderEnum("gender").notNull(),
    country: text("country").notNull(),
    city: text("city").notNull(),
    school: text("school").notNull(),
    grade: integer("grade").notNull(),
    subject: text("subject").notNull(),
    email: text("email").notNull(),
    contactMethod: contactMethodEnum("contact_method").notNull(),
    contactValue: text("contact_value").notNull(),
    guardianName: text("guardian_name").notNull(),
    guardianPhone: text("guardian_phone").notNull(),
    confirmedAt: timestamp("confirmed_at").notNull(),
    amountCents: integer("amount_cents"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    paidAt: timestamp("paid_at"),
    // Students of a representative: the private payment link and the payment
    // that covered them. Individual applications leave both empty.
    payToken: text("pay_token").unique(),
    repPaymentId: text("rep_payment_id").references(() => repPayments.id, { onDelete: "set null" }),
    // EdSquare invoice of an individual application, issued once it is paid.
    invoiceNumber: text("invoice_number").unique(),
    invoice: jsonb("invoice").$type<InvoiceContent>(),
    confirmationEmailSentAt: timestamp("confirmation_email_sent_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    repIdx: index("applications_rep_idx").on(t.representativeId),
    statusIdx: index("applications_status_idx").on(t.status),
    editionIdx: index("applications_edition_idx").on(t.editionSlug),
  }),
);

/** Parents travelling with a representative's student. */
export const accompanyingParents = pgTable(
  "accompanying_parents",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: genderEnum("gender").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    amountCents: integer("amount_cents"),
    repPaymentId: text("rep_payment_id").references(() => repPayments.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at"),
    cancelledAt: timestamp("cancelled_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ applicationIdx: index("accompanying_parents_application_idx").on(t.applicationId) }),
);

/**
 * A participant's result, entered by an admin. Holds totals per topic only:
 * question texts and answer keys never reach the site.
 */
export const applicationResults = pgTable("application_results", {
  id: serial("id").primaryKey(),
  applicationId: integer("application_id")
    .notNull()
    .unique()
    .references(() => applications.id, { onDelete: "cascade" }),
  /** The subject sat, kept even if the application is edited later. */
  subject: text("subject").notNull(),
  score: integer("score").notNull(),
  maxScore: integer("max_score").notNull(),
  award: awardEnum("award"),
  topics: jsonb("topics").$type<{ name: string; correct: number; total: number }[]>().notNull(),
  /** Code of the certificate on /verify, once issued. */
  certificateCode: text("certificate_code"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Representatives see a program's results only once a row exists here. */
export const resultPublications = pgTable("result_publications", {
  editionSlug: text("edition_slug").primaryKey(),
  publishedAt: timestamp("published_at").notNull().defaultNow(),
  publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
});

export const applicationResultsRelations = relations(applicationResults, ({ one }) => ({
  application: one(applications, { fields: [applicationResults.applicationId], references: [applications.id] }),
}));

export type ApplicationResult = typeof applicationResults.$inferSelect;

/** Teachers travelling with a representative's group. */
export const repTeachers = pgTable(
  "rep_teachers",
  {
    id: serial("id").primaryKey(),
    representativeId: integer("representative_id")
      .notNull()
      .references(() => representatives.id, { onDelete: "cascade" }),
    editionSlug: text("edition_slug").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: genderEnum("gender").notNull(),
    country: text("country").notNull(),
    school: text("school").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    amountCents: integer("amount_cents"),
    repPaymentId: text("rep_payment_id").references(() => repPayments.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at"),
    cancelledAt: timestamp("cancelled_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ repIdx: index("rep_teachers_rep_idx").on(t.representativeId, t.editionSlug) }),
);

/** Who a payment covers. Exactly one of the three ids is set, matching `kind`. */
export const repPaymentItems = pgTable(
  "rep_payment_items",
  {
    id: serial("id").primaryKey(),
    paymentId: text("payment_id")
      .notNull()
      .references(() => repPayments.id, { onDelete: "cascade" }),
    kind: repPaymentItemKindEnum("kind").notNull(),
    applicationId: integer("application_id").references(() => applications.id, { onDelete: "restrict" }),
    parentId: integer("parent_id").references(() => accompanyingParents.id, { onDelete: "restrict" }),
    teacherId: integer("teacher_id").references(() => repTeachers.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
  },
  (t) => ({
    paymentIdx: index("rep_payment_items_payment_idx").on(t.paymentId),
    applicationIdx: index("rep_payment_items_application_idx").on(t.applicationId),
    parentIdx: index("rep_payment_items_parent_idx").on(t.parentId),
    teacherIdx: index("rep_payment_items_teacher_idx").on(t.teacherId),
    oneTarget: check(
      "rep_payment_items_one_target",
      sql`num_nonnulls(${t.applicationId}, ${t.parentId}, ${t.teacherId}) = 1`,
    ),
  }),
);

export const repPaymentRelations = relations(repPayments, ({ one, many }) => ({
  representative: one(representatives, {
    fields: [repPayments.representativeId],
    references: [representatives.id],
  }),
  items: many(repPaymentItems),
}));

export const repPaymentItemRelations = relations(repPaymentItems, ({ one }) => ({
  payment: one(repPayments, { fields: [repPaymentItems.paymentId], references: [repPayments.id] }),
  application: one(applications, { fields: [repPaymentItems.applicationId], references: [applications.id] }),
  parent: one(accompanyingParents, { fields: [repPaymentItems.parentId], references: [accompanyingParents.id] }),
}));

export const accompanyingParentRelations = relations(accompanyingParents, ({ one }) => ({
  application: one(applications, {
    fields: [accompanyingParents.applicationId],
    references: [applications.id],
  }),
}));

export const repTeacherRelations = relations(repTeachers, ({ one }) => ({
  representative: one(representatives, {
    fields: [repTeachers.representativeId],
    references: [representatives.id],
  }),
}));

export const representativeRelations = relations(representatives, ({ many }) => ({
  applications: many(applications),
  teachers: many(repTeachers),
  payments: many(repPayments),
  inviteLinks: many(repInviteLinks),
  sessions: many(repSessions),
}));

export const repInviteLinkRelations = relations(repInviteLinks, ({ one, many }) => ({
  representative: one(representatives, {
    fields: [repInviteLinks.representativeId],
    references: [representatives.id],
  }),
  applications: many(applications),
}));

export const repSessionRelations = relations(repSessions, ({ one }) => ({
  representative: one(representatives, {
    fields: [repSessions.representativeId],
    references: [representatives.id],
  }),
}));

export const applicationRelations = relations(applications, ({ one, many }) => ({
  parents: many(accompanyingParents),
  representative: one(representatives, {
    fields: [applications.representativeId],
    references: [representatives.id],
  }),
  inviteLink: one(repInviteLinks, {
    fields: [applications.inviteLinkId],
    references: [repInviteLinks.id],
  }),
}));

export type Representative = typeof representatives.$inferSelect;
export type Application = typeof applications.$inferSelect;
export type NewApplication = typeof applications.$inferInsert;
export type RepInviteLink = typeof repInviteLinks.$inferSelect;
export type RepPayment = typeof repPayments.$inferSelect;
export type RepPaymentItem = typeof repPaymentItems.$inferSelect;
export type AccompanyingParent = typeof accompanyingParents.$inferSelect;
export type RepTeacher = typeof repTeachers.$inferSelect;

// ────────────────────────────────────────────────────────────────────────────
// Informatics judge (phase 1: Sample sets A/B only). See docs/INFORMATICS_JUDGE.md.
// Problems are written by scripts/import-informatics-samples.ts; test data
// lives in R2 (tests_key) as one gzipped tarball per problem.
// ────────────────────────────────────────────────────────────────────────────

export const informaticsSubmissionStatusEnum = pgEnum("informatics_submission_status", [
  "queued",
  "running",
  "done",
  "error",
]);

export const informaticsProblems = pgTable(
  "informatics_problems",
  {
    id: serial("id").primaryKey(),
    // e.g. "cat4-a-s1-fair-numbers" — stable URL key.
    slug: text("slug").notNull().unique(),
    // meta.json id, e.g. "I4-S27-S1".
    packageId: text("package_id").notNull(),
    // Always "sample" in phase 1; the importer refuses prelim/final packages.
    round: text("round").notNull().default("sample"),
    // "A" | "B"
    problemSet: text("problem_set").notNull(),
    category: integer("category").notNull(),
    slot: integer("slot").notNull(),
    title: text("title").notNull(),
    statementMd: text("statement_md").notNull(),
    // Pre-rendered (KaTeX already applied) statement body without the
    // examples and subtasks sections, which the UI renders from the columns below.
    statementHtml: text("statement_html").notNull(),
    examples: jsonb("examples").$type<ProblemExample[]>().notNull().default([]),
    timeLimitMs: integer("time_limit_ms").notNull(),
    memoryLimitMb: integer("memory_limit_mb").notNull(),
    timeMultipliers: jsonb("time_multipliers").$type<TimeMultipliers>().notNull().default({}),
    points: integer("points").notNull(),
    subtasks: jsonb("subtasks").$type<ProblemSubtask[]>().notNull(),
    // "ncmp" | "wcmp"
    checker: text("checker").notNull(),
    testCount: integer("test_count").notNull(),
    testsKey: text("tests_key").notNull(),
    testsSha256: text("tests_sha256").notNull(),
    testsBytes: integer("tests_bytes").notNull(),
    // Hidden from students until an admin publishes (go-live gate).
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    categorySetSlot: unique("informatics_problems_cat_set_slot_unique").on(t.category, t.problemSet, t.slot),
    publishedIdx: index("informatics_problems_published_idx").on(t.published),
  }),
);

// Informatics students: a separate, passwordless profile for the public
// practice judge (/informatics). Not linked to better-auth users: a student
// signs in with name + email and a 6-digit emailed code. See lib/informatics/students.ts.
export const informaticsStudents = pgTable("informatics_students", {
  id: serial("id").primaryKey(),
  // Stored lower-cased.
  email: text("email").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at"),
  // Where the profile was created (Vercel geo headers at the first sign-in).
  countryCode: text("country_code"),
  region: text("region"),
  city: text("city"),
});

export const informaticsStudentOtps = pgTable(
  "informatics_student_otps",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ emailIdx: index("informatics_student_otps_email_idx").on(t.email, t.createdAt) }),
);

export const informaticsStudentSessions = pgTable("informatics_student_sessions", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .references(() => informaticsStudents.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const informaticsSubmissions = pgTable(
  "informatics_submissions",
  {
    id: serial("id").primaryKey(),
    // Exactly one owner: a site user (admins testing in the dashboard) or an
    // Informatics student (the public judge). Enforced by a check constraint.
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    studentId: integer("student_id").references(() => informaticsStudents.id, { onDelete: "cascade" }),
    problemId: integer("problem_id")
      .notNull()
      .references(() => informaticsProblems.id, { onDelete: "cascade" }),
    // "cpp" | "python"
    language: text("language").notNull(),
    code: text("code").notNull(),
    codeBytes: integer("code_bytes").notNull(),
    status: informaticsSubmissionStatusEnum("status").notNull().default("queued"),
    // "OK" | "PARTIAL" | "CE" | "WA" | "TLE" | "MLE" | "RE" | "OLE"; null until done.
    verdict: text("verdict"),
    score: integer("score"),
    maxScore: integer("max_score").notNull(),
    subtaskResults: jsonb("subtask_results").$type<SubtaskResult[]>(),
    // Truncated compiler output (CE or warnings).
    compileLog: text("compile_log"),
    // Internal failure reason when status = "error" (shown in a generic form).
    errorMessage: text("error_message"),
    judgeInfo: jsonb("judge_info").$type<JudgeInfo>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
  },
  (t) => ({
    userCreatedIdx: index("informatics_submissions_user_created_idx").on(t.userId, t.createdAt),
    userProblemIdx: index("informatics_submissions_user_problem_idx").on(t.userId, t.problemId),
    statusIdx: index("informatics_submissions_status_idx").on(t.status),
    // At most one queued/running submission per user, enforced by the database.
    oneActivePerUser: uniqueIndex("informatics_submissions_one_active_per_user")
      .on(t.userId)
      .where(sql`status in ('queued', 'running')`),
    studentCreatedIdx: index("informatics_submissions_student_created_idx").on(t.studentId, t.createdAt),
    studentProblemIdx: index("informatics_submissions_student_problem_idx").on(t.studentId, t.problemId),
    oneActivePerStudent: uniqueIndex("informatics_submissions_one_active_per_student")
      .on(t.studentId)
      .where(sql`status in ('queued', 'running')`),
    oneOwner: check("informatics_submissions_one_owner", sql`num_nonnulls(${t.userId}, ${t.studentId}) = 1`),
  }),
);

export const informaticsProblemRelations = relations(informaticsProblems, ({ many }) => ({
  submissions: many(informaticsSubmissions),
}));

export const informaticsSubmissionRelations = relations(informaticsSubmissions, ({ one }) => ({
  problem: one(informaticsProblems, {
    fields: [informaticsSubmissions.problemId],
    references: [informaticsProblems.id],
  }),
  user: one(user, {
    fields: [informaticsSubmissions.userId],
    references: [user.id],
  }),
  student: one(informaticsStudents, {
    fields: [informaticsSubmissions.studentId],
    references: [informaticsStudents.id],
  }),
}));

export const informaticsStudentSessionRelations = relations(informaticsStudentSessions, ({ one }) => ({
  student: one(informaticsStudents, {
    fields: [informaticsStudentSessions.studentId],
    references: [informaticsStudents.id],
  }),
}));

// Page views of the public judge, for the admin analytics page. Sent by a
// client beacon (so link prefetches and most bots never count); repeat views of
// the same page by the same visitor within 30 minutes are not stored again.
export const informaticsEvents = pgTable(
  "informatics_events",
  {
    id: serial("id").primaryKey(),
    // "gate_view" (sign-in screen) | "list_view" | "problem_view" | "profile_view"
    kind: text("kind").notNull(),
    problemId: integer("problem_id").references(() => informaticsProblems.id, { onDelete: "set null" }),
    studentId: integer("student_id").references(() => informaticsStudents.id, { onDelete: "set null" }),
    visitorId: text("visitor_id"),
    ipHash: text("ip_hash").notNull(),
    countryCode: text("country_code"),
    region: text("region"),
    city: text("city"),
    userAgentClass: text("user_agent_class").notNull(),
    referrerHost: text("referrer_host"),
    locale: text("locale"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    createdIdx: index("informatics_events_created_idx").on(t.createdAt),
    kindIdx: index("informatics_events_kind_idx").on(t.kind, t.createdAt),
    problemIdx: index("informatics_events_problem_idx").on(t.problemId),
  }),
);

export type InformaticsStudent = typeof informaticsStudents.$inferSelect;
export type InformaticsProblem = typeof informaticsProblems.$inferSelect;
export type NewInformaticsProblem = typeof informaticsProblems.$inferInsert;
export type InformaticsSubmission = typeof informaticsSubmissions.$inferSelect;
