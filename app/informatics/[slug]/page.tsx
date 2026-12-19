import { ProblemView } from "@/components/informatics/problem-view";
import { studentViewer } from "@/lib/informatics/guard";
import { JudgeFrame, SignInGate } from "../gate";

export const metadata = { title: "Informatics · Problem", robots: { index: false } };

export default async function StudentProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const viewer = await studentViewer();
  if (!viewer) return <SignInGate />;
  return (
    <JudgeFrame wide>
      <ProblemView viewer={viewer} slug={(await params).slug} />
    </JudgeFrame>
  );
}
