import type { Metadata } from "next";
import { ProblemList } from "@/components/informatics/problem-list";
import { TrackView } from "@/components/informatics/track-view";
import { studentViewer } from "@/lib/informatics/guard";
import { JudgeFrame, SignInGate } from "./gate";

export const metadata: Metadata = {
  title: "Informatics · Sample problems",
  description: "Solve the GATE 2027 Informatics sample problems online in C++ or Python, scored on hidden tests.",
};

export default async function StudentProblemsPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const viewer = await studentViewer();
  if (!viewer) return <SignInGate />;
  return (
    <JudgeFrame>
      <TrackView kind="list_view" />
      <ProblemList viewer={viewer} cat={(await searchParams).cat} />
    </JudgeFrame>
  );
}
