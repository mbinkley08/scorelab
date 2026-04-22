-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "pendingSessionsPerMonth" INTEGER,
ADD COLUMN     "pendingTier" "SubscriptionTier";
