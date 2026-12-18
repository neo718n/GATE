import { SubmissionDetail } from "@/components/informatics/submission-detail";
import { requireJudgeAccess } from "@/lib/informatics/guard";

export const metadata = { title: "Informatics · Submission" };

export default async function InformaticsSubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireJudgeAccess();
  return <SubmissionDetail viewer={viewer} rawId={(await params).id} />;
}
