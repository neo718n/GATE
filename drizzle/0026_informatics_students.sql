CREATE TABLE "informatics_student_otps" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "informatics_student_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "informatics_student_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "informatics_students" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_login_at" timestamp,
	CONSTRAINT "informatics_students_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "informatics_submissions" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "informatics_submissions" ADD COLUMN "student_id" integer;--> statement-breakpoint
ALTER TABLE "informatics_student_sessions" ADD CONSTRAINT "informatics_student_sessions_student_id_informatics_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."informatics_students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "informatics_student_otps_email_idx" ON "informatics_student_otps" USING btree ("email","created_at");--> statement-breakpoint
ALTER TABLE "informatics_submissions" ADD CONSTRAINT "informatics_submissions_student_id_informatics_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."informatics_students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "informatics_submissions_student_created_idx" ON "informatics_submissions" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "informatics_submissions_student_problem_idx" ON "informatics_submissions" USING btree ("student_id","problem_id");--> statement-breakpoint
CREATE UNIQUE INDEX "informatics_submissions_one_active_per_student" ON "informatics_submissions" USING btree ("student_id") WHERE status in ('queued', 'running');--> statement-breakpoint
ALTER TABLE "informatics_submissions" ADD CONSTRAINT "informatics_submissions_one_owner" CHECK (num_nonnulls("informatics_submissions"."user_id", "informatics_submissions"."student_id") = 1);