import { SubmissionsTable } from "@/components/informatics/submissions-table";
import { requireJudgeAccess } from "@/lib/informatics/guard";

export const metadata = { title: "Informatics · My submissions" };

export default async function InformaticsSubmissionsPage() {
  return <SubmissionsTable viewer={await requireJudgeAccess()} />;
}
