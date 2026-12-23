-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('scheduled', 'live', 'completed');

-- CreateEnum
CREATE TYPE "TeamSide" AS ENUM ('home', 'away');

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "home_team" TEXT NOT NULL,
    "away_team" TEXT NOT NULL,
    "overs_per_innings" INTEGER NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'scheduled',
    "cycle_id" INTEGER NOT NULL DEFAULT 1,
    "last_seq" INTEGER NOT NULL DEFAULT 0,
    "innings" INTEGER NOT NULL DEFAULT 1,
    "batting_side" "TeamSide" NOT NULL DEFAULT 'home',
    "runs" INTEGER NOT NULL DEFAULT 0,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "legal_balls" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER,
    "striker_id" UUID,
    "non_striker_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "players" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "match_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "side" "TeamSide" NOT NULL,
    "batting_order" INTEGER NOT NULL,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "players_match_id_id_key" ON "players"("match_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "players_match_id_side_batting_order_key" ON "players"("match_id", "side", "batting_order");

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_id_striker_id_fkey" FOREIGN KEY ("id", "striker_id") REFERENCES "players"("match_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_id_non_striker_id_fkey" FOREIGN KEY ("id", "non_striker_id") REFERENCES "players"("match_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
