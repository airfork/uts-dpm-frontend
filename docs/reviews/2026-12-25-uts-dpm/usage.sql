-- On-demand design review. Run with psql against the legacy PostgreSQL schema.
-- Returns only aggregate results. Never infer a person's decisions from current flags.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '8s';
SET LOCAL lock_timeout = '1s';
SET LOCAL TIME ZONE 'America/New_York';

SELECT current_setting('transaction_read_only') AS read_only,
       current_date AS eastern_day,
       pg_database_size(current_database()) AS database_bytes,
       pg_total_relation_size('public.user_dpms') AS dpm_bytes;

-- Approval and visibility are separate flags. "Ignored" has several causes.
-- Creation periods count surviving records, including records from deleted authors.
WITH periods AS (
  SELECT * FROM (VALUES
    ('last 30 days', now() - interval '30 days'),
    ('last 365 days', now() - interval '365 days'),
    ('all retained', '-infinity'::timestamptz)
  ) AS p(period, since)
)
SELECT p.period, count(d.user_dpm_id) AS retained,
       count(*) FILTER (WHERE d.approved AND d.ignored IS NOT TRUE) AS approved_visible,
       count(*) FILTER (WHERE d.approved AND d.ignored) AS approved_hidden,
       count(*) FILTER (WHERE d.approved IS NOT TRUE AND d.ignored) AS unapproved_ignored,
       count(*) FILTER (WHERE d.user_dpm_id IS NOT NULL AND d.approved IS NOT TRUE
                        AND d.ignored IS NOT TRUE) AS pending
FROM periods p LEFT JOIN public.user_dpms d ON d.created_at >= p.since
GROUP BY p.period, p.since ORDER BY p.since DESC;

SELECT extract(year FROM created_at) AS entry_year, count(*) AS retained,
       count(*) FILTER (WHERE approved) AS approved_including_hidden,
       count(*) FILTER (WHERE approved IS NOT TRUE AND ignored) AS unapproved_ignored,
       count(*) FILTER (WHERE approved IS NOT TRUE AND ignored IS NOT TRUE) AS pending
FROM public.user_dpms GROUP BY 1 ORDER BY 1;

-- Age of open work. Decision timestamps would be needed for turnaround time.
WITH q AS (
  SELECT now() - created_at AS age, user_id, count(*) OVER (PARTITION BY user_id) AS n
  FROM public.user_dpms WHERE approved IS NOT TRUE AND ignored IS NOT TRUE
)
SELECT count(*) AS pending, count(DISTINCT user_id) AS recipients,
       count(*) FILTER (WHERE n > 1) AS rows_with_other_pending_for_recipient,
       count(*) FILTER (WHERE age >= interval '30 days') AS at_least_30_days,
       count(*) FILTER (WHERE age >= interval '90 days') AS at_least_90_days,
       round(extract(epoch FROM percentile_cont(0.5) WITHIN GROUP (ORDER BY age))/86400) AS median_days,
       floor(extract(epoch FROM max(age))/86400) AS oldest_days
FROM q;

-- Current assignments are not a historical record of who made a decision.
WITH roster AS (
  SELECT u.id, u.managerid, r.name AS role_name
  FROM public.users u LEFT JOIN public.user_roles ur ON ur.user_id=u.id
  LEFT JOIN public.roles r USING (role_id)
)
SELECT count(*) AS accounts, count(*) FILTER (WHERE u.role_name='MANAGER') AS managers,
       count(*) FILTER (WHERE u.role_name='ADMIN') AS admins,
       count(*) FILTER (WHERE a.role_name='ADMIN') AS assigned_to_admins,
       count(*) FILTER (WHERE coalesce(a.role_name,'') NOT IN ('ADMIN','MANAGER')) AS missing_reviewer,
       count(DISTINCT a.id) FILTER (WHERE a.role_name IN ('ADMIN','MANAGER')) AS assigned_reviewers
FROM roster u LEFT JOIN roster a ON a.id=u.managerid;

-- Match the legacy personal history cutoff for every existing account.
WITH personal AS (
  SELECT u.id, u.points, count(d.user_dpm_id) AS visible
  FROM public.users u LEFT JOIN public.user_dpms d
    ON d.user_id=u.id AND d.approved AND d.ignored IS NOT TRUE
    AND d.created_at >= now() - interval '6 months'
  GROUP BY u.id,u.points
)
SELECT count(*) AS accounts, sum(visible) AS recent_rows,
       count(*) FILTER (WHERE visible=0) AS empty_history,
       count(*) FILTER (WHERE visible=0 AND points<>0) AS empty_with_balance
FROM personal;

-- Candidates only. A match can cover two different shift windows.
WITH candidates AS (
  SELECT count(*) AS n, count(DISTINCT (start_time,end_time)) AS windows
  FROM public.user_dpms
  WHERE created_at >= now() - interval '365 days' AND ignored IS NOT TRUE
  GROUP BY user_id,date,dpm_id,upper(trim(block)) HAVING count(*)>1
)
SELECT count(*) AS matching_groups, coalesce(sum(n),0) AS matching_records,
       count(*) FILTER (WHERE windows>1) AS groups_with_different_times
FROM candidates;

-- A marker records a batch attempt. It cannot prove all shifts succeeded.
SELECT count(*) AS retained_markers, count(DISTINCT submitted::date) AS days_with_marker
FROM public.auto_submissions;
ROLLBACK;
