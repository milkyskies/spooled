CREATE TABLE "agent_write" (
	"id" uuid PRIMARY KEY,
	"actor" text NOT NULL,
	"tool" text NOT NULL,
	"subject_kind" text,
	"subject_ref" text,
	"at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_write_subject_check" CHECK (("subject_kind" is null) = ("subject_ref" is null)),
	CONSTRAINT "agent_write_subject_kind_check" CHECK ("subject_kind" in ('design', 'product', 'listing', 'order', 'spool', 'plate', 'printJob', 'task', 'filament', 'workshopItem', 'expense'))
);
--> statement-breakpoint
CREATE INDEX "agent_write_actor_at_idx" ON "agent_write" ("actor","at");--> statement-breakpoint
CREATE INDEX "agent_write_subject_idx" ON "agent_write" ("subject_kind","subject_ref","at");