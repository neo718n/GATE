# Informatics judge (phase 1)

Students open the GATE 2027 Informatics **Sample** problems (sets A, B and C, Categories 4–6), submit C++ or Python, and get IOI-style per-subtask scores. Nothing in this feature is live until the owner completes the checklist at the end of this file.

- Branch: `feat/informatics-judge`
- Migration: `drizzle/0025_informatics_judge.sql` (generated, **not applied**)
- Rollout switch: `INFORMATICS_JUDGE_ENABLED` (unset = feature invisible)

## 1. Architecture

```
Student browser
  │  POST /api/informatics/submissions  {problemId, language, code}
  ▼
Next.js route handler (Vercel Function, maxDuration 300)
  │  auth (better-auth session, verified email, role + rollout flag)
  │  limits: 64 KB code, 1 active submission per user, N per hour
  │  INSERT informatics_submissions (status = queued)  → 202 {id}
  │  after(): judgeSubmission(id)
  ▼
lib/judge/judge-submission.ts
  │  claim queued → running (atomic UPDATE … WHERE status = 'queued')
  │  presign R2 GET for the problem's test tarball (15 min)
  ▼
lib/judge/sandbox.ts — one fresh Vercel Sandbox per submission
  │  1 vCPU, timeout 5 min, persistent: false
  │  network: only the R2 host (snapshot) → "deny-all" before compiling
  │  python3 grader.py setup | fetch | compile | calibrate | run
  │  always stop() + delete() in finally
  ▼
UPDATE informatics_submissions (done | error, verdict, score, per-subtask JSON)

Browser polls GET /api/informatics/submissions/:id every 2–5 s until done.
```

### Files

| Path | Role |
|---|---|
| `lib/db/schema.ts` (end of file) | `informatics_problems`, `informatics_submissions`, enum `informatics_submission_status` |
| `lib/judge/types.ts` | shared types (verdicts, subtasks, results) |
| `lib/judge/checkers.ts` | TS reference of `std::ncmp` / `std::wcmp` |
| `lib/judge/scoring.ts` | group-min scoring, headline verdict, TL calibration helpers |
| `lib/judge/grader-output.ts` | defensive parsing of the grader's JSON |
| `lib/judge/grader-script.ts` | `grader.py`, the program that runs inside the sandbox |
| `lib/judge/sandbox.ts` | Vercel Sandbox lifecycle |
| `lib/judge/judge-submission.ts` | DB orchestration, stale-run expiry |
| `lib/judge/config.ts` | env knobs, rollout mode |
| `lib/informatics/*` | statement renderer, tar writer, access/guard, view model, labels |
| `app/api/informatics/submissions/route.ts` | submit |
| `app/api/informatics/submissions/[id]/route.ts` | status polling |
| `app/(dashboard)/participant/informatics/**` | student pages |
| `scripts/import-informatics-samples.ts` | package importer (dry run by default) |
| `scripts/create-judge-snapshot.ts` | builds the g++ snapshot |
| `__tests__/judge-*.test.ts`, `__tests__/informatics-*.test.ts` | unit tests |

### Grading rules

- **Scoring:** IOI group-min. A subtask scores its points only if every test in it is OK. Each subtask stops at its first non-OK test; the rest are marked "Not run". A test shared by several subtasks (examples, included subtasks) runs once and its result is reused.
- **Test sets** come from `tests/built/index.json` (`subtasks` of each test), so included subtasks are already resolved.
- **Checkers:** `std::ncmp` (signed 64-bit integers, canonical form) and `std::wcmp` (tokens). All 24 Sample packages use `std::ncmp`. Any other checker is refused by the importer.
- **Verdicts:** OK, WA, TLE, MLE, RE, OLE (output > 64 MB), CE. TLE = CPU time over the limit, killed at the CPU rlimit, or wall time over 3 × TL + 1 s.
- **Time limit** = `meta.limits.time_ms` × language multiplier (`meta.limits.multipliers`, C++ 1, Python 3) × calibration factor (see §5).
- **Memory limit** = `meta.limits.memory_mb`; stack = memory. Enforced with `RLIMIT_AS` (+64 MB for code and shared libraries); a peak RSS above the limit is MLE.
- **Languages:** C++ (`g++ -O2 -std=gnu++20`) and Python 3 (the sandbox's CPython). Python syntax errors are reported as CE.

### Isolation inside the sandbox

The microVM is single-use and has no network once code is compiled. Inside it:

- tests live in `/judge/tests` (root, 0700); compile and runs happen as the unprivileged user `judge`, so a solution cannot read the answers, not even with `#include "/judge/tests/01.ans"` at compile time;
- program output and logs are written to `/judge/run` (root, 0700) through file descriptors opened with `O_NOFOLLOW`;
- before the tests the work dir is chowned to root (no state between tests);
- rlimits per run: CPU, address space, stack, output size, 64 processes, no core files; own session, killed afterwards, plus `pkill -u judge`;
- CPU time comes from `wait4()` rusage, which is correct even for SIGKILLed processes (the POC's `/usr/bin/time` could not report that);
- the presigned URL file is deleted right after the download, before any contestant code runs.

## 2. Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `INFORMATICS_JUDGE_ENABLED` | unset | unset → off (no link, pages 404, submit refused); `admin` → admins/super admins only; `1` → participants too |
| `JUDGE_SANDBOX_SNAPSHOT` | unset | snapshot id with g++ preinstalled. Without it every submission apt-installs g++ (slow, and the network stays open during install) |
| `JUDGE_SANDBOX_TIMEOUT_MS` | `300000` | hard lifetime of one sandbox |
| `JUDGE_RUN_BUDGET_SEC` | `180` | max time for the test runs; beyond it the submission is marked "error" |
| `JUDGE_CALIBRATION_REF_MS` | unset | benchmark CPU ms on the reference machine; unset → factor 1 |
| `JUDGE_CALIBRATION_MAX` | `1.5` | upper bound of the calibration factor |
| `JUDGE_MAX_SUBMISSIONS_PER_HOUR` | `20` | per user, rolling hour (admins exempt) |
| `JUDGE_STALE_AFTER_MS` | `600000` | queued/running older than this is marked failed |
| `VERCEL_OIDC_TOKEN` | set by Vercel | Sandbox SDK auth on Vercel (nothing to do) |
| `VERCEL_TOKEN`, `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID` | unset | only when running the judge or the snapshot script outside Vercel |
| `DATABASE_URL`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | existing | reused as is |

## 3. Create the snapshot

```bash
npm run judge:snapshot              # prints the plan, creates nothing
npm run judge:snapshot -- --create  # needs Vercel credentials (see §2)
```

It boots a 1 vCPU sandbox from the default image (Ubuntu, Python 3), installs `g++`, creates the `judge` user, snapshots it with no expiry and prints `JUDGE_SANDBOX_SNAPSHOT=snap_…`. Re-create it when you want a newer compiler; the toolchain each submission used is stored in `judge_info.toolchain`.

## 4. Import the problems

Packages are read from `../GATE_2027_items/informatics/problems` (override with `--root`) and never modified. Only `cat<N>/sample/s<k>-*` (set A) and `cat<N>/sample/setB/s<k>-*` (set B) are read; `prelim/`, `final/`, `setC/` and `_old/` are never touched.

```bash
npm run import:informatics                                     # dry run → .informatics-build/
npm run import:informatics -- --only cat4-a-s1-fair-numbers    # one problem
npm run import:informatics -- --commit                         # upload to R2 + upsert DB (unpublished)
npm run import:informatics -- --commit --publish               # … and make them visible
```

The importer checks every test against `index.json` (size and sha256), checks that subtask points add up to `meta.points` and match the statement table, and compares the examples with the subtask-0 tests. It writes one deterministic `tests.tgz` per problem; the R2 key contains its sha256 (`informatics/tests/<slug>/<sha256>.tgz`), so re-imports skip unchanged uploads. Dry-run result (12 Dec 2026): 24 problems, 893 tests, 345 MB of tarballs, no warnings.

Re-running `--commit` updates statements and tests in place; `published` changes only with `--publish` (to unpublish, set `published = false` in the DB).

## 5. Time-limit calibration

Vercel CPU speed varies by ±10–20 %. Each submission runs a fixed C++ benchmark twice in its own sandbox (`benchMs`, min of 2) and stretches the TL by `benchMs / JUDGE_CALIBRATION_REF_MS`, never below 1 and at most `JUDGE_CALIBRATION_MAX`. Until `JUDGE_CALIBRATION_REF_MS` is set the factor is 1; `judge_info.benchMs` is stored on every submission so the reference can be chosen from real data (suggestion: the median `benchMs` of the first ~50 admin test runs, after checking that the model solutions pass with the margin the authors expect in `invocations/timing.csv`).

## 6. Apply the migration (manual, owner only)

Production tracks only 12 of the 20 older migrations, so **do not run `npm run db:migrate` or `db:push`**. `drizzle/0025_informatics_judge.sql` contains only new objects:

- `CREATE TYPE informatics_submission_status AS ENUM ('queued','running','done','error')`
- `CREATE TABLE informatics_problems` (unique `slug`, unique `(category, problem_set, slot)`, index on `published`)
- `CREATE TABLE informatics_submissions` (FKs to `user.id` and `informatics_problems.id`, both `ON DELETE CASCADE`; indexes on `(user_id, created_at)`, `(user_id, problem_id)`, `status`; **partial unique index** `informatics_submissions_one_active_per_user ON (user_id) WHERE status IN ('queued','running')`)

Apply it by pasting the file into the Neon SQL editor (after a branch/backup). Rollback:

```sql
DROP TABLE IF EXISTS informatics_submissions;
DROP TABLE IF EXISTS informatics_problems;
DROP TYPE IF EXISTS informatics_submission_status;
```

## 7. Cost notes

Per submission (with a snapshot): one sandbox of 1 vCPU / 2 GB for roughly 20–60 s (boot, download, compile ~2–5 s, benchmark ~0.5 s, tests), capped by `JUDGE_SANDBOX_TIMEOUT_MS`; one R2 GET of 0–50 MB (R2 has no egress fees); one Vercel Function invocation that mostly waits on the sandbox. A rough monthly figure is `submissions × ~40 s × (Sandbox vCPU + memory rates)` plus sandbox-creation fees. Check current prices on the Vercel Sandbox pricing page before go-live.

Cost brakes that are in place: 1 active submission per user, `JUDGE_MAX_SUBMISSIONS_PER_HOUR`, each subtask stops at its first failure, a run budget, a short sandbox timeout, and the sandbox is always stopped. Not in place yet: a global cap on concurrent sandboxes (see open decisions).

Storage: ~515 MB in R2 for the 36 Sample tarballs. The DB stores source code (≤ 64 KB) and per-test results for every submission.

## 8. Verified vs not verified

Verified locally: unit tests (checkers in TS **and** the Python grader on the same fixture table, scoring, output parsing, statement renderer, tar header, access rules), `tsc`, ESLint on all new files, the importer dry run over all 36 packages, the generated tarball read back with Python `tarfile`.

Not verified (needs Vercel credentials, a database or a Linux box): a real sandbox run (setup, download, compile, rlimits, `wait4` timing, network lock, stop/delete), the snapshot script, the `--commit` path of the importer, the API routes and pages against a real database, and the build's page-data step (it needs `DATABASE_URL`).

## 9. Go-live checklist (owner approval required for each)

1. Review and apply `drizzle/0025_informatics_judge.sql` manually to production (§6).
2. Approve Vercel Sandbox usage and billing for the project; confirm the plan allows `maxDuration = 300` for the submit route and a 5 min sandbox timeout.
3. Run `npm run judge:snapshot -- --create`; set `JUDGE_SANDBOX_SNAPSHOT` in the Vercel project env.
4. Confirm the Sample packages are final: every `meta.json` still says `review_status: "ai_draft"`.
5. Run the importer with `--commit` (uploads ~345 MB to R2 under `informatics/tests/`).
6. Set `INFORMATICS_JUDGE_ENABLED=admin`, then submit each package's `solutions/` (main, partial, wrong, TLE) as an admin and compare with the `expected` verdicts in `meta.json`. Set `JUDGE_CALIBRATION_REF_MS` from the observed `benchMs`.
7. Run the importer with `--commit --publish`.
8. Set `INFORMATICS_JUDGE_ENABLED=1` for students.

## 10. Open decisions

- **PyPy:** several statements say "choose PyPy 3, not Python 3". Phase 1 offers only CPython (TL × 3). Options: add `pypy3` to the snapshot as a third language, or edit the statements.
- **More languages:** Java, C#, Pascal model solutions exist in the packages; phase 1 has only C++ and Python.
- **Score shown on the problem list:** best single submission (current) or best per subtask across submissions (CMS style).
- **Limits:** 20 submissions per hour and one at a time are guesses; also whether to add a global cap on concurrent sandboxes (cost guard for a burst).
- **Statement links:** statements mention a "Contest environment" page with I/O templates that does not exist on the site yet.
- **Russian UI and statements:** the pages are English only; `meta.title.ru` is empty in the packages.
- **Data retention:** how long to keep submitted code and results (minors' data).

## 11. Sandbox trial run (18–19 December 2026)

- Snapshot `snap_566bf1503fba3e6048dc4801fd86`: g++ 15.2.0, Python 3.14.4.
- All 36 test tarballs uploaded to R2 under `informatics/tests/` (no database rows yet).
- Every C++ and Python solution of all 36 packages (416 runs) was judged in a real sandbox, tests fetched from R2 by presigned URL as in production. 415 runs matched the `expected` verdicts in `meta.json`. One differs only in label: `cat6-c-s4-far-stones/tle_py_per_direction.py` gets MLE instead of TLE on subtask 3 (0 points either way).
- Benchmark `benchMs`: min 195, median 199, max 210 over 416 sandboxes, so `JUDGE_CALIBRATION_REF_MS=199`.
- Slowest model solutions use at most 37 % of their time limit (`cat6-c-s1-lost-log` main.py 1.1 s of 3 s).
- One sandbox per submission took 7–65 s end to end.
