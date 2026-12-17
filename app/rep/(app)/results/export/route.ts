import { AWARD_LABELS } from "@/lib/awards";
import { getEdition } from "@/lib/editions";
import { getRepSession } from "@/lib/reps/auth";
import { csvResponse } from "@/lib/results/csv";
import { publishedResults } from "@/lib/results/queries";

export async function GET() {
  const rep = await getRepSession();
  if (!rep) return new Response("Unauthorized", { status: 401 });
  const programs = await publishedResults(rep.id);
  return csvResponse(
    [
      ["Program", "Application", "First name", "Last name", "Grade", "Subject", "Score", "Maximum", "Award", "Topics"],
      ...programs.flatMap(({ slug, students }) =>
        students.map((s) => [
          getEdition(slug)?.name ?? slug,
          s.reference,
          s.firstName,
          s.lastName,
          s.grade,
          s.result?.subject ?? s.subject,
          s.result?.score,
          s.result?.maxScore,
          s.result?.award ? AWARD_LABELS[s.result.award] : "",
          s.result?.topics.map((t) => `${t.name}: ${t.correct} of ${t.total}`).join("; "),
        ]),
      ),
    ],
    `gate-results-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}
