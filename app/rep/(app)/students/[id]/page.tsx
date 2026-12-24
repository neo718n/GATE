import { notFound } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { accompanyingParents, applications } from "@/lib/db/schema";
import { requireRep } from "@/lib/reps/auth";
import { PageTitle } from "@/components/rep/rep-shell";
import { StudentEditor } from "@/components/rep/student-editor";
import { ResultCard } from "@/components/rep/results";
import { getLocale } from "@/lib/i18n/server";
import { publishedResult } from "@/lib/results/queries";
import { ParentsPanel, PaymentLinkCard } from "@/components/rep/student-extras";
import { repUpdateStudent } from "@/lib/actions/applications";
import { payUrl } from "@/lib/portal-urls";
import { repPrices } from "@/lib/reps/pricing";

export default async function EditStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const rep = await requireRep();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const s = await db.query.applications.findFirst({
    where: and(eq(applications.id, id), eq(applications.representativeId, rep.id)),
    with: { parents: { where: isNull(accompanyingParents.cancelledAt), orderBy: asc(accompanyingParents.id) } },
  });
  if (!s || s.status === "cancelled") notFound();
  const result = await publishedResult(s.id, s.editionSlug);
  const unpaidParents = s.parents.filter((p) => !p.paidAt).length;
  const prices = repPrices(rep);
  const dueCents = (s.status === "paid" ? 0 : prices.student) + unpaidParents * prices.parent;

  return (
    <>
      <PageTitle eyebrow={s.reference} title={`${s.firstName} ${s.lastName}`} />
      {result && <ResultCard result={result} locale={await getLocale()} />}
      <div className="mb-8 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <ParentsPanel
          studentId={s.id}
          parentPrice={prices.parent}
          parents={s.parents.map((p) => ({
            id: p.id,
            paid: !!p.paidAt,
            firstName: p.firstName,
            lastName: p.lastName,
            dateOfBirth: p.dateOfBirth,
            gender: p.gender,
            phone: p.phone,
            email: p.email ?? "",
          }))}
        />
        <PaymentLinkCard studentId={s.id} initialUrl={s.payToken ? payUrl(s.payToken) : null} dueCents={dueCents} />
      </div>
      <StudentEditor
        studentId={s.id}
        removable={s.status !== "paid" && unpaidParents === s.parents.length}
        submit={repUpdateStudent.bind(null, s.id)}
        initial={{
          firstName: s.firstName,
          lastName: s.lastName,
          dateOfBirth: s.dateOfBirth,
          gender: s.gender === "female" ? "female" : "male",
          country: s.country,
          city: s.city,
          school: s.school,
          grade: s.grade,
          subject: s.subject,
          email: s.email,
          contactMethod: s.contactMethod,
          contactValue: s.contactMethod === "email" ? "" : s.contactValue,
          guardianName: s.guardianName,
          guardianPhone: s.guardianPhone,
          confirmAccuracy: true,
          confirmTerms: true,
          confirmGuardian: true,
        }}
      />
    </>
  );
}
