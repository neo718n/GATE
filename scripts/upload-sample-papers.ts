// Upload the GATE 2027 English sample papers (questions + solutions) to R2.
// Usage:
//   npx tsx scripts/upload-sample-papers.ts <deliveryFolder> [--dry-run]
//   npx tsx scripts/upload-sample-papers.ts <past_papers/summer_2026_math> --past-2026 --subject Mathematics [--dry-run]
// <deliveryFolder> is e.g. ../GATE_2027_items/_delivery/GATE2027_Samples_2026-12-07
// (subfolders <Subject>/1_Questions_EN and <Subject>/3_Solutions).
// Objects are private; the site serves them via /api/samples/<id> (presigned).
import { config } from "dotenv";
import { resolve } from "path";
import { readFile, stat } from "fs/promises";

config({ path: resolve(process.cwd(), ".env.local") });

const SUBJECT_DIR: Record<string, string> = {
  Mathematics: "Math",
  English: "English",
  Physics: "Physics",
  Chemistry: "Chemistry",
};

async function main() {
  const folderArg = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");
  const past = process.argv.includes("--past-2026");
  if (!folderArg) {
    console.error("Usage: npx tsx scripts/upload-sample-papers.ts <deliveryFolder> [--dry-run]");
    process.exit(1);
  }
  const root = resolve(folderArg);
  const { SAMPLE_FILES_2027, PAST_FILES_2026 } = await import("../lib/samples-2027");
  const subjIdx = process.argv.indexOf("--subject");
  const onlySubject = subjIdx > 0 ? process.argv[subjIdx + 1] : null; // e.g. Mathematics | English
  const FILES = (past ? PAST_FILES_2026 : SAMPLE_FILES_2027).filter((f) => !onlySubject || f.subject === onlySubject);

  // 1. Every expected file must exist locally before anything is uploaded.
  const plan: Array<{ path: string; key: string; filename: string; bytes: number }> = [];
  const missing: string[] = [];
  for (const f of FILES) {
    // Samples: <Subject>/1_Questions_EN | 3_Solutions. Past papers: EN | Solutions.
    const path = past
      ? resolve(root, f.kind === "questions" ? "EN" : "Solutions", f.filename)
      : resolve(root, SUBJECT_DIR[f.subject], f.kind === "questions" ? "1_Questions_EN" : "3_Solutions", f.filename);
    try {
      const s = await stat(path);
      plan.push({ path, key: f.key, filename: f.filename, bytes: s.size });
    } catch {
      missing.push(path);
    }
  }
  if (missing.length) {
    console.error(`Missing ${missing.length} file(s):\n  ${missing.join("\n  ")}`);
    process.exit(1);
  }

  const totalMb = plan.reduce((a, p) => a + p.bytes, 0) / 1024 / 1024;
  console.log(`${plan.length} files, ${totalMb.toFixed(1)} MB${dryRun ? " (dry run, nothing uploaded)" : ""}`);
  for (const p of plan) console.log(`  ${p.key}  (${(p.bytes / 1024).toFixed(0)} KB)`);
  if (dryRun) return;

  // 2. Upload.
  const { r2, BUCKET } = await import("../lib/r2");
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  for (const p of plan) {
    await r2.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: p.key,
        Body: await readFile(p.path),
        ContentType: "application/pdf",
        ContentDisposition: `attachment; filename="${p.filename}"`,
        CacheControl: "private, max-age=0, no-cache",
      }),
    );
    console.log(`  uploaded ${p.key}`);
  }
  console.log(`\nDone: ${plan.length} files in bucket "${BUCKET}".`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
