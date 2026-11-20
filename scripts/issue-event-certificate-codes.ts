import { config } from "dotenv";
import { writeFileSync } from "fs";
import { resolve } from "path";

config({ path: resolve(process.cwd(), ".env.local") });

// Gives every China Camp 2026 exam certificate (eventBadgeResults) a
// platform-format verification code — GATE-2026-MATH-XXXXXX /
// GATE-2026-ENG-XXXXXX — so it verifies through the main /verify form.
// The printed certificates predate these codes; they're handed to
// participants separately.
//
// Idempotent: rows that already have a code keep it. Writes the full code
// list (existing + new) to results/China_Camp_2026_Verification_Codes.csv.
//
//   npx tsx scripts/issue-event-certificate-codes.ts           # dry run
//   npx tsx scripts/issue-event-certificate-codes.ts --write   # save codes

const SUBJECT_CODE = { math: "MATH", english: "ENG" } as const;
const CYCLE_YEAR = 2026;

async function main() {
  const write = process.argv.includes("--write");
  const { db } = await import("@/lib/db");
  const { eventBadges, eventBadgeResults } = await import("@/lib/db/schema");
  const { generateCode, isValidCodeShape } = await import("@/lib/certificates/code");
  const { certificateSerial } = await import("@/components/badges/certificate-pdf");
  const { eq, asc } = await import("drizzle-orm");

  const rows = await db
    .select({
      id: eventBadgeResults.id,
      subject: eventBadgeResults.subject,
      award: eventBadgeResults.award,
      pointsEarned: eventBadgeResults.pointsEarned,
      pointsMax: eventBadgeResults.pointsMax,
      verificationCode: eventBadgeResults.verificationCode,
      cardNo: eventBadges.cardNo,
      fullName: eventBadges.fullName,
    })
    .from(eventBadgeResults)
    .innerJoin(eventBadges, eq(eventBadges.id, eventBadgeResults.eventBadgeId))
    .orderBy(asc(eventBadgeResults.subject), asc(eventBadges.cardNo));

  const taken = new Set(rows.map((r) => r.verificationCode).filter(Boolean) as string[]);
  let created = 0;

  for (const row of rows) {
    if (row.verificationCode) continue;
    let code = "";
    for (let attempt = 0; attempt < 10 && !code; attempt++) {
      const candidate = generateCode(CYCLE_YEAR, SUBJECT_CODE[row.subject]);
      if (isValidCodeShape(candidate) && !taken.has(candidate)) code = candidate;
    }
    if (!code) throw new Error(`Could not generate a unique code for result ${row.id}`);
    taken.add(code);
    row.verificationCode = code;
    created++;
    if (write) {
      await db
        .update(eventBadgeResults)
        .set({ verificationCode: code })
        .where(eq(eventBadgeResults.id, row.id));
    }
  }

  const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    ["Verification Code", "Badge", "Full Name", "Subject", "Award", "Score", "Serial", "Verify URL"]
      .map(csvCell)
      .join(","),
    ...rows.map((r) =>
      [
        r.verificationCode!,
        r.cardNo,
        r.fullName,
        r.subject === "math" ? "Mathematics" : "English",
        r.award,
        `${r.pointsEarned}/${r.pointsMax}`,
        certificateSerial(r.award, r.id),
        `https://gate-assessment.org/verify/${r.verificationCode}`,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];

  for (const r of rows) {
    console.log(`  ${r.verificationCode}  ${r.cardNo}  ${r.fullName}  (${r.subject}, ${r.award})`);
  }

  if (write) {
    const out = resolve(process.cwd(), "results", "China_Camp_2026_Verification_Codes.csv");
    // BOM so Excel opens the UTF-8 CSV with names intact.
    writeFileSync(out, "﻿" + lines.join("\r\n") + "\r\n", "utf8");
    console.log(`\nSaved ${created} new code(s); ${rows.length} total. List → ${out}`);
  } else {
    console.log(`\nDry run: ${created} code(s) would be created (${rows.length} results). Re-run with --write to save.`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
