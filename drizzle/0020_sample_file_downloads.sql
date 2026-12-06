CREATE TABLE "file_downloads" (
	"id" serial PRIMARY KEY NOT NULL,
	"file_id" text NOT NULL,
	"subject" text,
	"category" integer,
	"file_kind" text,
	"locale" text,
	"visitor_id" text,
	"ip_hash" text NOT NULL,
	"country_code" text,
	"region" text,
	"city" text,
	"user_agent_class" text NOT NULL,
	"referrer_host" text,
	"downloaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "file_downloads_file_idx" ON "file_downloads" USING btree ("file_id","downloaded_at");--> statement-breakpoint
CREATE INDEX "file_downloads_downloaded_at_idx" ON "file_downloads" USING btree ("downloaded_at");--> statement-breakpoint
CREATE INDEX "file_downloads_country_idx" ON "file_downloads" USING btree ("country_code");