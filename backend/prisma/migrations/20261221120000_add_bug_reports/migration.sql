-- Bug reports submitted by users from the floating bug button.
CREATE TABLE "bug_reports" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "role" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "path" TEXT,
    "page_url" TEXT,
    "session_id" TEXT,
    "device" TEXT,
    "context" JSONB,
    "screenshot_key" TEXT,
    "screenshot_backend" TEXT,
    "screenshot_size" INTEGER,
    "screenshot_deleted_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'new',
    "admin_note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bug_reports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bug_reports_created_at_idx" ON "bug_reports"("created_at");
CREATE INDEX "bug_reports_status_idx" ON "bug_reports"("status");
CREATE INDEX "bug_reports_user_id_idx" ON "bug_reports"("user_id");

ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
