import React, { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, Laptop, Loader2, Moon, ShieldCheck, Sun } from "lucide-react";
import { RagLogo } from "../components/common/RagLogo";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { api } from "../services/api";

type AuthMode = "login" | "register";

const GoogleIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const LoginScreen: React.FC = () => {
  const { login, register, googleEnabled } = useAuth();
  const { theme, setTheme } = useTheme();

  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("auth_error");
    if (oauthError) {
      setError(oauthError);
      params.delete("auth_error");
      const next = params.toString();
      const newUrl = `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", newUrl);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (mode === "register" && !fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (password.length < (mode === "register" ? 8 : 1)) {
      setError(
        mode === "register"
          ? "Password must be at least 8 characters long."
          : "Please enter your password."
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(trimmedEmail, password);
      } else {
        await register(fullName.trim(), trimmedEmail, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    if (!googleEnabled) {
      setError(
        "Google OAuth is not configured on this server yet. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env."
      );
      return;
    }
    window.location.href = api.getGoogleLoginUrl();
  };

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      {/* Top minimal bar */}
      <header className="h-14 border-b border-hairline bg-shell px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5 select-none">
          <RagLogo size={26} />
          <span className="text-[15px] font-medium tracking-[-0.01em] text-ink">
            RAG Studio
          </span>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-lg bg-raised border border-hairline"
          role="group"
          aria-label="Theme"
        >
          {[
            { id: "light" as const, label: "Light", icon: Sun },
            { id: "dark" as const, label: "Dark", icon: Moon },
            { id: "system" as const, label: "System", icon: Laptop },
          ].map((option) => {
            const Icon = option.icon;
            const isSelected = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setTheme(option.id)}
                title={`${option.label} theme`}
                aria-label={`${option.label} theme`}
                aria-pressed={isSelected}
                className={`w-7 h-7 flex items-center justify-center rounded-[6px] transition-[background-color,color] duration-150 ${
                  isSelected
                    ? "bg-[var(--active-row-bg)] text-ink shadow-[var(--active-row-shadow)]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            );
          })}
        </div>
      </header>

      {/* Main auth card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[420px] surface-card p-6 sm:p-7 animate-enter">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink">
                {mode === "login" ? "Sign in to RAG Studio" : "Create your account"}
              </h1>
              <p className="text-[13px] text-ink-secondary mt-1">
                {mode === "login"
                  ? "Access your pipelines, datasets, and audit logs."
                  : "Start experimenting with auditable RAG workflows."}
              </p>
            </div>
          </div>

          {/* Mode switch */}
          <div
            className="grid grid-cols-2 p-1 rounded-lg bg-raised border border-hairline mb-5"
            role="tablist"
            aria-label="Authentication mode"
          >
            {(
              [
                { id: "login", label: "Sign in" },
                { id: "register", label: "Create account" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                }}
                className={`h-8 rounded-[6px] text-[13px] font-medium transition-[background-color,color] duration-150 ${
                  mode === tab.id
                    ? "bg-[var(--active-row-bg)] text-ink shadow-[var(--active-row-shadow)]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-3 py-2.5 rounded-lg bg-[var(--semantic-negative-soft)] border border-[var(--semantic-negative-border)] text-[var(--semantic-negative)] text-[13px] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          {/* Google OAuth button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            className={`btn-secondary w-full h-10 mb-4 ${!googleEnabled ? "opacity-75" : ""}`}
            title={
              googleEnabled
                ? "Sign in using Google OAuth 2.0"
                : "Configure GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env to enable"
            }
          >
            <GoogleIcon />
            <span>Continue with Google</span>
            {!googleEnabled && (
              <span className="ml-auto font-mono text-[10px] text-ink-muted uppercase">
                Setup needed
              </span>
            )}
          </button>

          <div className="flex items-center gap-3 mb-4">
            <span className="flex-1 h-px bg-hairline" />
            <span className="text-[11px] uppercase tracking-wider text-ink-muted">
              or email
            </span>
            <span className="flex-1 h-px bg-hairline" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-full-name"
                  className="block text-[12px] font-medium text-ink-secondary mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="auth-full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="input-field w-full"
                  disabled={submitting}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[12px] font-medium text-ink-secondary mb-1.5"
              >
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field w-full"
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[12px] font-medium text-ink-secondary mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimum 8 characters" : "Enter your password"}
                  className="input-field w-full pr-10"
                  disabled={submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-md text-ink-muted hover:text-ink transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full h-10 mt-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === "login" ? "Sign in" : "Create account"}</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-hairline flex items-center gap-2 text-[12px] text-ink-muted">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" strokeWidth={1.5} />
            <span>
              Protected with Argon2id password hashing, HttpOnly sessions, and activity audit logs.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
