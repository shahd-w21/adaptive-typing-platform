-- Additive certificate policy, consented display identity, revocation metadata,
-- and privacy-safe deleted-account tombstone fields for BE-20 (SYS-9, SYS-37, SYS-38).

ALTER TABLE "Certificate"
  ALTER COLUMN "userId" DROP NOT NULL,
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "publicConsent" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "durationSeconds" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN "policy" JSONB,
  ADD COLUMN "revokedAt" TIMESTAMP(3),
  ADD COLUMN "revokedReason" TEXT,
  ADD COLUMN "isAccountDeleted" BOOLEAN NOT NULL DEFAULT false;

-- Replace user cascade deletion with SET NULL so account removal erases identity
-- while allowing a retained unguessable verification code to report 'unavailable'.
ALTER TABLE "Certificate" DROP CONSTRAINT "Certificate_userId_fkey";

ALTER TABLE "Certificate"
  ADD CONSTRAINT "Certificate_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Certificate_userId_issuedAt_idx" ON "Certificate"("userId", "issuedAt");
