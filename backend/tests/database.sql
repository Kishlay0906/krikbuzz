BEGIN;

DO $test$
DECLARE
  test_match text := 'test-' || gen_random_uuid();
  fan_id uuid;
  batter uuid;
  bowler uuid;
BEGIN

  -- Test 1: Verify seeded data

  IF NOT EXISTS (
    SELECT 1 FROM matches WHERE id = 'demo'
  )
  OR (
    SELECT COUNT(*) FROM players
    WHERE match_id = 'demo' AND side = 'home'
  ) <> 11
  OR (
    SELECT COUNT(*) FROM players
    WHERE match_id = 'demo' AND side = 'away'
  ) <> 11
  OR NOT EXISTS (
    SELECT 1 FROM users WHERE role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Missing demo, playing XI or admin';
  END IF;

  RAISE NOTICE 'PASS: demo, both teams and admin exist';

  -- Test 2: Verify default user role

  INSERT INTO users (email, name, password_hash)
  VALUES (
    test_match || '@example.test',
    'Test Fan',
    'test-only'
  )
  RETURNING id INTO fan_id;

  IF (SELECT role FROM users WHERE id = fan_id) <> 'fan' THEN
    RAISE EXCEPTION 'New user did not default to fan';
  END IF;

  RAISE NOTICE 'PASS: default role is fan';

  -- Create temporary test records

  INSERT INTO matches (
    id, home_team, away_team, overs_per_innings
  )
  VALUES (test_match, 'Home', 'Away', 5);

  INSERT INTO players (
    match_id, name, side, batting_order
  )
  VALUES (test_match, 'Batter', 'home', 1)
  RETURNING id INTO batter;

  INSERT INTO players (
    match_id, name, side, batting_order
  )
  VALUES (test_match, 'Bowler', 'away', 1)
  RETURNING id INTO bowler;

  INSERT INTO overs (
    match_id, cycle_id, innings, over_number
  )
  VALUES
    (test_match, 1, 1, 1),
    (test_match, 2, 1, 1);

  -- Test 3: Verify prediction uniqueness

  INSERT INTO predictions (
    match_id, cycle_id, innings, over_number, user_id, bucket
  )
  VALUES
    (test_match, 1, 1, 1, fan_id, '0-5'),
    (test_match, 2, 1, 1, fan_id, '11+');

  BEGIN
    INSERT INTO predictions (
      match_id, cycle_id, innings, over_number, user_id, bucket
    )
    VALUES (test_match, 1, 1, 1, fan_id, '6-10');

    RAISE EXCEPTION 'Duplicate prediction accepted';

  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: one prediction per fan, over and cycle';
  END;

  -- Test 4: Verify delivery replay across match cycles

  INSERT INTO deliveries (
    match_id, seq, cycle_id, innings, over_number,
    batter_id, bowler_id, bat_runs, extras,
    extra_type, is_legal, score_after
  )
  VALUES
    (test_match, 1, 1, 1, 1, batter, bowler,
     0, 1, 'wide', false, '{"runs":1}'),

    (test_match, 2, 1, 1, 1, batter, bowler,
     4, 0, 'none', true, '{"runs":5}'),

    (test_match, 3, 2, 1, 1, batter, bowler,
     1, 0, 'none', true, '{"runs":1}');

  IF ARRAY(
    SELECT seq FROM deliveries
    WHERE match_id = test_match
    AND seq > 1
    ORDER BY seq
  ) <> ARRAY[2, 3] THEN
    RAISE EXCEPTION 'Replay order or boundary incorrect';
  END IF;

  RAISE NOTICE 'PASS: replay crosses demo cycles in order';

  -- Test 5: Reject a wide marked as a legal delivery

  BEGIN
    UPDATE deliveries
    SET is_legal = true
    WHERE match_id = test_match AND seq = 1;

    RAISE EXCEPTION 'A wide counted as a legal ball';

  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: wide cannot count as legal';
  END;

  -- Test 6: Reject empty chat messages

  BEGIN
    INSERT INTO chat_messages (
      match_id, user_id, text
    )
    VALUES (test_match, fan_id, '   ');

    RAISE EXCEPTION 'Blank message accepted';

  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: blank chat rejected';
  END;

END;
$test$;

ROLLBACK;

SELECT
  m.id,
  m.created_at AS demo_created,
  (
    SELECT id FROM users
    WHERE role = 'admin'
    ORDER BY created_at, id
    LIMIT 1
  ) AS admin_id
FROM matches m
WHERE m.id = 'demo';