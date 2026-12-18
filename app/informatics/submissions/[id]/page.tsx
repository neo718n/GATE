import { SubmissionDetail } from "@/components/informatics/submission-detail";
import { studentViewer } from "@/lib/informatics/guard";
import { JudgeFrame, SignInGate } from "../../gate";

export const metadata = { title: "Informatics · Submission", robots: { index: false } };

export default async function StudentSubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await studentViewer();
  if (!viewer) return <SignInGate />;
  return (
    <JudgeFrame>
      <SubmissionDetail viewer={viewer} rawId={(await params).id} />
    </JudgeFrame>
  );
}
