-- AlterTable
ALTER TABLE "User" ADD COLUMN "fridgeAmDate" TEXT,
ADD COLUMN "fridgePmDate" TEXT;

-- CreateTable
CREATE TABLE "FridgeItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🍎',
    "qty" TEXT,
    "addedOn" TEXT NOT NULL,
    "eatBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'fresh',
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FridgeItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FridgeItem_userId_status_eatBy_idx" ON "FridgeItem"("userId", "status", "eatBy");

-- AddForeignKey
ALTER TABLE "FridgeItem" ADD CONSTRAINT "FridgeItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
