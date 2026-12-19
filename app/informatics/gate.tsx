import { StudentSignIn } from "@/components/informatics/student-sign-in";
import { TrackView } from "@/components/informatics/track-view";

/** Shown instead of a page when no student is signed in; signing in reloads the same page. */
export function SignInGate() {
  return (
    <div className="relative flex min-h-[calc(100vh-8rem)] items-center justify-center overflow-hidden px-5 py-16">
      <TrackView kind="gate_view" />
      <div className="gold-aura pointer-events-none absolute inset-0" />
      <div className="tech-grid pointer-events-none absolute inset-0" />
      <div className="relative flex w-full justify-center">
        <StudentSignIn />
      </div>
    </div>
  );
}

export function JudgeFrame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  // The shared judge views set their own max width; centre them here.
  // `wide` is the problem workspace: nearly full width, tight vertical padding.
  return wide ? (
    <div className="mx-auto w-full max-w-[1680px] px-4 py-5 md:px-6">{children}</div>
  ) : (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 md:py-14 [&>*]:mx-auto">{children}</div>
  );
}
