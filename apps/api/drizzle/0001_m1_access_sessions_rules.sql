CREATE TYPE "public"."booking_status" AS ENUM('booked', 'cancelled', 'completed');--> statement-breakpoint
CREATE TYPE "public"."licence_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."operator_status" AS ENUM('pending', 'active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."session_slot" AS ENUM('morning', 'afternoon');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('open', 'closed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('driver', 'visitor', 'admin');--> statement-breakpoint
CREATE TABLE "driver_profiles" (
	"driver_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"operator_id" uuid,
	"licence_no" varchar(40) NOT NULL,
	"licence_status" "licence_status" DEFAULT 'pending' NOT NULL,
	"licence_expiry" date NOT NULL,
	"verified_by" uuid,
	"verified_at" timestamp with time zone,
	"conduct_score" numeric(5, 2) DEFAULT '100' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "driver_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "driver_profiles_licence_no_unique" UNIQUE("licence_no"),
	CONSTRAINT "driver_profiles_conduct_score_range" CHECK ("driver_profiles"."conduct_score" BETWEEN 0 AND 100),
	CONSTRAINT "driver_profiles_decision_recorded" CHECK ("driver_profiles"."licence_status" = 'pending' OR ("driver_profiles"."verified_by" IS NOT NULL AND "driver_profiles"."verified_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "operators" (
	"operator_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"permit_no" varchar(40) NOT NULL,
	"status" "operator_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operators_permit_no_unique" UNIQUE("permit_no")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"user_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" "user_role" NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"email" varchar(254) NOT NULL,
	"phone" varchar(20),
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_phone_unique" UNIQUE("phone"),
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"vehicle_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operator_id" uuid NOT NULL,
	"reg_no" varchar(20) NOT NULL,
	"permit_no" varchar(40) NOT NULL,
	"seats" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_reg_no_unique" UNIQUE("reg_no"),
	CONSTRAINT "vehicles_seats_range" CHECK ("vehicles"."seats" BETWEEN 1 AND 12)
);
--> statement-breakpoint
CREATE TABLE "safari_sessions" (
	"session_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"slot" "session_slot" NOT NULL,
	"block" varchar(40) NOT NULL,
	"capacity" smallint NOT NULL,
	"status" "session_status" DEFAULT 'open' NOT NULL,
	CONSTRAINT "safari_sessions_date_slot_block_key" UNIQUE("date","slot","block"),
	CONSTRAINT "safari_sessions_capacity_positive" CHECK ("safari_sessions"."capacity" > 0)
);
--> statement-breakpoint
CREATE TABLE "session_bookings" (
	"booking_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"status" "booking_status" DEFAULT 'booked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "road_segments" (
	"segment_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"geom" geometry(LineString, 4326) NOT NULL,
	"zone" varchar(40) NOT NULL,
	"speed_limit" smallint NOT NULL,
	CONSTRAINT "road_segments_speed_limit_range" CHECK ("road_segments"."speed_limit" BETWEEN 5 AND 80)
);
--> statement-breakpoint
CREATE TABLE "species_rules" (
	"species_rule_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"species" varchar(60) NOT NULL,
	"default_cap" smallint NOT NULL,
	"view_minutes" smallint NOT NULL,
	"sensitive" boolean DEFAULT false NOT NULL,
	CONSTRAINT "species_rules_species_unique" UNIQUE("species"),
	CONSTRAINT "species_rules_default_cap_positive" CHECK ("species_rules"."default_cap" > 0),
	CONSTRAINT "species_rules_view_minutes_positive" CHECK ("species_rules"."view_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"log_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_id" uuid,
	"action" varchar(60) NOT NULL,
	"target_table" varchar(60) NOT NULL,
	"target_id" uuid,
	"old_value" jsonb,
	"new_value" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_operator_id_operators_operator_id_fk" FOREIGN KEY ("operator_id") REFERENCES "public"."operators"("operator_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_verified_by_users_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operators" ADD CONSTRAINT "operators_owner_user_id_users_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_operator_id_operators_operator_id_fk" FOREIGN KEY ("operator_id") REFERENCES "public"."operators"("operator_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_bookings" ADD CONSTRAINT "session_bookings_session_id_safari_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."safari_sessions"("session_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_bookings" ADD CONSTRAINT "session_bookings_driver_id_driver_profiles_driver_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("driver_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_bookings" ADD CONSTRAINT "session_bookings_vehicle_id_vehicles_vehicle_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("vehicle_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "driver_profiles_operator_id_idx" ON "driver_profiles" USING btree ("operator_id");--> statement-breakpoint
CREATE INDEX "operators_owner_user_id_idx" ON "operators" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "vehicles_operator_id_idx" ON "vehicles" USING btree ("operator_id");--> statement-breakpoint
CREATE INDEX "session_bookings_driver_id_idx" ON "session_bookings" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "session_bookings_vehicle_id_idx" ON "session_bookings" USING btree ("vehicle_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_bookings_one_active_per_driver" ON "session_bookings" USING btree ("session_id","driver_id") WHERE status <> 'cancelled';--> statement-breakpoint
CREATE UNIQUE INDEX "session_bookings_one_active_per_vehicle" ON "session_bookings" USING btree ("session_id","vehicle_id") WHERE status <> 'cancelled';--> statement-breakpoint
CREATE INDEX "road_segments_geom_gist" ON "road_segments" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_logs_target_idx" ON "audit_logs" USING btree ("target_table","target_id");