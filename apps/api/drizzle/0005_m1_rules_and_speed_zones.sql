CREATE TABLE "park_settings" (
	"settings_id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"sighting_expiry_minutes" smallint DEFAULT 45 NOT NULL,
	"out_of_turn_metres" smallint DEFAULT 200 NOT NULL,
	"points_per_rule_break" smallint DEFAULT 10 NOT NULL,
	"appeal_window_days" smallint DEFAULT 7 NOT NULL,
	"session_capacity" smallint DEFAULT 30 NOT NULL,
	CONSTRAINT "park_settings_one_row" CHECK ("park_settings"."settings_id" = 1),
	CONSTRAINT "park_settings_expiry_range" CHECK ("park_settings"."sighting_expiry_minutes" BETWEEN 10 AND 180),
	CONSTRAINT "park_settings_distance_range" CHECK ("park_settings"."out_of_turn_metres" BETWEEN 50 AND 1000),
	CONSTRAINT "park_settings_points_range" CHECK ("park_settings"."points_per_rule_break" BETWEEN 1 AND 50),
	CONSTRAINT "park_settings_appeal_range" CHECK ("park_settings"."appeal_window_days" BETWEEN 1 AND 30),
	CONSTRAINT "park_settings_capacity_range" CHECK ("park_settings"."session_capacity" BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "speed_zones" (
	"zone_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(40) NOT NULL,
	"speed_limit" smallint NOT NULL,
	CONSTRAINT "speed_zones_name_unique" UNIQUE("name"),
	CONSTRAINT "speed_zones_speed_limit_range" CHECK ("speed_zones"."speed_limit" BETWEEN 5 AND 80)
);
--> statement-breakpoint
ALTER TABLE "species_rules" DROP CONSTRAINT "species_rules_default_cap_positive";--> statement-breakpoint
ALTER TABLE "species_rules" DROP CONSTRAINT "species_rules_view_minutes_positive";--> statement-breakpoint
ALTER TABLE "road_segments" ADD COLUMN "zone_id" uuid;--> statement-breakpoint
ALTER TABLE "road_segments" ADD CONSTRAINT "road_segments_zone_id_speed_zones_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."speed_zones"("zone_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "species_rules" ADD CONSTRAINT "species_rules_default_cap_range" CHECK ("species_rules"."default_cap" BETWEEN 1 AND 10);--> statement-breakpoint
ALTER TABLE "species_rules" ADD CONSTRAINT "species_rules_view_minutes_range" CHECK ("species_rules"."view_minutes" BETWEEN 1 AND 30);--> statement-breakpoint
-- Added by hand: the one settings row (its values are the column defaults), one zone per name
-- already used by a road, with the lowest limit found there, and the link from road to zone.
INSERT INTO "park_settings" ("settings_id") VALUES (1);--> statement-breakpoint
INSERT INTO "speed_zones" ("name", "speed_limit") SELECT "zone", min("speed_limit") FROM "road_segments" GROUP BY "zone";--> statement-breakpoint
UPDATE "road_segments" SET "zone_id" = "speed_zones"."zone_id" FROM "speed_zones" WHERE "speed_zones"."name" = "road_segments"."zone";
