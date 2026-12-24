ALTER TABLE "driver_profiles" ALTER COLUMN "licence_expiry" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_expiry_once_approved" CHECK ("driver_profiles"."licence_status" IN ('pending', 'rejected') OR "driver_profiles"."licence_expiry" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_unless_driver" CHECK ("users"."role" = 'driver' OR "users"."email" IS NOT NULL);