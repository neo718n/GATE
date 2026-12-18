import { ProblemView } from "@/components/informatics/problem-view";
import { requireJudgeAccess } from "@/lib/informatics/guard";

export default async function InformaticsProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const viewer = await requireJudgeAccess();
  return <ProblemView viewer={viewer} slug={(await params).slug} />;
}
