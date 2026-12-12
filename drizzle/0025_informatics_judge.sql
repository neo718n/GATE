CREATE TYPE "public"."informatics_submission_status" AS ENUM('queued', 'running', 'done', 'error');--> statement-breakpoint
CREATE TABLE "informatics_problems" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"package_id" text NOT NULL,
	"round" text DEFAULT 'sample' NOT NULL,
	"problem_set" text NOT NULL,
	"category" integer NOT NULL,
	"slot" integer NOT NULL,
	"title" text NOT NULL,
	"statement_md" text NOT NULL,
	"statement_html" text NOT NULL,
	"examples" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"time_limit_ms" integer NOT NULL,
	"memory_limit_mb" integer NOT NULL,
	"time_multipliers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"points" integer NOT NULL,
	"subtasks" jsonb NOT NULL,
	"checker" text NOT NULL,
	"test_count" integer NOT NULL,
	"tests_key" text NOT NULL,
	"tests_sha256" text NOT NULL,
	"tests_bytes" integer NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "informatics_problems_slug_unique" UNIQUE("slug"),
	CONSTRAINT "informatics_problems_cat_set_slot_unique" UNIQUE("category","problem_set","slot")
);
--> statement-breakpoint
CREATE TABLE "informatics_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"problem_id" integer NOT NULL,
	"language" text NOT NULL,
	"code" text NOT NULL,
	"code_bytes" integer NOT NULL,
	"status" "informatics_submission_status" DEFAULT 'queued' NOT NULL,
	"verdict" text,
	"score" integer,
	"max_score" integer NOT NULL,
	"subtask_results" jsonb,
	"compile_log" text,
	"error_message" text,
	"judge_info" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"started_at" timestamp,
	"finished_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "informatics_submissions" ADD CONSTRAINT "informatics_submissions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "informatics_submissions" ADD CONSTRAINT "informatics_submissions_problem_id_informatics_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."informatics_problems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "informatics_problems_published_idx" ON "informatics_problems" USING btree ("published");--> statement-breakpoint
CREATE INDEX "informatics_submissions_user_created_idx" ON "informatics_submissions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "informatics_submissions_user_problem_idx" ON "informatics_submissions" USING btree ("user_id","problem_id");--> statement-breakpoint
CREATE INDEX "informatics_submissions_status_idx" ON "informatics_submissions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "informatics_submissions_one_active_per_user" ON "informatics_submissions" USING btree ("user_id") WHERE status in ('queued', 'running');