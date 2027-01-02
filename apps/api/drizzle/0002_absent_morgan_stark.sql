CREATE TABLE "queue_entries" (
	"entry_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sighting_id" uuid NOT NULL,
	"booking_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"status" varchar(20) DEFAULT 'waiting' NOT NULL,
	"turn_start" timestamp with time zone,
	"turn_end" timestamp with time zone,
	"called_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"left_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_entries_position_positive" CHECK ("queue_entries"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "sightings" (
	"sighting_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"species_rule_id" uuid NOT NULL,
	"road_segment_id" uuid NOT NULL,
	"location" geometry(Point, 4326) NOT NULL,
	"zone" varchar(40) NOT NULL,
	"cap" smallint NOT NULL,
	"view_minutes" smallint NOT NULL,
	"sensitive" boolean DEFAULT false NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"mode" varchar(20) DEFAULT 'online' NOT NULL,
	"client_id" uuid,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "sightings_client_id_unique" UNIQUE("client_id"),
	CONSTRAINT "sightings_cap_positive" CHECK ("sightings"."cap" > 0),
	CONSTRAINT "sightings_view_minutes_positive" CHECK ("sightings"."view_minutes" > 0)
);
--> statement-breakpoint
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_sighting_id_sightings_sighting_id_fk" FOREIGN KEY ("sighting_id") REFERENCES "public"."sightings"("sighting_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_booking_id_session_bookings_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."session_bookings"("booking_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sightings" ADD CONSTRAINT "sightings_session_id_safari_sessions_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."safari_sessions"("session_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sightings" ADD CONSTRAINT "sightings_species_rule_id_species_rules_species_rule_id_fk" FOREIGN KEY ("species_rule_id") REFERENCES "public"."species_rules"("species_rule_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sightings" ADD CONSTRAINT "sightings_road_segment_id_road_segments_segment_id_fk" FOREIGN KEY ("road_segment_id") REFERENCES "public"."road_segments"("segment_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "queue_entries_sighting_position_uq" ON "queue_entries" USING btree ("sighting_id","position");--> statement-breakpoint
CREATE INDEX "queue_entries_booking_status_idx" ON "queue_entries" USING btree ("booking_id","status");--> statement-breakpoint
CREATE INDEX "sightings_location_gist" ON "sightings" USING gist ("location");--> statement-breakpoint
CREATE INDEX "sightings_status_zone_idx" ON "sightings" USING btree ("status","zone");--> statement-breakpoint
CREATE INDEX "sightings_session_idx" ON "sightings" USING btree ("session_id");