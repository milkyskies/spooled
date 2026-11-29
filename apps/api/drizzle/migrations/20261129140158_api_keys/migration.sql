CREATE TABLE "api_key" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL UNIQUE,
	"key_hash" text NOT NULL UNIQUE,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
