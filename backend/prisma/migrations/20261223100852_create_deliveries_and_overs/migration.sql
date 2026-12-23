-- CreateEnum
CREATE TYPE "OverStatus" AS ENUM ('open', 'started', 'closed', 'voided');

-- CreateEnum
CREATE TYPE "ExtraType" AS ENUM ('none', 'wide', 'noBall', 'bye', 'legBye');

-- CreateTable
CREATE TABLE "overs" (
    "match_id" TEXT NOT NULL,
    "cycle_id" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "over_number" INTEGER NOT NULL,
    "status" "OverStatus" NOT NULL DEFAULT 'open',
    "total_runs" INTEGER NOT NULL DEFAULT 0,
    "legal_balls" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "overs_pkey" PRIMARY KEY ("match_id","cycle_id","innings","over_number")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "match_id" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "cycle_id" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "over_number" INTEGER NOT NULL,
    "batter_id" UUID NOT NULL,
    "bowler_id" UUID NOT NULL,
    "bat_runs" INTEGER NOT NULL,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "extra_type" "ExtraType" NOT NULL DEFAULT 'none',
    "is_legal" BOOLEAN NOT NULL,
    "wicket" BOOLEAN NOT NULL DEFAULT false,
    "score_after" JSONB NOT NULL,
    "commentary" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("match_id","seq")
);

-- CreateIndex
CREATE INDEX "deliveries_match_id_cycle_id_innings_over_number_seq_idx" ON "deliveries"("match_id", "cycle_id", "innings", "over_number", "seq");

-- AddForeignKey
ALTER TABLE "overs" ADD CONSTRAINT "overs_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_match_id_cycle_id_innings_over_number_fkey" FOREIGN KEY ("match_id", "cycle_id", "innings", "over_number") REFERENCES "overs"("match_id", "cycle_id", "innings", "over_number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_match_id_batter_id_fkey" FOREIGN KEY ("match_id", "batter_id") REFERENCES "players"("match_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_match_id_bowler_id_fkey" FOREIGN KEY ("match_id", "bowler_id") REFERENCES "players"("match_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;
