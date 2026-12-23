ALTER TABLE "road_segments" DROP CONSTRAINT "road_segments_speed_limit_range";--> statement-breakpoint
ALTER TABLE "road_segments" ALTER COLUMN "zone_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "road_segments_zone_id_idx" ON "road_segments" USING btree ("zone_id");--> statement-breakpoint
ALTER TABLE "road_segments" DROP COLUMN "zone";--> statement-breakpoint
ALTER TABLE "road_segments" DROP COLUMN "speed_limit";