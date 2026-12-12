// Create the Vercel Sandbox snapshot the judge boots from (g++ preinstalled,
// "judge" user created), and print its id for JUDGE_SANDBOX_SNAPSHOT.
//
// Requires Vercel credentials (owner approval needed before running):
//   - VERCEL_OIDC_TOKEN (from `vercel env pull`), or
//   - VERCEL_TOKEN + VERCEL_TEAM_ID + VERCEL_PROJECT_ID
//
// Usage:
//   npx tsx scripts/create-judge-snapshot.ts            # plan only, creates nothing
//   npx tsx scripts/create-judge-snapshot.ts --create   # really create it
import { resolve } from "path";
import { config } from "dotenv";

config({ path: resolve(process.cwd(), ".env.local") });

const STEPS = [
  "apt-get update -qq",
  "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq g++",
  "id -u judge >/dev/null 2>&1 || useradd -M -s /usr/sbin/nologin judge",
  "g++ --version | head -1 && python3 --version",
];

async function main() {
  if (!process.argv.includes("--create")) {
    console.log("Plan (run with --create to execute):");
    console.log("  Sandbox.create({ resources: { vcpus: 1 }, timeout: 10 min })");
    for (const s of STEPS) console.log(`  sudo sh -c '${s}'`);
    console.log("  sandbox.snapshot({ expiration: 0 })  -> prints the snapshot id");
    return;
  }

  const { Sandbox } = await import("@vercel/sandbox");
  const { VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID } = process.env;
  const creds =
    VERCEL_TOKEN && VERCEL_TEAM_ID && VERCEL_PROJECT_ID
      ? { token: VERCEL_TOKEN, teamId: VERCEL_TEAM_ID, projectId: VERCEL_PROJECT_ID }
      : {};
  const sandbox = await Sandbox.create({
    resources: { vcpus: 1 },
    timeout: 10 * 60 * 1000,
    tags: { app: "gate-informatics-judge", purpose: "snapshot" },
    ...creds,
  });
  console.log(`Sandbox ${sandbox.name} created`);
  try {
    for (const step of STEPS) {
      const r = await sandbox.runCommand({ cmd: "sh", args: ["-c", step], sudo: true, timeoutMs: 5 * 60 * 1000 });
      const out = (await r.stdout()).trim();
      if (out) console.log(out);
      if (r.exitCode !== 0) throw new Error(`Step failed (${r.exitCode}): ${step}\n${await r.stderr()}`);
    }
    // snapshot() stops the sandbox as part of the process.
    const snap = await sandbox.snapshot({ expiration: 0 });
    console.log(`\nSnapshot created. Set this in the Vercel project env:\n  JUDGE_SANDBOX_SNAPSHOT=${snap.snapshotId}`);
  } catch (e) {
    await sandbox.stop().catch(() => {});
    throw e;
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
