CREATE TYPE "public"."rep_payment_item_kind" AS ENUM('student', 'parent', 'teacher');--> statement-breakpoint
CREATE TYPE "public"."rep_payment_payer" AS ENUM('representative', 'family');--> statement-breakpoint
CREATE TYPE "public"."rep_payment_status" AS ENUM('pending', 'paid', 'expired');--> statement-breakpoint
CREATE TYPE "public"."representative_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "accompanying_parents" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" date NOT NULL,
	"gender" "gender" NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"amount_cents" integer,
	"rep_payment_id" text,
	"paid_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rep_payment_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"payment_id" text NOT NULL,
	"kind" "rep_payment_item_kind" NOT NULL,
	"application_id" integer,
	"parent_id" integer,
	"teacher_id" integer,
	"amount_cents" integer NOT NULL,
	CONSTRAINT "rep_payment_items_one_target" CHECK (num_nonnulls("rep_payment_items"."application_id", "rep_payment_items"."parent_id", "rep_payment_items"."teacher_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "rep_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"representative_id" integer NOT NULL,
	"edition_slug" text NOT NULL,
	"payer" "rep_payment_payer" NOT NULL,
	"status" "rep_payment_status" DEFAULT 'pending' NOT NULL,
	"amount_cents" integer NOT NULL,
	"stripe_checkout_session_id" text,
	"stripe_payment_intent_id" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rep_payments_stripe_checkout_session_id_unique" UNIQUE("stripe_checkout_session_id")
);
--> statement-breakpoint
CREATE TABLE "rep_teachers" (
	"id" serial PRIMARY KEY NOT NULL,
	"representative_id" integer NOT NULL,
	"edition_slug" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" date NOT NULL,
	"gender" "gender" NOT NULL,
	"country" text NOT NULL,
	"school" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"amount_cents" integer,
	"rep_payment_id" text,
	"paid_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "pay_token" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "rep_payment_id" text;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "status" "representative_status" DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "failed_logins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "locked_until" timestamp;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "reviewed_at" timestamp;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "reviewed_by" text;--> statement-breakpoint
ALTER TABLE "accompanying_parents" ADD CONSTRAINT "accompanying_parents_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accompanying_parents" ADD CONSTRAINT "accompanying_parents_rep_payment_id_rep_payments_id_fk" FOREIGN KEY ("rep_payment_id") REFERENCES "public"."rep_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payment_items" ADD CONSTRAINT "rep_payment_items_payment_id_rep_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."rep_payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payment_items" ADD CONSTRAINT "rep_payment_items_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payment_items" ADD CONSTRAINT "rep_payment_items_parent_id_accompanying_parents_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."accompanying_parents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payment_items" ADD CONSTRAINT "rep_payment_items_teacher_id_rep_teachers_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."rep_teachers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD CONSTRAINT "rep_payments_representative_id_representatives_id_fk" FOREIGN KEY ("representative_id") REFERENCES "public"."representatives"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_teachers" ADD CONSTRAINT "rep_teachers_representative_id_representatives_id_fk" FOREIGN KEY ("representative_id") REFERENCES "public"."representatives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_teachers" ADD CONSTRAINT "rep_teachers_rep_payment_id_rep_payments_id_fk" FOREIGN KEY ("rep_payment_id") REFERENCES "public"."rep_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accompanying_parents_application_idx" ON "accompanying_parents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "rep_payment_items_payment_idx" ON "rep_payment_items" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "rep_payment_items_application_idx" ON "rep_payment_items" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "rep_payment_items_parent_idx" ON "rep_payment_items" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "rep_payment_items_teacher_idx" ON "rep_payment_items" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "rep_payments_rep_idx" ON "rep_payments" USING btree ("representative_id","status");--> statement-breakpoint
CREATE INDEX "rep_teachers_rep_idx" ON "rep_teachers" USING btree ("representative_id","edition_slug");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_rep_payment_id_rep_payments_id_fk" FOREIGN KEY ("rep_payment_id") REFERENCES "public"."rep_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "representatives" ADD CONSTRAINT "representatives_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_pay_token_unique" UNIQUE("pay_token");