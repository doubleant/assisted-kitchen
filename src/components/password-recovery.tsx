import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthForm } from "@/components/auth-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

function hasRecoveryLinkError(): boolean {
  if (typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  return [url.searchParams, hash].some((params) =>
    ["error", "error_code", "error_description"].some((key) => params.has(key)),
  );
}

function usableSession(session: Session | null): Session | null {
  return session && (session.expires_at === undefined || session.expires_at > Date.now() / 1000)
    ? session
    : null;
}

export function PasswordRecovery() {
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  const [session, setSession] = useState<Session | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [invalidReason, setInvalidReason] = useState(
    "This reset link is missing, expired, or no longer valid. Request a new link below.",
  );
  const pending = useRef(false);
  const mounted = useRef(true);
  const invalidations = useRef(0);
  const recoveryRejected = useRef(false);
  const id = useId();

  useEffect(() => {
    mounted.current = true;
    let active = true;
    let initialized = false;
    // Read the redirect before touching the lazy auth client: initialization may clear its URL.
    let rejected = hasRecoveryLinkError();
    let observedSession: Session | null = null;
    let observedEvent = false;
    const invalidate = () => {
      rejected = true;
      recoveryRejected.current = true;
      invalidations.current += 1;
      if (active) {
        setSession(null);
        setStatus("invalid");
        setPassword("");
        setConfirmation("");
      }
    };
    if (rejected) {
      invalidate();
      return () => {
        active = false;
        mounted.current = false;
      };
    }

    const showSession = (candidate: Session | null) => {
      const nextSession = usableSession(candidate);
      setSession(nextSession);
      setStatus(nextSession ? "ready" : "invalid");
      if (!nextSession) {
        invalidations.current += 1;
        setPassword("");
        setConfirmation("");
      }
    };

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      observedSession = nextSession;
      observedEvent = true;
      // Keep this callback synchronous; initialize/getSession below wait outside the callback.
      if (!active || rejected || recoveryRejected.current || !initialized) return;
      showSession(nextSession);
    });

    void (async () => {
      try {
        // getSession alone can return an old session after a failed recovery link.
        // The cached initialization error must take precedence over that session.
        const result = await supabase.auth.initialize();
        if (!active) return;
        if (result.error) {
          invalidate();
          return;
        }
        const { data: current, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error) {
          invalidate();
          return;
        }
        const nextSession = observedEvent ? observedSession : current.session;
        initialized = true;
        showSession(nextSession);
      } catch {
        invalidate();
      }
    })();

    return () => {
      active = false;
      mounted.current = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || status !== "ready" || !session || saved) return;
    if (!usableSession(session)) {
      setSession(null);
      setStatus("invalid");
      setPassword("");
      setConfirmation("");
      return;
    }
    setMessage(null);
    if (password.length < 8) {
      setMessage("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirmation) {
      setMessage("Your passwords don't match. Please enter them again.");
      return;
    }
    pending.current = true;
    setBusy(true);
    const invalidation = invalidations.current;
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (!mounted.current || invalidation !== invalidations.current) return;
      if (error) throw error;
      setPassword("");
      setConfirmation("");
      setSaved(true);
    } catch (error) {
      if (!mounted.current || invalidation !== invalidations.current) return;
      const code =
        error !== null && typeof error === "object" && "code" in error ? error.code : undefined;
      if (
        typeof code === "string" &&
        [
          "current_password_required",
          "reauthentication_needed",
          "reauthentication_not_valid",
          "session_not_found",
          "bad_jwt",
        ].includes(code)
      ) {
        recoveryRejected.current = true;
        setInvalidReason(
          "For your security, request a new reset link before changing your password.",
        );
        setSession(null);
        setStatus("invalid");
        setPassword("");
        setConfirmation("");
        return;
      }
      setMessage(
        error instanceof Error
          ? error.message
          : "Couldn't update your password. Please request a new reset link and try again.",
      );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  if (saved)
    return (
      <section className="mx-auto max-w-md rounded-2xl border bg-card p-6 shadow-sm">
        <h2 className="font-display text-2xl text-card-foreground">Password updated</h2>
        <p role="status" className="mt-3 text-sm text-foreground">
          Your new password is ready. Your kitchen and saved recipes are unchanged.
        </p>
        <Button asChild className="mt-5 w-full">
          <a href="/">Go to kitchen</a>
        </Button>
      </section>
    );
  if (status === "checking")
    return (
      <p role="status" className="text-center text-muted-foreground">
        Checking your reset link…
      </p>
    );
  if (status === "invalid")
    return (
      <div className="mx-auto max-w-md space-y-4">
        <p role="alert" className="text-sm text-foreground">
          {invalidReason}
        </p>
        <AuthForm initialMode="reset" />
      </div>
    );

  return (
    <form onSubmit={submit} className="mx-auto max-w-md rounded-2xl border bg-card p-6 shadow-sm">
      <h2 className="font-display text-2xl text-card-foreground">Choose a new password</h2>
      {session?.user.email && (
        <p className="mt-3 break-words text-sm text-foreground">
          Updating the password for <span className="font-semibold">{session.user.email}</span>.
        </p>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        Use at least 8 characters. Your account may require additional password rules.
      </p>
      <label
        htmlFor={`${id}-password`}
        className="mt-5 mb-2 block font-semibold text-card-foreground"
      >
        New password
      </label>
      <Input
        id={`${id}-password`}
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        disabled={busy}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="h-auto bg-background p-3"
      />
      <label
        htmlFor={`${id}-confirmation`}
        className="mt-4 mb-2 block font-semibold text-card-foreground"
      >
        Confirm new password
      </label>
      <Input
        id={`${id}-confirmation`}
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        disabled={busy}
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        className="h-auto bg-background p-3"
      />
      {message && (
        <p role="alert" className="mt-4 text-sm text-foreground">
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy} className="mt-5 h-auto w-full py-3 font-semibold">
        {busy ? "Updating password…" : "Save new password"}
      </Button>
    </form>
  );
}
