CREATE TYPE "public"."rep_payment_method" AS ENUM('card', 'bank');--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "method" "rep_payment_method" DEFAULT 'card' NOT NULL;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "bank_reference" text;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "confirmed_by" text;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "invoice_number" text;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "invoice" jsonb;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD COLUMN "receipt_sent_at" timestamp;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "billing_name" text;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "billing_address" text;--> statement-breakpoint
ALTER TABLE "representatives" ADD COLUMN "billing_reg_no" text;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD CONSTRAINT "rep_payments_confirmed_by_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rep_payments" ADD CONSTRAINT "rep_payments_invoice_number_unique" UNIQUE("invoice_number");