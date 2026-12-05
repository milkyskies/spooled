ALTER TABLE "plate_sliced_file" ADD COLUMN "plate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "plate_version" ADD COLUMN "model_hash" text;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "pinned_version_id" uuid;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ADD CONSTRAINT "plate_sliced_file_plate_version_id_plate_version_id_fkey" FOREIGN KEY ("plate_version_id") REFERENCES "plate_version"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_pinned_version_id_plate_version_id_fkey" FOREIGN KEY ("pinned_version_id") REFERENCES "plate_version"("id") ON DELETE SET NULL;--> statement-breakpoint
INSERT INTO "plate_version" ("id", "plate_id", "number")
SELECT gen_random_uuid(), "given"."plate_id", 1 FROM "plate_sliced_file" AS "given"
WHERE NOT EXISTS (SELECT 1 FROM "plate_version" AS "version" WHERE "version"."plate_id" = "given"."plate_id")
GROUP BY "given"."plate_id";--> statement-breakpoint
UPDATE "plate_sliced_file" AS "given" SET "plate_version_id" = COALESCE(
	(
		SELECT "version"."id" FROM "plate_version" AS "version"
		WHERE "version"."plate_id" = "given"."plate_id" AND "version"."created_at" <= "given"."stored_at"
		ORDER BY "version"."number" DESC
		LIMIT 1
	),
	(
		SELECT "version"."id" FROM "plate_version" AS "version"
		WHERE "version"."plate_id" = "given"."plate_id"
		ORDER BY "version"."number"
		LIMIT 1
	)
);
