ALTER TABLE "applications" ADD COLUMN "invoice_number" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "invoice" jsonb;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_invoice_number_unique" UNIQUE("invoice_number");