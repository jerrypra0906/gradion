-- Role access page: only admin overrides are stored; defaults live in code
-- (backend/src/services/pageAccess.service.ts).
CREATE TABLE "role_page_access" (
    "id" SERIAL NOT NULL,
    "role" "Role" NOT NULL,
    "page_key" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_page_access_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "role_page_access_role_page_key_key" ON "role_page_access"("role", "page_key");
