-- CodePath Stage 4B.11: PostgreSQL Shared Rate Limiter (auth_rate_limits)
-- Status: Pending explicit DDL/migration approval (not executed in Stage 4B.11).
CREATE TABLE IF NOT EXISTS "auth_rate_limits" (
	"rate_key" varchar(128) PRIMARY KEY NOT NULL,
	"scope" varchar(32) NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"window_reset_at" timestamp with time zone NOT NULL,
	"blocked_until" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_auth_rate_limits_scope" CHECK ("auth_rate_limits"."scope" IN ('login', 'forgot_password', 'resend_verification')),
	CONSTRAINT "chk_auth_rate_limits_attempts_positive" CHECK ("auth_rate_limits"."attempts" >= 1),
	CONSTRAINT "chk_auth_rate_limits_rate_key_format" CHECK ("auth_rate_limits"."rate_key" ~ '^(login|forgot_password|resend_verification):[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_auth_rate_limits_expires_at" ON "auth_rate_limits" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_auth_rate_limits_scope_expires_at" ON "auth_rate_limits" USING btree ("scope","expires_at");