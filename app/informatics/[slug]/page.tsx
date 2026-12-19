import { ProblemView } from "@/components/informatics/problem-view";
import { TrackView } from "@/components/informatics/track-view";
import { studentViewer } from "@/lib/informatics/guard";
import { JudgeFrame, SignInGate } from "../gate";

export const metadata = { title: "Informatics · Problem", robots: { index: false } };

export default async function StudentProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const viewer = await studentViewer();
  if (!viewer) return <SignInGate />;
  const { slug } = await params;
  return (
    <JudgeFrame wide>
      <TrackView kind="problem_view" slug={slug} />
      <ProblemView viewer={viewer} slug={slug} />
    </JudgeFrame>
  );
}
