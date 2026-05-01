-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN "googleId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_googleId_key" ON "student_profiles"("googleId");
