CREATE TABLE "design_render" (
	"id" uuid PRIMARY KEY,
	"design_id" uuid NOT NULL,
	"caption" text,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL,
	"byte_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_render_content_type_check" CHECK ("content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE INDEX "design_render_design_id_created_at_idx" ON "design_render" ("design_id","created_at");--> statement-breakpoint
ALTER TABLE "design_render" ADD CONSTRAINT "design_render_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id") ON DELETE CASCADE;