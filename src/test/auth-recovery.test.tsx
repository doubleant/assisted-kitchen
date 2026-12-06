import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "@/components/auth-form";
import { PasswordRecovery } from "@/components/password-recovery";

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: mocks } }));

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void;
let listeners: Set<AuthListener>;
const session = {
  access_token: "test-access-token",
  refresh_token: "test-refresh-token",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user: { id: "existing-kitchen-user", email: "chef@example.com" },
} as Session;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function emitAuth(event: AuthChangeEvent, next: Session | null) {
  act(() => listeners.forEach((callback) => callback(event, next)));
}

function fillPasswords(password = "A-new-kitchen-password-27", confirm = password) {
  fireEvent.change(screen.getByLabelText(/^New password$/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/^Confirm new password$/i), { target: { value: confirm } });
}

beforeEach(() => {
  vi.resetAllMocks();
  listeners = new Set();
  window.history.replaceState({}, "", "/");
  mocks.initialize.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session }, error: null });
  mocks.onAuthStateChange.mockImplementation((callback: AuthListener) => {
    listeners.add(callback);
    return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
  });
  mocks.signInWithPassword.mockResolvedValue({ data: { session }, error: null });
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  mocks.updateUser.mockResolvedValue({ data: { user: session.user }, error: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("Account access and reset requests", () => {
  it("keeps password sign-in available for an existing account", async () => {
    render(<AuthForm />);
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "chef@example.com" } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: "Original-password-27" } });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "chef@example.com", password: "Original-password-27",
    }));
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("sends a deliberate reset request to the current site's recovery page", async () => {
    window.history.replaceState({}, "", "/?next=https://untrusted.example");
    render(<AuthForm />);
    fireEvent.click(screen.getByRole("button", { name: /Forgot password/i }));
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "  chef@example.com  " } });
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Send reset link/i }));

    await waitFor(() => expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "chef@example.com",
      { redirectTo: `${window.location.origin}/reset-password` },
    ));
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/if.*account/i)).toBeVisible();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("prevents duplicate reset requests while the first request is pending", async () => {
    const request = deferred<{ data: object; error: null }>();
    mocks.resetPasswordForEmail.mockReturnValue(request.promise);
    render(<AuthForm initialMode="reset" />);
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "chef@example.com" } });
    const button = screen.getByRole("button", { name: /Send reset link/i });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledTimes(1);

    await act(async () => request.resolve({ data: {}, error: null }));
    await waitFor(() => expect(button).toBeEnabled());
  });

  it("allows retry after a reset request fails unexpectedly", async () => {
    mocks.resetPasswordForEmail.mockRejectedValueOnce(new Error("Network unavailable"));
    render(<AuthForm initialMode="reset" />);
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "chef@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Send reset link/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /Send reset link/i })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: /Send reset link/i }));
    await waitFor(() => expect(mocks.resetPasswordForEmail).toHaveBeenCalledTimes(2));
  });

  it("does not promise a confirmation email was sent after an ambiguous signup response", async () => {
    render(<AuthForm initialMode="up" />);
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: "chef@example.com" } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: "A-new-password-27" } });
    fireEvent.click(screen.getByRole("button", { name: /^Sign up$/i }));

    await screen.findByText(/already.*account/i, { selector: "p" });
    expect(mocks.signUp).toHaveBeenCalledTimes(1);
    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("Password recovery", () => {
  it("checks link initialization before allowing a stored session to change a password", async () => {
    const initialization = deferred<{ error: null }>();
    mocks.initialize.mockReturnValue(initialization.promise);
    render(<PasswordRecovery />);
    emitAuth("INITIAL_SESSION", session);
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();

    await act(async () => initialization.resolve({ error: null }));
    expect(await screen.findByLabelText(/^New password$/i)).toBeVisible();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("updates only the current account password after the user confirms it", async () => {
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords();
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));

    await waitFor(() => expect(mocks.updateUser).toHaveBeenCalledWith({ password: "A-new-kitchen-password-27" }));
    expect(mocks.updateUser).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("link", { name: /Go to.*kitchen/i })).toHaveAttribute("href", "/");
    expect(screen.queryByDisplayValue("A-new-kitchen-password-27")).not.toBeInTheDocument();
    expect(mocks.signUp).not.toHaveBeenCalled();
  });

  it("does not submit mismatched passwords", async () => {
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords("A-new-kitchen-password-27", "A-different-password-27");
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));

    expect(await screen.findByText(/passwords.*match/i)).toBeVisible();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it.each([
    "/reset-password#error=access_denied&error_code=otp_expired&error_description=Expired",
    "/reset-password?error=access_denied&error_code=otp_expired",
  ])("rejects an explicit expired-link error despite an existing session (%s)", async (url) => {
    window.history.replaceState({}, "", url);
    render(<PasswordRecovery />);
    emitAuth("INITIAL_SESSION", session);

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("rejects a cached initialization failure even after a session event", async () => {
    const initialization = deferred<{ error: { message: string; code: string } }>();
    mocks.initialize.mockReturnValue(initialization.promise);
    render(<PasswordRecovery />);
    emitAuth("INITIAL_SESSION", session);
    await act(async () => initialization.resolve({ error: { message: "Invalid token", code: "bad_jwt" } }));

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    emitAuth("TOKEN_REFRESHED", session);
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("offers a new reset request when the link has no authenticated session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<PasswordRecovery />);

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("offers a fresh reset link when the stored session has already expired", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: {
      ...session, expires_at: Math.floor(Date.now() / 1000) - 1,
    } }, error: null });
    render(<PasswordRecovery />);

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("rechecks expiration before submitting a new password", async () => {
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords();
    vi.spyOn(Date, "now").mockReturnValue((session.expires_at! + 1) * 1000);
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it.each(["current_password_required", "reauthentication_needed"])(
    "requests a new recovery link after %s without reusing the rejected session",
    async (code) => {
      mocks.updateUser.mockResolvedValueOnce({ data: { user: null }, error: { code, message: "Reauthentication required" } });
      render(<PasswordRecovery />);
      await screen.findByLabelText(/^New password$/i);
      fillPasswords();
      fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));

      expect(await screen.findByText(/For your security, request a new reset link/i)).toBeVisible();
      expect(screen.getByRole("button", { name: /Send reset link/i })).toBeVisible();
      emitAuth("TOKEN_REFRESHED", session);
      expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue("A-new-kitchen-password-27")).not.toBeInTheDocument();
      expect(mocks.updateUser).toHaveBeenCalledTimes(1);
    },
  );

  it("lets someone leave an invalid recovery link and sign in from the home page", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<PasswordRecovery />);

    expect(await screen.findByRole("link", { name: /Back to sign in/i })).toHaveAttribute("href", "/");
  });

  it("blocks password changes after the session ends", async () => {
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords();
    emitAuth("SIGNED_OUT", null);

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Save new password/i })).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("does not revive a signed-out session from a delayed initial session read", async () => {
    const initialSession = deferred<{ data: { session: Session }; error: null }>();
    mocks.getSession.mockReturnValue(initialSession.promise);
    render(<PasswordRecovery />);
    await waitFor(() => expect(mocks.getSession).toHaveBeenCalledTimes(1));
    emitAuth("SIGNED_OUT", null);

    await act(async () => initialSession.resolve({ data: { session }, error: null }));

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByLabelText(/^New password$/i)).not.toBeInTheDocument();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("does not report success when the session ends during a pending password update", async () => {
    const update = deferred<{ data: { user: Session["user"] }; error: null }>();
    mocks.updateUser.mockReturnValue(update.promise);
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords();
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));
    expect(mocks.updateUser).toHaveBeenCalledTimes(1);
    emitAuth("SIGNED_OUT", null);
    await act(async () => update.resolve({ data: { user: session.user }, error: null }));

    expect(await screen.findByRole("button", { name: /Send reset link/i })).toBeVisible();
    expect(screen.queryByRole("heading", { name: /Password updated/i })).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("A-new-kitchen-password-27")).not.toBeInTheDocument();
  });

  it("allows retry after a password update fails", async () => {
    mocks.updateUser.mockRejectedValueOnce(new Error("Network unavailable"));
    render(<PasswordRecovery />);
    await screen.findByLabelText(/^New password$/i);
    fillPasswords();
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /Save new password/i })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: /Save new password/i }));
    await waitFor(() => expect(mocks.updateUser).toHaveBeenCalledTimes(2));
  });
});
