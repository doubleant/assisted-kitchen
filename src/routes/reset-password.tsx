import { createFileRoute } from "@tanstack/react-router";
import { PasswordRecovery } from "@/components/password-recovery";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — What's In My Kitchen" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  return (
    <main className="min-h-screen px-5 py-12 md:py-16">
      <PasswordRecovery />
    </main>
  );
}
