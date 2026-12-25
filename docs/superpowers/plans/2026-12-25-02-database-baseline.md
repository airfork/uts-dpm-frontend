# 02 · Database baseline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the current SQL bootstrap and capture the outcomes a populated upgrade must preserve.

**Architecture:** Use a fresh PostgreSQL container for the actual SQL files. Exercise the current service in the existing Spring test harness separately because its Hibernate `create-drop` schema bypasses `db_scripts/init.sql`.

**Tech Stack:** Backend main `35e9444`, Java 21, Kotlin 2.3, Maven wrapper, JUnit, Testcontainers 1.21.4 and PostgreSQL 16.

---

Completed locally. See [verification results and deviations](redesign-progress.md#1--foundation-work).

Run after milestone 0 of the [redesign plan](2026-12-25-redesign-implementation.md), before any migration. Compare [balance policy](../../WORKFLOWS.md#balances-and-history) and [scenario 2](../../HANDOFF.md#2-a-balance-survives-administrative-changes). All commands below are planned from the **backend** worktree root. Only test files change. Do not start Compose, use a personal database, copy a production dump or send mail.

## Task 1 · Exercise the SQL path

Create `src/test/kotlin/com/tunjicus/utsdpm/LegacySqlBaselineTest.kt` and `src/test/resources/legacy/records.sql`. Keep `db_scripts/init.sql` and its include targets unchanged. The bootstrap uses absolute psql includes, so reproduce the container paths and fail on the first SQL error.

- [x] Verify Java 21 and a reachable local Docker engine with `./mvnw --version` and `docker info --format '{{.ServerVersion}}'`. Use an isolated test environment with the existing dependencies and image available.
- [x] Freeze the legacy bootstrap under test resources once. Extract the pinned init file and its includes, excluding the old account seed. Give the three accounts synthetic identities and unusable passwords. Check that the target directory is new. Leave it frozen when the application SQL changes.

```sh
base=35e94444415c8fb1f2fe78fc121c2680171ed229
dest=src/test/resources/legacy/35e9444
mkdir -p src/test/resources/legacy
mkdir "$dest" && git archive "$base" db_scripts/init.sql db_scripts/scripts \
  ':!db_scripts/scripts/insert_users.sql' ':!db_scripts/scripts/create_old_user_dpms.sql' | tar -x -C "$dest"
```

- [x] Create `src/test/resources/legacy/35e9444/db_scripts/scripts/insert_users.sql` with the same ID, manager and role relationships. Confirm that all 15 includes now resolve. Compare the other 14 files and init file byte for byte against the pinned revision.

```sql
INSERT INTO users (managerid, username, password, firstname, lastname, fulltime, changed, points, added)
VALUES (1, 'admin@example.invalid', 'disabled', 'Test', 'Admin', false, true, 0, now()),
       (1, 'manager@example.invalid', 'disabled', 'Test', 'Manager', false, true, 0, now()),
       (1, 'analyst@example.invalid', 'disabled', 'Test', 'Analyst', true, true, 0, now());
INSERT INTO user_roles (user_id, role_id) VALUES (1, 1), (2, 2), (3, 3);
```

- [x] Add the test below, initially omitting the single `psql("-f", "/tmp/records.sql")` line. Create the SQL fixture as specified immediately below it.

```kotlin
package com.tunjicus.utsdpm

import java.io.File
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.utility.MountableFile

class LegacySqlBaselineTest {
  private class Pg : PostgreSQLContainer<Pg>("postgres:16-alpine")

  @Test
  fun currentCleanInstall() = bootstrap(File("db_scripts"), false)

  @Test
  fun bootstrapAndRetainLegacyFacts() =
      bootstrap(File("src/test/resources/legacy/35e9444/db_scripts"), true)

  private fun bootstrap(source: File, legacy: Boolean) {
    Pg().use { pg ->
      pg.start()
      fun copy(file: File, destination: String) {
        pg.copyFileToContainer(MountableFile.forHostPath(file.absolutePath), destination)
      }
      fun psql(vararg args: String): String {
        val result = pg.execInContainer(
            "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1",
            "-U", pg.username, "-d", pg.databaseName, *args)
        assertThat(result.exitCode).withFailMessage("%s", result.stderr).isZero()
        return result.stdout.trim()
      }

      val root = "/docker-entrypoint-initdb.d"
      assertThat(pg.execInContainer("mkdir", "-p", "$root/scripts").exitCode).isZero()
      copy(source.resolve("init.sql"), "$root/init.sql")
      source.resolve("scripts").listFiles()!!.filter { it.extension == "sql" }.forEach {
        copy(it, "$root/scripts/${it.name}")
      }
      psql("-f", "$root/init.sql")
      assertThat(psql("-c", "SELECT count(*) > 0 FROM dpm_order")).isEqualTo("t")
      if (!legacy) return
      assertThat(psql("-c", """
          SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'auto_submissions'
          ORDER BY ordinal_position
      """.trimIndent()).lines()).containsExactly("submitted", "auto_submission_id")
      copy(File("src/test/resources/legacy/records.sql"), "/tmp/records.sql")
      psql("-f", "/tmp/records.sql")
      val projection = """
          SELECT d.user_dpm_id, d.user_id, d.create_id, d.dpm_id, u.points,
                 d.points, d.approved, d.ignored, d.date, d.created_at AT TIME ZONE 'UTC'
          FROM user_dpms d JOIN users u ON u.id = d.user_id
          WHERE d.user_id = -701 ORDER BY d.user_dpm_id
      """.trimIndent()
      assertThat(psql("-c", projection).lines()).containsExactly(
          "-704|-701|1|3|4|120|t|t|2023-01-01|2023-01-02 05:00:00",
          "-703|-701|1|6|4|-1|f|t|2023-01-01|2023-01-02 05:00:00",
          "-702|-701|1|3|4|2|t|f|2023-01-01|2023-01-02 05:00:00",
          "-701|-701|1|6|4|-1|f|f|2023-01-01|2023-01-02 05:00:00")
      assertThat(psql("-c", """
          SELECT (submitted AT TIME ZONE 'America/New_York')::date AS day, count(*)
          FROM auto_submissions GROUP BY 1 ORDER BY 1
      """.trimIndent()).lines()).containsExactly("2026-12-24|2", "2026-12-25|1")
    }
  }
}
```

```sql
-- src/test/resources/legacy/records.sql
-- Negative fixture IDs keep the seed sequences intact. The bootstrap supplies
-- admin 1 and type IDs 3 and 6. The authoritative balance differs from the list.
INSERT INTO users (id, managerid, username, password, firstname, lastname, fulltime, points)
VALUES (-701, 1, 'fixture@example.invalid', 'disabled', 'Case', 'Sample', false, 4);

INSERT INTO user_dpms (user_dpm_id, create_id, user_id, block, date, dpm_id,
                       points, created_at, approved, ignored, location, start_time, end_time)
SELECT v.id, 1, -701, 'EB2', DATE '2023-01-01', v.kind, v.amount,
       TIMESTAMPTZ '2023-01-02 00:00:00-05', v.approved, v.ignored, 'OFF',
       TIME '23:15', TIME '01:30'
FROM (VALUES (-701, 6, -1, false, false), (-702, 3, 2, true, false),
             (-703, 6, -1, false, true), (-704, 3, 120, true, true))
     AS v(id, kind, amount, approved, ignored);

-- The rehearsal clock is Dec 25 at noon Eastern. No reliable row-to-batch link exists.
INSERT INTO auto_submissions (submitted) VALUES
  (TIMESTAMPTZ '2026-12-25 03:30:00+00'),
  (TIMESTAMPTZ '2026-12-25 04:59:59+00'),
  (TIMESTAMPTZ '2026-12-25 05:00:00+00');
```

- [x] Run `./mvnw -Dtest=LegacySqlBaselineTest test`. Expect the four-row assertion to fail with no fixture records. Compilation, startup or a psql error is a blocker, never the expected red result.
- [x] Restore the omitted fixture load line after copying the file. Run the same command twice. Both runs must pass from fresh databases. Keep the two ambiguous ignored states as raw flags and retain +120 exactly.
- [x] Run `git add src/test/kotlin/com/tunjicus/utsdpm/LegacySqlBaselineTest.kt src/test/resources/legacy/35e9444 src/test/resources/legacy/records.sql`. Review the staged test and fixtures for unrelated changes and copied login data. Then run `git commit -m "test: capture SQL bootstrap and retained DPM facts"`.

## Task 2 · Distinguish full-time conversion from bulk reset

Modify `src/test/kotlin/com/tunjicus/utsdpm/services/UserServiceTest.kt`. Use its current imports and the inherited fixtures in `BaseIntegrationTest.kt`. Keep the existing tests. The two accounts have identical starting balances and records. Flush and clear around bulk updates so the assertions read persisted state.

- [x] Add this method inside the class, initially omitting only `userService.resetPointBalances()`.

```kotlin
  @Test
  @Transactional
  fun legacyBalancePaths() {
    val role = createRole(RoleName.SUPERVISOR)
    val owner = createUser("Lee", "Case", "lee@example.invalid", createRole(RoleName.ADMIN))
    val group = createGroup("Legacy baseline")
    val award = createDpm("Credit", 2, group)
    val penalty = createDpm("Late", -1, group)
    fun seed(key: String): List<Int> {
      val u = createUser(key, "Sample", "$key@example.invalid", role, owner,
          fullTime = false, points = 4)
      val yes = createUserDpm(u, owner, award, points = 2, approved = true)
      val open = createUserDpm(u, owner, penalty, points = -1)
      return listOf(u.id!!, yes.id!!, open.id!!)
    }
    val (a, approvedA, pendingA) = seed("first")
    val (b, approvedB, pendingB) = seed("second")
    entityManager.flush()
    entityManager.clear()
    userService.updateUser(UserDetailDto().apply { fullTime = true }, a)
    entityManager.flush()
    entityManager.clear()
    fun balance(id: Int) = userRepository.findById(id).orElseThrow().points
    fun flags(id: Int) = userDpmRepository.findById(id).orElseThrow().let {
      listOf(it.approved, it.ignored)
    }
    assertThat(balance(a)).isEqualTo(0)
    assertThat(balance(b)).isEqualTo(4)
    assertThat(flags(approvedA)).containsExactly(true, false)
    assertThat(flags(pendingA)).containsExactly(false, true)
    userService.resetPointBalances()
    entityManager.flush()
    entityManager.clear()
    assertThat(balance(b)).isEqualTo(0)
    assertThat(flags(approvedB)).containsExactly(true, true)
    assertThat(flags(pendingB)).containsExactly(false, false)
    assertThat(flags(approvedA)).containsExactly(true, false)
    assertThat(flags(pendingA)).containsExactly(false, true)
  }
```

- [x] Run `./mvnw -Dtest=UserServiceTest#legacyBalancePaths test`. Expect the post-reset balance assertion on the second account to see +4 rather than 0.
- [x] Restore the reset call and rerun. Require success for both flag pairs on each account. If the baseline differs, report the discrepancy before changing expectations.
- [x] Run `./mvnw -Dtest=LegacySqlBaselineTest,UserServiceTest test`, then `./mvnw verify`. Require passing tests and the existing JaCoCo check. Record both results and the tested commit. Keep baseline failures separate from new regressions.
- [x] Run `git add src/test/kotlin/com/tunjicus/utsdpm/services/UserServiceTest.kt` and `git commit -m "test: distinguish conversion from bulk reset"` after reviewing the staged diff.

**Exit evidence.** Record the backend SHA and test results in the execution handoff. Keep the legacy bootstrap inputs pinned to this baseline for the subsequent populated upgrade rehearsal, even if the current clean-install scripts change. This slice proves a starting state only. It does not verify migration, historical reasons, approval concurrency, reversal notifications or live database compatibility.
