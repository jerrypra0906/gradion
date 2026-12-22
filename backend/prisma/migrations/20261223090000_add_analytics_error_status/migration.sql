-- Triage status per error group (fingerprint). No row means the group is open.
-- 'closed' = fixed; it reopens if the same error happens again after closed_at.
-- 'ignored' = expected / not a bug; it stays ignored when it recurs.
CREATE TABLE "analytics_error_status" (
    "fingerprint" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "note" TEXT,
    "closed_at" TIMESTAMP(3),
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_error_status_pkey" PRIMARY KEY ("fingerprint")
);

CREATE INDEX "analytics_error_status_status_idx" ON "analytics_error_status"("status");
