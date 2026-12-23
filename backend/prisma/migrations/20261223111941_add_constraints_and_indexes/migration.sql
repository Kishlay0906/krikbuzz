BEGIN;

CREATE INDEX "deliveries_batter_idx"
ON "deliveries"("match_id", "cycle_id", "innings", "batter_id");

CREATE INDEX "predictions_leaderboard_idx"
ON "predictions"("match_id", "cycle_id", "user_id");

ALTER TABLE matches
  ADD CONSTRAINT matches_score_check CHECK (
    cycle_id >= 1
    AND last_seq >= 0
    AND innings IN (1, 2)
    AND overs_per_innings > 0
    AND runs >= 0
    AND wickets BETWEEN 0 AND 10
    AND legal_balls BETWEEN 0 AND 6 * overs_per_innings
    AND (target IS NULL OR target > 0)
  ),
  ADD CONSTRAINT matches_batters_check CHECK (
    striker_id <> non_striker_id
  );

ALTER TABLE players
  ADD CONSTRAINT players_order_check CHECK (
    batting_order > 0
  );

ALTER TABLE overs
  ADD CONSTRAINT overs_state_check CHECK (
    cycle_id >= 1
    AND innings IN (1, 2)
    AND over_number >= 1
    AND total_runs >= 0
    AND legal_balls BETWEEN 0 AND 6
    AND (status = 'closed') = (legal_balls = 6)
    AND (status <> 'open' OR (legal_balls = 0 AND total_runs = 0))
  );

ALTER TABLE deliveries
  ADD CONSTRAINT deliveries_values_check CHECK (
    seq >= 1
    AND bat_runs >= 0
    AND extras >= 0
    AND batter_id <> bowler_id
  ),
  ADD CONSTRAINT deliveries_extras_check CHECK (
    (extra_type = 'none' AND extras = 0 AND is_legal)
    OR
    (extra_type = 'wide' AND extras > 0 AND bat_runs = 0 AND NOT is_legal)
    OR
    (extra_type = 'noBall' AND extras > 0 AND NOT is_legal)
    OR
    (extra_type IN ('bye', 'legBye') AND extras > 0 AND bat_runs = 0 AND is_legal)
  );

ALTER TABLE predictions
  ADD CONSTRAINT predictions_points_check CHECK (
    points IS NULL OR points IN (0, 3, 10)
  );

ALTER TABLE chat_messages
  ADD CONSTRAINT chat_text_check CHECK (
    text ~ '[^[:space:]]'
  );

ALTER TABLE background_jobs
  ADD CONSTRAINT jobs_attempts_check CHECK (
    max_attempts > 0
    AND attempts BETWEEN 0 AND max_attempts
  );

COMMIT;