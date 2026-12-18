import { SubmissionsTable } from "@/components/informatics/submissions-table";
import { studentViewer } from "@/lib/informatics/guard";
import { JudgeFrame, SignInGate } from "../gate";

export const metadata = { title: "Informatics · My submissions", robots: { index: false } };

export default async function StudentSubmissionsPage() {
  const viewer = await studentViewer();
  if (!viewer) return <SignInGate />;
  return (
    <JudgeFrame>
      <SubmissionsTable viewer={viewer} />
    </JudgeFrame>
  );
}
