-- When the last step of filling a sample company was done. Its own step: 0005 had already reached local databases.
ALTER TABLE "sample_companies" ADD COLUMN "ready_at" timestamp with time zone;