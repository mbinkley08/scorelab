-- AlterEnum
ALTER TYPE "SubscriptionTier" ADD VALUE 'COACH';

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "sessionsPerMonth" INTEGER,
ADD COLUMN     "sessionsRemaining" INTEGER;
