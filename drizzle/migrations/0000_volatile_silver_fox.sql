CREATE TYPE "public"."accessory_rarity" AS ENUM('COMMON', 'RARE', 'EPIC', 'LEGENDARY');--> statement-breakpoint
CREATE TYPE "public"."accessory_slot" AS ENUM('head', 'eyewear', 'outfit', 'back', 'hand', 'skin');--> statement-breakpoint
CREATE TYPE "public"."animation_preference" AS ENUM('active', 'minimal', 'reduced');--> statement-breakpoint
CREATE TYPE "public"."badge_category" AS ENUM('progress', 'quiz', 'milestone');--> statement-breakpoint
CREATE TYPE "public"."block_type" AS ENUM('heading', 'paragraph', 'bullet_list', 'ordered_list', 'code', 'callout', 'summary', 'image', 'link');--> statement-breakpoint
CREATE TYPE "public"."capybara_expression" AS ENUM('idle', 'happy', 'coding', 'thinking', 'reading');--> statement-breakpoint
CREATE TYPE "public"."challenge_difficulty" AS ENUM('EASY', 'MEDIUM', 'HARD');--> statement-breakpoint
CREATE TYPE "public"."challenge_type" AS ENUM('MULTIPLE_CHOICE', 'TRUE_FALSE', 'PREDICT_OUTPUT', 'FILL_IN_BLANK', 'FIND_ERROR', 'CODING_CHALLENGE');--> statement-breakpoint
CREATE TYPE "public"."coin_source_type" AS ENUM('challenge', 'module', 'shop', 'admin', 'welcome', 'playground');--> statement-breakpoint
CREATE TYPE "public"."coin_transaction_type" AS ENUM('WELCOME_BONUS', 'EARN_QUIZ', 'EARN_MODULE', 'EARN_CHALLENGE', 'EARN_PLAYGROUND', 'BUY_ACCESSORY', 'ADMIN_ADJUST');--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."lesson_progress_status" AS ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('ACCEPTED', 'INCORRECT', 'ERROR');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('STUDENT', 'ADMIN', 'SUPER_ADMIN');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TABLE "accessory_catalog" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text NOT NULL,
	"category" varchar(64) NOT NULL,
	"slot" "accessory_slot" NOT NULL,
	"price" integer DEFAULT 0 NOT NULL,
	"asset_reference" varchar(128) NOT NULL,
	"rarity" "accessory_rarity" DEFAULT 'COMMON' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_acc_price_non_negative" CHECK ("accessory_catalog"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "achievement_badges" (
	"code" varchar(64) PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"icon" varchar(64) NOT NULL,
	"category" "badge_category" NOT NULL,
	"required_points" integer,
	"required_lessons" integer
);
--> statement-breakpoint
CREATE TABLE "admin_invitations" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"role" "user_role" DEFAULT 'ADMIN' NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"status" "invitation_status" DEFAULT 'PENDING' NOT NULL,
	"invited_by_user_id" varchar(64),
	"invited_by_name" varchar(255),
	"invited_by_email" varchar(255),
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64),
	"user_email" varchar(255),
	"actor_id" varchar(64),
	"actor_email" varchar(255),
	"target_email" varchar(255),
	"action" varchar(100) NOT NULL,
	"details" jsonb NOT NULL,
	"ip" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "capybara_profiles" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"name" varchar(100) DEFAULT 'Rara' NOT NULL,
	"appearance_settings" jsonb NOT NULL,
	"default_expression" "capybara_expression" DEFAULT 'idle' NOT NULL,
	"animation_preference" "animation_preference" DEFAULT 'active' NOT NULL,
	"level" integer DEFAULT 1,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "capybara_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_answers" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"challenge_id" varchar(64) NOT NULL,
	"correct_answer" text NOT NULL,
	"explanation" text,
	"evaluation_config" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_answers_challenge_id_unique" UNIQUE("challenge_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_options" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"challenge_id" varchar(64) NOT NULL,
	"option_text" text NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"lesson_id" varchar(64),
	"module_id" varchar(64),
	"title" varchar(255) NOT NULL,
	"instructions" text NOT NULL,
	"type" "challenge_type" NOT NULL,
	"starter_code" text,
	"difficulty" "challenge_difficulty" DEFAULT 'EASY' NOT NULL,
	"points" integer DEFAULT 10 NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_transactions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"transaction_type" "coin_transaction_type" NOT NULL,
	"amount" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"source_type" "coin_source_type" NOT NULL,
	"source_id" varchar(100) NOT NULL,
	"description" text NOT NULL,
	"idempotency_key" varchar(150),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coin_transactions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "chk_coin_tx_balance_after_non_negative" CHECK ("coin_transactions"."balance_after" >= 0)
);
--> statement-breakpoint
CREATE TABLE "coin_wallets" (
	"user_id" varchar(64) PRIMARY KEY NOT NULL,
	"balance" integer DEFAULT 50 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_coin_wallet_balance_non_negative" CHECK ("coin_wallets"."balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "email_verification_tokens" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"user_email" varchar(255) NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_verification_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "equipped_accessories" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"slot" "accessory_slot" NOT NULL,
	"accessory_id" varchar(64) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_paths" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(128) NOT NULL,
	"description" text NOT NULL,
	"language" varchar(64) NOT NULL,
	"level" varchar(64) NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"status" "content_status" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_paths_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "lesson_blocks" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"lesson_id" varchar(64) NOT NULL,
	"type" "block_type" NOT NULL,
	"content" jsonb NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"lesson_id" varchar(64) NOT NULL,
	"status" "lesson_progress_status" DEFAULT 'NOT_STARTED' NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"module_id" varchar(64) NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(128) NOT NULL,
	"summary" text NOT NULL,
	"objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"estimated_minutes" integer DEFAULT 10 NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"status" "content_status" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "modules" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"learning_path_id" varchar(64) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"order_index" integer DEFAULT 1 NOT NULL,
	"status" "content_status" DEFAULT 'DRAFT' NOT NULL,
	"passing_score" integer DEFAULT 70,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"user_email" varchar(255) NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "playground_drafts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"draft_key" varchar(128) NOT NULL,
	"code" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "playground_progress" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"challenge_id" varchar(64) NOT NULL,
	"code" text NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"module_id" varchar(64) NOT NULL,
	"total_questions" integer NOT NULL,
	"correct_answers_count" integer NOT NULL,
	"score_percentage" numeric(5, 2) NOT NULL,
	"passed" boolean NOT NULL,
	"answers" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reward_configs" (
	"id" varchar(32) PRIMARY KEY DEFAULT 'default' NOT NULL,
	"quiz_correct_first_time" integer DEFAULT 5 NOT NULL,
	"module_completion_bonus" integer DEFAULT 20 NOT NULL,
	"coding_challenge_bonus" integer DEFAULT 10 NOT NULL,
	"welcome_bonus" integer DEFAULT 50 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"challenge_id" varchar(64) NOT NULL,
	"answer" text NOT NULL,
	"status" "submission_status" NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"feedback" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_accessories" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"accessory_id" varchar(64) NOT NULL,
	"purchased_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_badges" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"badge_code" varchar(64) NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"role" "user_role" DEFAULT 'STUDENT' NOT NULL,
	"status" "user_status" DEFAULT 'ACTIVE' NOT NULL,
	"avatar_url" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capybara_profiles" ADD CONSTRAINT "capybara_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_answers" ADD CONSTRAINT "challenge_answers_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_options" ADD CONSTRAINT "challenge_options_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_wallets" ADD CONSTRAINT "coin_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipped_accessories" ADD CONSTRAINT "equipped_accessories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipped_accessories" ADD CONSTRAINT "equipped_accessories_accessory_id_accessory_catalog_id_fk" FOREIGN KEY ("accessory_id") REFERENCES "public"."accessory_catalog"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modules" ADD CONSTRAINT "modules_learning_path_id_learning_paths_id_fk" FOREIGN KEY ("learning_path_id") REFERENCES "public"."learning_paths"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playground_drafts" ADD CONSTRAINT "playground_drafts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playground_progress" ADD CONSTRAINT "playground_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accessories" ADD CONSTRAINT "user_accessories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_accessories" ADD CONSTRAINT "user_accessories_accessory_id_accessory_catalog_id_fk" FOREIGN KEY ("accessory_id") REFERENCES "public"."accessory_catalog"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_badge_code_achievement_badges_code_fk" FOREIGN KEY ("badge_code") REFERENCES "public"."achievement_badges"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_acc_slot" ON "accessory_catalog" USING btree ("slot");--> statement-breakpoint
CREATE INDEX "idx_inv_status" ON "admin_invitations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_audit_user_id" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_audit_action" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_audit_created_at" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_ch_opt_challenge_id" ON "challenge_options" USING btree ("challenge_id");--> statement-breakpoint
CREATE INDEX "idx_ch_lesson_id" ON "challenges" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "idx_ch_module_id" ON "challenges" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_ch_order" ON "challenges" USING btree ("order_index");--> statement-breakpoint
CREATE INDEX "idx_ctx_user_id" ON "coin_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_ctx_created_at" ON "coin_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_evt_user_id" ON "email_verification_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_equipped_slot" ON "equipped_accessories" USING btree ("user_id","slot");--> statement-breakpoint
CREATE INDEX "idx_eq_user_id" ON "equipped_accessories" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_lp_order" ON "learning_paths" USING btree ("order_index");--> statement-breakpoint
CREATE INDEX "idx_blocks_lesson_id" ON "lesson_blocks" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "idx_blocks_order" ON "lesson_blocks" USING btree ("order_index");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_lesson_progress" ON "lesson_progress" USING btree ("user_id","lesson_id");--> statement-breakpoint
CREATE INDEX "idx_lp_user_id" ON "lesson_progress" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_lp_lesson_id" ON "lesson_progress" USING btree ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_module_slug" ON "lessons" USING btree ("module_id","slug");--> statement-breakpoint
CREATE INDEX "idx_lessons_module_id" ON "lessons" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_lessons_order" ON "lessons" USING btree ("order_index");--> statement-breakpoint
CREATE INDEX "idx_modules_path_id" ON "modules" USING btree ("learning_path_id");--> statement-breakpoint
CREATE INDEX "idx_modules_order" ON "modules" USING btree ("order_index");--> statement-breakpoint
CREATE INDEX "idx_prt_user_id" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_draft_key" ON "playground_drafts" USING btree ("user_id","draft_key");--> statement-breakpoint
CREATE INDEX "idx_pg_drafts_user" ON "playground_drafts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_pg_challenge" ON "playground_progress" USING btree ("user_id","challenge_id");--> statement-breakpoint
CREATE INDEX "idx_pg_prog_user" ON "playground_progress" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_qa_user_module" ON "quiz_attempts" USING btree ("user_id","module_id");--> statement-breakpoint
CREATE INDEX "idx_qa_created_at" ON "quiz_attempts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_sub_user_challenge" ON "submissions" USING btree ("user_id","challenge_id");--> statement-breakpoint
CREATE INDEX "idx_sub_submitted_at" ON "submissions" USING btree ("submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_accessory" ON "user_accessories" USING btree ("user_id","accessory_id");--> statement-breakpoint
CREATE INDEX "idx_uacc_user_id" ON "user_accessories" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_badge" ON "user_badges" USING btree ("user_id","badge_code");--> statement-breakpoint
CREATE INDEX "idx_ub_user_id" ON "user_badges" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_lower_email" ON "users" USING btree (LOWER(TRIM("email")));--> statement-breakpoint
CREATE INDEX "idx_users_role" ON "users" USING btree ("role");