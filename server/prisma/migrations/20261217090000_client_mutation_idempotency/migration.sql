CREATE TABLE "ClientMutation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "operation" VARCHAR(40) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "response" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientMutation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClientMutation_userId_key_key" ON "ClientMutation"("userId", "key");
CREATE INDEX "ClientMutation_createdAt_idx" ON "ClientMutation"("createdAt");

ALTER TABLE "ClientMutation"
ADD CONSTRAINT "ClientMutation_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
