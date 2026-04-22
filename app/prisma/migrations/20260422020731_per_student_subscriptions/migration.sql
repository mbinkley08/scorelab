/*
  Warnings:

  - You are about to drop the column `userId` on the `subscriptions` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[studentProfileId]` on the table `subscriptions` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `studentProfileId` to the `subscriptions` table without a default value. This is not possible if the table is not empty.

*/
-- Clear test data so the NOT NULL column add can proceed
DELETE FROM "subscriptions";

-- DropForeignKey
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_userId_fkey";

-- DropIndex
DROP INDEX "subscriptions_userId_idx";

-- AlterTable
ALTER TABLE "subscriptions" DROP COLUMN "userId",
ADD COLUMN     "studentProfileId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_studentProfileId_key" ON "subscriptions"("studentProfileId");

-- CreateIndex
CREATE INDEX "subscriptions_studentProfileId_idx" ON "subscriptions"("studentProfileId");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
