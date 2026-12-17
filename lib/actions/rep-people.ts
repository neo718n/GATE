"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { accompanyingParents, applications, repTeachers } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { getLocale } from "@/lib/i18n/server";
import { payUrl } from "@/lib/portal-urls";
import { requireRep } from "@/lib/reps/auth";
import { releasePayments } from "@/lib/reps/payments";
import { fieldErrors, parentSchema, teacherSchema } from "@/lib/reps/validation";

export type PersonResult = { ok: true } | { ok: false; errors: Record<string, string> };

const notFound = async (): Promise<PersonResult> => ({
  ok: false,
  errors: { form: (await getLocale()) === "ru" ? "Запись не найдена." : "Not found." },
});

const ownStudent = (repId: number, id: number) =>
  db.query.applications.findFirst({
    where: and(eq(applications.id, id), eq(applications.representativeId, repId), ne(applications.status, "cancelled")),
  });

/* ───────────────────────── Accompanying parents ───────────────────────── */

async function ownParent(repId: number, id: number) {
  const parent = await db.query.accompanyingParents.findFirst({
    where: and(eq(accompanyingParents.id, id), isNull(accompanyingParents.cancelledAt)),
    with: { application: { columns: { representativeId: true } } },
  });
  return parent?.application.representativeId === repId ? parent : undefined;
}

/** Adds a parent to a student, or updates one when `parentId` is given. */
export async function repSaveParent(studentId: number, parentId: number | null, raw: unknown): Promise<PersonResult> {
  const rep = await requireRep();
  const parsed = parentSchema(await getLocale()).safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const values = { ...parsed.data, email: parsed.data.email || null };

  if (parentId !== null) {
    const parent = await ownParent(rep.id, parentId);
    if (!parent || parent.applicationId !== studentId) return notFound();
    await db.update(accompanyingParents).set(values).where(eq(accompanyingParents.id, parentId));
  } else {
    if (!(await ownStudent(rep.id, studentId))) return notFound();
    await db.insert(accompanyingParents).values({ ...values, applicationId: studentId });
  }
  revalidatePath("/rep", "layout");
  return { ok: true };
}

export async function repRemoveParent(id: number): Promise<{ ok: boolean }> {
  const rep = await requireRep();
  if (!(await ownParent(rep.id, id))) return { ok: false };
  if (!(await releasePayments({ students: [], parents: [id], teachers: [] }))) return { ok: false };
  const [removed] = await db
    .update(accompanyingParents)
    .set({ cancelledAt: new Date() })
    .where(and(eq(accompanyingParents.id, id), isNull(accompanyingParents.paidAt)))
    .returning({ id: accompanyingParents.id });
  revalidatePath("/rep", "layout");
  return { ok: !!removed };
}

/* ───────────────────────── Teachers ───────────────────────── */

/** Adds a teacher, or updates one when `teacherId` is given. */
export async function repSaveTeacher(teacherId: number | null, raw: unknown): Promise<PersonResult> {
  const rep = await requireRep();
  const parsed = teacherSchema(await getLocale()).safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  if (teacherId !== null) {
    const [updated] = await db
      .update(repTeachers)
      .set(parsed.data)
      .where(and(eq(repTeachers.id, teacherId), eq(repTeachers.representativeId, rep.id), isNull(repTeachers.cancelledAt)))
      .returning({ id: repTeachers.id });
    if (!updated) return notFound();
  } else {
    await db
      .insert(repTeachers)
      .values({ ...parsed.data, representativeId: rep.id, editionSlug: getCurrentEdition().slug });
  }
  revalidatePath("/rep", "layout");
  return { ok: true };
}

export async function repRemoveTeacher(id: number): Promise<{ ok: boolean }> {
  const rep = await requireRep();
  const own = and(eq(repTeachers.id, id), eq(repTeachers.representativeId, rep.id));
  if (!(await db.query.repTeachers.findFirst({ where: own }))) return { ok: false };
  if (!(await releasePayments({ students: [], parents: [], teachers: [id] }))) return { ok: false };
  const [removed] = await db
    .update(repTeachers)
    .set({ cancelledAt: new Date() })
    .where(and(own, isNull(repTeachers.paidAt)))
    .returning({ id: repTeachers.id });
  revalidatePath("/rep", "layout");
  return { ok: !!removed };
}

/* ───────────────────────── Payment link ───────────────────────── */

/** The student's permanent payment link, created the first time it is asked for. */
export async function repPaymentLink(studentId: number): Promise<{ url: string } | null> {
  const rep = await requireRep();
  const student = await ownStudent(rep.id, studentId);
  if (!student) return null;
  if (student.payToken) return { url: payUrl(student.payToken) };
  await db
    .update(applications)
    .set({ payToken: randomBytes(18).toString("base64url") })
    .where(and(eq(applications.id, studentId), isNull(applications.payToken)));
  const fresh = await ownStudent(rep.id, studentId);
  return fresh?.payToken ? { url: payUrl(fresh.payToken) } : null;
}
