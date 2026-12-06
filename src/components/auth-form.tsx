import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type AuthMode = "in" | "up" | "reset";

export function AuthForm({ initialMode = "in" }: { initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  const id = useId();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function switchMode(next: AuthMode) {
    if (pending.current) return;
    setMode(next);
    setPassword("");
    setMessage(null);
    setFailed(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage(null);
    setFailed(false);
    try {
      const address = email.trim();
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: new URL("/reset-password", window.location.origin).href,
        });
        if (!mounted.current) return;
        if (error) throw new Error("Couldn't send a reset link right now. Please try again later.");
        setMessage(
          "If an account exists for this email, you'll receive a password reset link. Check your inbox and spam folder.",
        );
      } else if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (!mounted.current) return;
        if (error) throw error;
        setPassword("");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (!mounted.current) return;
        if (error) throw error;
        setPassword("");
        if (!data.session)
          setMessage(
            "If confirmation is needed, check your email. If you already have an account, sign in or use Forgot password.",
          );
      }
    } catch (error) {
      if (!mounted.current) return;
      setFailed(true);
      setMessage(
        mode === "reset"
          ? "Couldn't send a reset link right now. Please try again later."
          : error instanceof Error
            ? error.message
            : "We couldn't complete that request. Please try again.",
      );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-md rounded-2xl border bg-card p-6 shadow-sm">
      <h2 className="font-display text-2xl text-card-foreground">
        {mode === "in"
          ? "Sign in to your kitchen"
          : mode === "up"
            ? "Create your kitchen"
            : "Reset your password"}
      </h2>
      {mode === "reset" && (
        <p className="mt-3 text-sm text-muted-foreground">
          Enter your account email to request a password reset link.
        </p>
      )}
      <label htmlFor={`${id}-email`} className="mt-5 mb-2 block font-semibold text-card-foreground">
        Email
      </label>
      <Input
        id={`${id}-email`}
        type="email"
        autoComplete="email"
        required
        disabled={busy}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className="h-auto bg-background p-3"
      />
      {mode !== "reset" && (
        <>
          <label
            htmlFor={`${id}-password`}
            className="mt-4 mb-2 block font-semibold text-card-foreground"
          >
            Password
          </label>
          <Input
            id={`${id}-password`}
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            required
            minLength={6}
            disabled={busy}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-auto bg-background p-3"
          />
        </>
      )}
      {message && (
        <p role={failed ? "alert" : "status"} className="mt-4 text-sm text-foreground">
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy} className="mt-5 h-auto w-full py-3 font-semibold">
        {busy
          ? "Please wait…"
          : mode === "in"
            ? "Sign in"
            : mode === "up"
              ? "Sign up"
              : "Send reset link"}
      </Button>
      {mode === "in" && (
        <Button
          type="button"
          variant="link"
          disabled={busy}
          onClick={() => switchMode("reset")}
          className="mt-2 w-full"
        >
          Forgot password?
        </Button>
      )}
      {initialMode === "reset" && mode === "reset" ? (
        <Button asChild variant="link" className="mt-2 w-full">
          <a href="/">Back to sign in</a>
        </Button>
      ) : (
        <Button
          type="button"
          variant="link"
          disabled={busy}
          onClick={() => switchMode(mode === "in" ? "up" : "in")}
          className="mt-2 w-full"
        >
          {mode === "in"
            ? "New here? Create an account"
            : mode === "up"
              ? "Already have an account? Sign in"
              : "Back to sign in"}
        </Button>
      )}
    </form>
  );
}
