import { ChevronRight, Plus } from "lucide-react";
import { PageTitle } from "@/components/rep/rep-shell";
import { StatusPill } from "@/components/rep/status-pill";
import { getCurrentEdition } from "@/lib/editions";
import { Link } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";
import { requireRep } from "@/lib/reps/auth";
import { loadGroup, payables } from "@/lib/reps/payments";
import { STUDENTS_PER_FREE_TEACHER, freeTeacherIds, money, repPrices } from "@/lib/reps/pricing";

const T = {
  en: {
    eyebrow: "Your teachers",
    title: "Teachers",
    add: "Add teacher",
    rule: (price: number) => `${money(price)} per teacher. One teacher is free for every ${STUDENTS_PER_FREE_TEACHER} paid students.`,
    progress: (paid: number, left: number) => `${paid} students paid so far — ${left} more for the next free place.`,
    none: "No teachers yet",
    noneLead: "Add the teachers who travel with your group.",
  },
  ru: {
    eyebrow: "Ваши учителя",
    title: "Учителя",
    add: "Добавить учителя",
    rule: (price: number) => `${money(price)} за учителя. На каждые ${STUDENTS_PER_FREE_TEACHER} оплаченных учеников — один учитель бесплатно.`,
    progress: (paid: number, left: number) => `Оплачено учеников: ${paid}. До следующего бесплатного места: ${left}.`,
    none: "Учителей пока нет",
    noneLead: "Добавьте учителей, которые едут с вашей группой.",
  },
};

export default async function TeachersPage() {
  const rep = await requireRep();
  const t = T[await getLocale()];
  const group = await loadGroup(rep.id, getCurrentEdition().slug);
  const { students, teachers } = payables(group);
  const paid = students.filter((s) => s.paid).length;
  const free = freeTeacherIds(teachers, paid);
  const teacherPrice = repPrices(rep).teacher;

  return (
    <>
      <PageTitle
        eyebrow={t.eyebrow}
        title={t.title}
        action={
          <Link href="/teachers/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-ivory hover:bg-gate-700">
            <Plus className="h-4 w-4" /> {t.add}
          </Link>
        }
      />
      <p className="mb-4 text-[14px] text-ink-2">
        {t.rule(teacherPrice)} <span className="text-ink-3">{t.progress(paid, STUDENTS_PER_FREE_TEACHER - (paid % STUDENTS_PER_FREE_TEACHER))}</span>
      </p>
      <div className="overflow-hidden rounded-[1.5rem] border border-line bg-white">
        {group.teachers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <p className="font-serif text-2xl text-ink">{t.none}</p>
            <p className="text-[13px] text-ink-3">{t.noneLead}</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {group.teachers.map((x) => {
              const isFree = free.has(x.id);
              return (
                <li key={x.id}>
                  <Link href={`/teachers/${x.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 hover:bg-ivory/60">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[14px] font-semibold text-ink">{x.firstName} {x.lastName}</span>
                      <span className="text-[12px] text-ink-3">{x.school} · {x.country}</span>
                    </span>
                    <span className="text-[13px] font-semibold tabular-nums text-ink">{money(isFree ? 0 : (x.amountCents ?? teacherPrice))}</span>
                    <StatusPill state={x.paidAt ? "paid" : isFree ? "free" : "unpaid"} />
                    <ChevronRight className="h-4 w-4 text-ink-3" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
