-- AlterTable
ALTER TABLE "User" ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN     "onboarded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "role" TEXT,
ADD COLUMN     "simpleMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "textSize" TEXT NOT NULL DEFAULT 'normal';
