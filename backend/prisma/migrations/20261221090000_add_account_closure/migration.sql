-- Account closure: closing blocks sign-in and deletes every practice video.
ALTER TABLE "users" ADD COLUMN "closed_at" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "closed_by" INTEGER;
