-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "createdByStoreId" TEXT,
ADD COLUMN     "curated" BOOLEAN NOT NULL DEFAULT true;
