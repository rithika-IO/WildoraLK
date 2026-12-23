ALTER TABLE "vehicles" ALTER COLUMN "operator_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD COLUMN "submitted_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
-- Added by hand: drivers who applied before this column existed keep their real place in the queue.
UPDATE "driver_profiles" SET "submitted_at" = "created_at" WHERE "submitted_at" <> "created_at";--> statement-breakpoint
CREATE INDEX "driver_profiles_status_submitted_idx" ON "driver_profiles" USING btree ("licence_status","submitted_at");--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_permit_no_unique" UNIQUE("permit_no");