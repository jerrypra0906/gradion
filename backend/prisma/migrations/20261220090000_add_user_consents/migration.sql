-- Consent records: registration terms and practice-video consent, with the
-- version, checkbox answers and time of each agreement, visible to admins.
CREATE TABLE "user_consents" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "items" JSONB,
    "language" TEXT,
    "source" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),

    CONSTRAINT "user_consents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_consents_user_id_kind_idx" ON "user_consents"("user_id", "kind");

ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep the history of the first practice-video consent (single "I agree").
-- It is an older version, so those parents are asked again under the new text.
INSERT INTO "user_consents" ("user_id", "kind", "version", "items", "source", "granted_at")
SELECT "id", 'practice_video', 'practice-video-2026-10-22', '{"agree": true}'::jsonb, 'migrated', "video_consent_at"
FROM "users" WHERE "video_consent_at" IS NOT NULL;

-- video_consent_at now mirrors a consent under the current text only.
UPDATE "users" SET "video_consent_at" = NULL WHERE "video_consent_at" IS NOT NULL;
