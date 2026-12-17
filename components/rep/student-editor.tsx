"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApplicationForm } from "@/components/apply/application-form";
import { repRemoveStudent, type SubmitResult } from "@/lib/actions/applications";
import { useLocale } from "@/lib/i18n/client";
import { localizePath } from "@/lib/i18n/config";

type Initial = Parameters<typeof ApplicationForm>[0]["initial"];

const T = {
  en: {
    save: "Save changes",
    add: "Add student",
    saved: "Changes saved",
    added: (ref: string) => `Student added · ${ref}`,
    confirm: "Remove this student from your list?",
    removed: "Student removed",
    remove: "Remove student",
    removeFailed: "Couldn't remove: a payment for this student may already be completed or on an open invoice.",
  },
  ru: {
    save: "Сохранить изменения",
    add: "Добавить ученика",
    saved: "Изменения сохранены",
    added: (ref: string) => `Ученик добавлен · ${ref}`,
    confirm: "Удалить этого ученика из списка?",
    removed: "Ученик удалён",
    remove: "Удалить ученика",
    removeFailed: "Не удалось удалить: возможно, оплата за ученика уже прошла или выставлен счёт.",
  },
};

/**
 * Add/edit wrapper. A new student opens on their own page, where accompanying
 * parents and the payment link are; an edited one returns to the list.
 */
export function StudentEditor({
  submit,
  initial,
  studentId,
  removable,
}: {
  submit: (values: unknown) => Promise<SubmitResult>;
  initial?: Initial;
  studentId?: number;
  /** False once anyone in the family is paid for. */
  removable?: boolean;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = T[locale];
  const [pending, start] = useTransition();
  const addedId = useRef<number | undefined>(undefined);
  const list = localizePath("/students", locale);

  return (
    <div className="flex flex-col gap-6">
      <ApplicationForm
        mode="rep"
        initial={initial}
        submit={async (values) => {
          const res = await submit(values);
          if (res.ok) addedId.current = res.id;
          return res;
        }}
        submitLabel={studentId ? t.save : t.add}
        onSaved={(ref) => {
          toast.success(studentId ? t.saved : t.added(ref));
          router.push(addedId.current ? `${list}/${addedId.current}` : list);
          router.refresh();
        }}
      />
      {studentId && removable && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(t.confirm)) return;
            start(async () => {
              if (!(await repRemoveStudent(studentId)).ok) return void toast.error(t.removeFailed);
              toast.success(t.removed);
              router.push(list);
              router.refresh();
            });
          }}
          className="inline-flex w-fit items-center gap-2 self-end rounded-full px-4 py-2 text-[13px] font-semibold text-[#b03030] hover:bg-[#b03030]/10"
        >
          <Trash2 className="h-4 w-4" /> {t.remove}
        </button>
      )}
    </div>
  );
}
