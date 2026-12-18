import { ProblemList } from "@/components/informatics/problem-list";
import { requireJudgeAccess } from "@/lib/informatics/guard";

export const metadata = { title: "Informatics · Sample problems" };

export default async function InformaticsProblemsPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const viewer = await requireJudgeAccess();
  return <ProblemList viewer={viewer} cat={(await searchParams).cat} />;
}
