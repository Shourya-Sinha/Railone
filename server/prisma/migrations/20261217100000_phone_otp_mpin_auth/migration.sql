ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "mpinHash" TEXT;

-- Phone numbers become the unique sign-in identifier for verified phone accounts.
-- Stop with a clear message instead of silently changing any existing profile data if
-- historical non-unique phone numbers are present. Resolve those records before retrying.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "phone" IS NOT NULL
    GROUP BY "phone"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot make User.phone unique: duplicate non-null phone numbers exist. Resolve duplicate profile numbers and retry the migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
