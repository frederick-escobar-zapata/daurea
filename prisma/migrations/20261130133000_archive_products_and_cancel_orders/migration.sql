CREATE TYPE "RefundStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'REFUNDED');

ALTER TABLE "Product"
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Order"
  ADD COLUMN "cancellationReason" TEXT,
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "cancelledBy" TEXT,
  ADD COLUMN "refundStatus" "RefundStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "refundCompletedAt" TIMESTAMP(3),
  ADD COLUMN "refundCompletedBy" TEXT;
