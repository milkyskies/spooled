ALTER TABLE "filament" ADD COLUMN "product_line" text;--> statement-breakpoint
UPDATE "filament" SET "product_line" = "key";--> statement-breakpoint
ALTER TABLE "filament" ALTER COLUMN "product_line" SET NOT NULL;
