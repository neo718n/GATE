"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PersonForm, type PersonValues } from "@/components/rep/person-form";
import { repRemoveTeacher, repSaveTeacher } from "@/lib/actions/rep-people";
import { useLocale } from "@/lib/i18n/client";
import { localizePath } from "@/lib/i18n/config";

const T = {
  en: {
    add: "Add teacher",
    save: "Save changes",
    saved: "Teacher saved",
    remove: "Remove teacher",
    confirm: "Remove this teacher from your list?",
    removed: "Teacher removed",
    failed: "Couldn't remove: the payment may already be completed or on an open invoice.",
  },
  ru: {
    add: "Добавить учителя",
    save: "Сохранить",
    saved: "Данные учителя сохранены",
    remove: "Удалить учителя",
    confirm: "Удалить этого учителя из списка?",
    removed: "Учитель удалён",
    failed: "Не удалось удалить: возможно, оплата уже прошла или выставлен счёт.",
  },
};

export function TeacherEditor({ teacherId, initial, paid }: { teacherId?: number; initial?: PersonValues; paid?: boolean }) {
  const locale = useLocale();
  const t = T[locale];
  const router = useRouter();
  const [pending, start] = useTransition();
  const back = () => {
    router.push(localizePath("/teachers", locale));
    router.refresh();
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="rounded-[2rem] border border-line bg-white p-6 md:p-10">
        <PersonForm
          kind="teacher"
          initial={initial}
          submit={repSaveTeacher.bind(null, teacherId ?? null)}
          submitLabel={teacherId ? t.save : t.add}
          onSaved={() => {
            toast.success(t.saved);
            back();
          }}
        />
      </div>
      {teacherId && !paid && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(t.confirm)) return;
            start(async () => {
              if (!(await repRemoveTeacher(teacherId)).ok) return void toast.error(t.failed);
              toast.success(t.removed);
              back();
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
