import { PageTitle } from "@/components/rep/rep-shell";
import { TeacherEditor } from "@/components/rep/teacher-editor";
import { getLocale } from "@/lib/i18n/server";

export default async function NewTeacherPage() {
  const ru = (await getLocale()) === "ru";
  return (
    <>
      <PageTitle eyebrow={ru ? "Учителя" : "Teachers"} title={ru ? "Новый учитель" : "Add a teacher"} />
      <TeacherEditor />
    </>
  );
}
