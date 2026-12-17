import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { PageTitle } from "@/components/rep/rep-shell";
import { TeacherEditor } from "@/components/rep/teacher-editor";
import { db } from "@/lib/db";
import { repTeachers } from "@/lib/db/schema";
import { getLocale } from "@/lib/i18n/server";
import { requireRep } from "@/lib/reps/auth";

export default async function EditTeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const rep = await requireRep();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const teacher = await db.query.repTeachers.findFirst({
    where: and(eq(repTeachers.id, id), eq(repTeachers.representativeId, rep.id), isNull(repTeachers.cancelledAt)),
  });
  if (!teacher) notFound();
  const { firstName, lastName, dateOfBirth, gender, phone, email, country, school } = teacher;

  return (
    <>
      <PageTitle eyebrow={(await getLocale()) === "ru" ? "Учителя" : "Teachers"} title={`${firstName} ${lastName}`} />
      <TeacherEditor
        teacherId={id}
        paid={!!teacher.paidAt}
        initial={{ firstName, lastName, dateOfBirth, gender, phone, email, country, school }}
      />
    </>
  );
}
