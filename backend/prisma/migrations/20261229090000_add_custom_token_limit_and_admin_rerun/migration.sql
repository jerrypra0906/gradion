-- Admin-set monthly AI token limit for one user. NULL = follow the plan's limit.
ALTER TABLE "ai_token_wallets" ADD COLUMN "custom_token_limit" INTEGER;

-- Set when an admin asks for the AI to (re)analyze a video: the family is not
-- charged for it and their token quota does not block it.
ALTER TABLE "aba_program_videos" ADD COLUMN "admin_rerun" BOOLEAN NOT NULL DEFAULT false;
