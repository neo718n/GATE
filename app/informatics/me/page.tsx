import { StudentProfile } from "@/components/informatics/student-profile";
import { studentViewer } from "@/lib/informatics/guard";
import { getStudent } from "@/lib/informatics/students";
import { JudgeFrame, SignInGate } from "../gate";

export const metadata = { title: "Informatics · My profile", robots: { index: false } };

export default async function StudentProfilePage() {
  const [viewer, student] = await Promise.all([studentViewer(), getStudent()]);
  if (!viewer || !student) return <SignInGate />;
  return (
    <JudgeFrame>
      <StudentProfile viewer={viewer} student={student} />
    </JudgeFrame>
  );
}
