-- Storage objects to delete again later. A replaced practice video's file is
-- deleted at once, but a slow upload of it can still finish afterwards and
-- re-create the object; deleting the same key again a day later removes it.
CREATE TABLE "private_object_deletions" (
    "key" TEXT NOT NULL,
    "delete_after" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_object_deletions_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "private_object_deletions_delete_after_idx" ON "private_object_deletions"("delete_after");
