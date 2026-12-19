import { StudentProfile } from "@/components/informatics/student-profile";
import { TrackView } from "@/components/informatics/track-view";
import { studentViewer } from "@/lib/informatics/guard";
import { getStudent } from "@/lib/informatics/students";
import { JudgeFrame, SignInGate } from "../gate";

export const metadata = { title: "Informatics · My profile", robots: { index: false } };

export default async function StudentProfilePage() {
  const [viewer, student] = await Promise.all([studentViewer(), getStudent()]);
  if (!viewer || !student) return <SignInGate />;
  return (
    <JudgeFrame>
      <TrackView kind="profile_view" />
      <StudentProfile viewer={viewer} student={student} />
    </JudgeFrame>
  );
}
