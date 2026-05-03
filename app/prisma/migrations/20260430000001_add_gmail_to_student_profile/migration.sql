ALTER TABLE "student_profiles" ADD COLUMN "gmail" TEXT;
CREATE UNIQUE INDEX "student_profiles_gmail_key" ON "student_profiles"("gmail");
