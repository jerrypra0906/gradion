-- What the AI learned by comparing its own video review with the clinician's
-- final one (accuracy, lesson, the child's readiness). NULL = not processed yet.
ALTER TABLE "aba_program_video_review_edits" ADD COLUMN "learning_json" JSONB;
ALTER TABLE "aba_program_video_review_edits" ADD COLUMN "learning_attempts" INTEGER NOT NULL DEFAULT 0;

-- Which reviewed videos the weekly program was based on, for the admin review page.
ALTER TABLE "child_aba_program_weeks" ADD COLUMN "video_evidence_json" JSONB;
