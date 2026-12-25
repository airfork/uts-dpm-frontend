-- Compare retained records by entry period. These flags cannot reconstruct decisions.
-- The May 27 boundary is a commit date. The later boundaries are exploratory.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '8s';
SET LOCAL lock_timeout = '1s';
SET LOCAL TIME ZONE 'America/New_York';

WITH entries AS (
  SELECT user_id, approved,
         CASE WHEN created_at < date '2023-05-27' THEN date '2023-01-01'
              WHEN created_at < date '2023-09-01' THEN date '2023-05-27'
              WHEN created_at < date '2024-04-01' THEN date '2023-09-01'
              ELSE date '2024-04-01' END AS period_start
  FROM public.user_dpms
  WHERE created_at >= date '2023-01-01' AND created_at < date '2025-01-01'
), shared AS (
  SELECT user_id FROM entries GROUP BY user_id
  HAVING bool_or(period_start = date '2023-01-01')
     AND bool_or(period_start = date '2024-04-01')
)
SELECT period_start, count(*) AS retained, count(*) FILTER (WHERE approved) AS marked_approved,
       count(DISTINCT s.user_id) AS shared_recipients_present,
       count(s.user_id) AS shared_entries,
       count(s.user_id) FILTER (WHERE approved) AS shared_marked_approved
FROM entries e LEFT JOIN shared s USING (user_id)
GROUP BY period_start ORDER BY period_start;
ROLLBACK;
