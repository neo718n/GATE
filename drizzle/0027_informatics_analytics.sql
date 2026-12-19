CREATE TABLE "informatics_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"problem_id" integer,
	"student_id" integer,
	"visitor_id" text,
	"ip_hash" text NOT NULL,
	"country_code" text,
	"region" text,
	"city" text,
	"user_agent_class" text NOT NULL,
	"referrer_host" text,
	"locale" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "informatics_students" ADD COLUMN "country_code" text;--> statement-breakpoint
ALTER TABLE "informatics_students" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "informatics_students" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "informatics_events" ADD CONSTRAINT "informatics_events_problem_id_informatics_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."informatics_problems"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "informatics_events" ADD CONSTRAINT "informatics_events_student_id_informatics_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."informatics_students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "informatics_events_created_idx" ON "informatics_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "informatics_events_kind_idx" ON "informatics_events" USING btree ("kind","created_at");--> statement-breakpoint
CREATE INDEX "informatics_events_problem_idx" ON "informatics_events" USING btree ("problem_id");