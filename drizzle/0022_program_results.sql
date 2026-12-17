CREATE TABLE "application_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"subject" text NOT NULL,
	"score" integer NOT NULL,
	"max_score" integer NOT NULL,
	"award" "award",
	"topics" jsonb NOT NULL,
	"certificate_code" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "application_results_application_id_unique" UNIQUE("application_id")
);
--> statement-breakpoint
CREATE TABLE "result_publications" (
	"edition_slug" text PRIMARY KEY NOT NULL,
	"published_at" timestamp DEFAULT now() NOT NULL,
	"published_by" text
);
--> statement-breakpoint
ALTER TABLE "application_results" ADD CONSTRAINT "application_results_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result_publications" ADD CONSTRAINT "result_publications_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;