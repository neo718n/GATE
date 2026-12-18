// Import the GATE 2027 Informatics SAMPLE problems into
// the online judge (sets A, B and C).
//
// Usage:
//   npx tsx scripts/import-informatics-samples.ts                 # dry run (default)
//   npx tsx scripts/import-informatics-samples.ts --only cat4-a-s1-fair-numbers
//   npx tsx scripts/import-informatics-samples.ts --commit        # upload + DB upsert
//   npx tsx scripts/import-informatics-samples.ts --commit --publish
//
// Options:
//   --root <dir>   problems folder (default ../GATE_2027_items/informatics/problems)
//   --out <dir>    dry-run output folder (default .informatics-build)
//   --only <slug>  import one problem
//   --commit       upload test tarballs to R2 and upsert DB rows (needs .env.local)
//   --publish      with --commit: make the problems visible to students
//
// Package layout (read-only, never modified):
//   cat<N>/sample/s<k>-<slug>/        set A
//   cat<N>/sample/setB/s<k>-<slug>/   set B
//   cat<N>/sample/setC/s<k>-<slug>/   set C
// Anything under prelim/ or final/, and every other set, is refused.
import { createHash } from "crypto";
import { existsSync } from "fs";
import { mkdir, readdir, readFile, stat, writeFile } from "fs/promises";
import { join, resolve, sep } from "path";
import { config } from "dotenv";
import { checkerFromMeta } from "../lib/judge/checkers";
import { parseStatement } from "../lib/informatics/statement";
import { writeTarGz, type TarEntry } from "../lib/informatics/tar";
import type { ProblemSubtask, TimeMultipliers } from "../lib/judge/types";

const CATEGORIES = [4, 5, 6];
type SetName = "A" | "B" | "C";
const SETS: { set: SetName; rel: string }[] = [
  { set: "A", rel: "sample" },
  { set: "B", rel: join("sample", "setB") },
  { set: "C", rel: join("sample", "setC") },
];

interface Meta {
  id: string;
  category: number;
  round: string;
  slot: number;
  points: number;
  title: { en: string };
  type: string;
  checker: string;
  limits: { time_ms: number; memory_mb: number; multipliers?: TimeMultipliers };
  subtasks: { index: number; points: number; constraints?: string; name?: string }[];
}

interface TestIndex {
  checker: string;
  tests: { n: number; name: string; subtasks: number[]; bytes: number; sha256: string }[];
}

interface Row {
  slug: string;
  packageId: string;
  round: string;
  problemSet: string;
  category: number;
  slot: number;
  title: string;
  statementMd: string;
  statementHtml: string;
  examples: { input: string; output: string }[];
  timeLimitMs: number;
  memoryLimitMb: number;
  timeMultipliers: TimeMultipliers;
  points: number;
  subtasks: ProblemSubtask[];
  checker: string;
  testCount: number;
  testsKey: string;
  testsSha256: string;
  testsBytes: number;
}

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] ?? null : null;
}

function assertSampleOnly(dir: string) {
  const parts = resolve(dir).split(sep).map((p) => p.toLowerCase());
  if (parts.includes("prelim") || parts.includes("final")) {
    throw new Error(`Refusing non-sample package: ${dir}`);
  }
}

async function findPackages(root: string) {
  const found: { dir: string; set: SetName; category: number; dirName: string }[] = [];
  for (const category of CATEGORIES) {
    for (const s of SETS) {
      const base = join(root, `cat${category}`, s.rel);
      if (!existsSync(base)) continue;
      for (const name of (await readdir(base)).sort()) {
        if (!/^s\d+-[a-z0-9-]+$/.test(name)) continue; // skips setB/, setC/, _old/
        const dir = join(base, name);
        if ((await stat(dir)).isDirectory()) found.push({ dir, set: s.set, category, dirName: name });
      }
    }
  }
  return found;
}

async function sha256File(path: string): Promise<string> {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

async function buildProblem(pkg: { dir: string; set: SetName; category: number; dirName: string }, outDir: string) {
  assertSampleOnly(pkg.dir);
  const slug = `cat${pkg.category}-${pkg.set.toLowerCase()}-${pkg.dirName}`;
  const warnings: string[] = [];

  const meta = JSON.parse(await readFile(join(pkg.dir, "meta.json"), "utf8")) as Meta;
  if (meta.round !== "sample") throw new Error(`${slug}: meta.round is "${meta.round}", expected "sample"`);
  if (meta.category !== pkg.category) throw new Error(`${slug}: meta.category ${meta.category} != folder cat${pkg.category}`);
  if (meta.type !== "batch") throw new Error(`${slug}: only batch problems are supported (got ${meta.type})`);
  const checker = checkerFromMeta(meta.checker);

  const builtDir = join(pkg.dir, "tests", "built");
  const index = JSON.parse(await readFile(join(builtDir, "index.json"), "utf8")) as TestIndex;
  if (index.checker !== meta.checker) throw new Error(`${slug}: index.json checker differs from meta.json`);
  const tests = [...index.tests].sort((a, b) => a.n - b.n);

  // Every test must exist, match its recorded size and hash, and have an answer.
  const entries: TarEntry[] = [];
  for (const t of tests) {
    if (!/^[0-9A-Za-z_-]+$/.test(t.name)) throw new Error(`${slug}: bad test name ${t.name}`);
    const inPath = join(builtDir, `${t.name}.in`);
    const ansPath = join(builtDir, `${t.name}.ans`);
    if (!existsSync(inPath) || !existsSync(ansPath)) throw new Error(`${slug}: test ${t.name} is missing .in or .ans`);
    const size = (await stat(inPath)).size;
    if (size !== t.bytes) throw new Error(`${slug}: ${t.name}.in is ${size} bytes, index says ${t.bytes}`);
    if ((await sha256File(inPath)) !== t.sha256) throw new Error(`${slug}: ${t.name}.in sha256 differs from index.json`);
    entries.push({ name: `${t.name}.in`, path: inPath }, { name: `${t.name}.ans`, path: ansPath });
  }

  const subtasks: ProblemSubtask[] = meta.subtasks
    .slice()
    .sort((a, b) => a.index - b.index)
    .map((st) => ({
      index: st.index,
      points: st.points,
      constraints: st.constraints && st.constraints !== "none" ? st.constraints : st.index === 0 ? "Examples" : null,
      tests: tests.filter((t) => t.subtasks.includes(st.index)).map((t) => t.name),
    }));
  for (const st of subtasks) if (st.tests.length === 0) throw new Error(`${slug}: subtask ${st.index} has no tests`);
  const sum = subtasks.reduce((s, st) => s + st.points, 0);
  if (sum !== meta.points) throw new Error(`${slug}: subtask points sum to ${sum}, meta.points is ${meta.points}`);

  const md = await readFile(join(pkg.dir, "statement", "en.md"), "utf8");
  const statement = parseStatement(md);
  if (statement.title !== meta.title.en) warnings.push(`statement title "${statement.title}" != meta "${meta.title.en}"`);
  for (const st of subtasks) {
    const row = statement.subtaskRows.find((r) => r.index === st.index);
    if (!row) {
      warnings.push(`subtask ${st.index} is missing from the statement table`);
      continue;
    }
    if (row.points !== st.points) warnings.push(`subtask ${st.index}: statement says ${row.points} points, meta.json ${st.points}`);
    st.constraintsHtml = row.constraintsHtml;
    st.required = row.required;
  }
  // Examples should be the subtask-0 tests, in order.
  const exampleTests = subtasks.find((s) => s.index === 0)?.tests ?? [];
  for (let k = 0; k < statement.examples.length; k++) {
    const name = exampleTests[k];
    if (!name) {
      warnings.push(`example ${k + 1} has no matching subtask-0 test`);
      continue;
    }
    const input = (await readFile(join(builtDir, `${name}.in`), "utf8")).replace(/\r\n/g, "\n");
    if (input.trim() !== statement.examples[k].input.trim()) warnings.push(`example ${k + 1} input differs from test ${name}`);
  }

  const problemOut = join(outDir, slug);
  await mkdir(problemOut, { recursive: true });
  const tarPath = join(problemOut, "tests.tgz");
  const { sha256, bytes } = await writeTarGz(entries, tarPath);
  await writeFile(
    join(problemOut, "statement.html"),
    `<!doctype html><meta charset="utf-8"><title>${statement.title}</title>` +
      `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.45/dist/katex.min.css">` +
      `<body style="max-width:760px;margin:40px auto;font:16px/1.6 Georgia,serif"><h1>${statement.title}</h1>${statement.html}</body>`,
  );

  const row: Row = {
    slug,
    packageId: meta.id,
    round: "sample",
    problemSet: pkg.set,
    category: meta.category,
    slot: meta.slot,
    title: meta.title.en,
    statementMd: statement.bodyMarkdown,
    statementHtml: statement.html,
    examples: statement.examples,
    timeLimitMs: meta.limits.time_ms,
    memoryLimitMb: meta.limits.memory_mb,
    timeMultipliers: meta.limits.multipliers ?? {},
    points: meta.points,
    subtasks,
    checker,
    testCount: tests.length,
    testsKey: `informatics/tests/${slug}/${sha256}.tgz`,
    testsSha256: sha256,
    testsBytes: bytes,
  };
  return { row, tarPath, warnings };
}

async function main() {
  const commit = process.argv.includes("--commit");
  const publish = process.argv.includes("--publish");
  if (publish && !commit) throw new Error("--publish only makes sense with --commit");
  const root = resolve(arg("--root") ?? join(process.cwd(), "..", "GATE_2027_items", "informatics", "problems"));
  const outDir = resolve(arg("--out") ?? ".informatics-build");
  const only = arg("--only");
  if (!existsSync(root)) throw new Error(`Problems folder not found: ${root} (use --root)`);

  console.log(`${commit ? "COMMIT" : "DRY RUN"}: ${root}\n  output: ${outDir}`);
  const pkgs = (await findPackages(root)).filter(
    (p) => !only || `cat${p.category}-${p.set.toLowerCase()}-${p.dirName}` === only,
  );
  if (pkgs.length === 0) throw new Error("No sample packages found");

  const built: Awaited<ReturnType<typeof buildProblem>>[] = [];
  for (const p of pkgs) {
    const b = await buildProblem(p, outDir);
    built.push(b);
    const r = b.row;
    console.log(
      `  ${r.slug.padEnd(34)} ${r.packageId.padEnd(10)} ${String(r.points).padStart(3)} pts  ` +
        `${r.subtasks.length} subtasks  ${String(r.testCount).padStart(3)} tests  ` +
        `${(r.testsBytes / 1024 / 1024).toFixed(1).padStart(6)} MB  ${r.checker}`,
    );
    for (const w of b.warnings) console.log(`    warning: ${w}`);
  }
  await writeFile(
    join(outDir, "manifest.json"),
    JSON.stringify(built.map((b) => ({ ...b.row, statementMd: undefined, statementHtml: undefined })), null, 2),
  );
  const totalMb = built.reduce((s, b) => s + b.row.testsBytes, 0) / 1024 / 1024;
  console.log(`\n${built.length} problems, ${totalMb.toFixed(1)} MB of test tarballs. Manifest: ${join(outDir, "manifest.json")}`);

  if (!commit) {
    console.log("Dry run: nothing uploaded, no database writes. Re-run with --commit to import.");
    return;
  }

  config({ path: resolve(process.cwd(), ".env.local") });
  const { r2, BUCKET } = await import("../lib/r2");
  const { HeadObjectCommand, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { db } = await import("../lib/db");
  const { informaticsProblems } = await import("../lib/db/schema");

  for (const b of built) {
    const r = b.row;
    const exists = await r2
      .send(new HeadObjectCommand({ Bucket: BUCKET, Key: r.testsKey }))
      .then(() => true)
      .catch(() => false);
    if (!exists) {
      await r2.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: r.testsKey,
          Body: await readFile(b.tarPath),
          ContentType: "application/gzip",
          CacheControl: "private, max-age=0, no-cache",
        }),
      );
      console.log(`  uploaded ${r.testsKey}`);
    } else {
      console.log(`  exists   ${r.testsKey}`);
    }

    const { slug, ...rest } = r;
    await db
      .insert(informaticsProblems)
      .values({ ...r, published: publish })
      .onConflictDoUpdate({
        target: informaticsProblems.slug,
        set: { ...rest, ...(publish ? { published: true } : {}), updatedAt: new Date() },
      });
    console.log(`  upserted ${slug}${publish ? " (published)" : ""}`);
  }
  console.log(`\nDone: ${built.length} problems imported into bucket "${BUCKET}".`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
