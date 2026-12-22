import React, { useState } from "react";
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  KeyRound,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";

function PasswordInput({ id, value, onChange, placeholder, autoComplete, label, shown, onToggle }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <Lock
          className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          id={id}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
        >
          {shown ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export default function LoginScreen({
  onLoginEmail,
  onLoginCode,
  onSignup,
  signedOut = false,
}) {
  const [tab, setTab] = useState("signin"); // signin | signup
  const [useAccessCode, setUseAccessCode] = useState(false);

  // Sign in (email/password)
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Sign in (access code backup)
  const [accessCode, setAccessCode] = useState("");
  const [showAccessCode, setShowAccessCode] = useState(false);

  // Create account
  const [name, setName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [showInviteCode, setShowInviteCode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function switchTab(nextTab) {
    setTab(nextTab);
    setError("");
  }

  async function handleEmailSignIn(e) {
    e.preventDefault();
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !loginPassword) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await onLoginEmail(cleanEmail, loginPassword);
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCodeSignIn(e) {
    e.preventDefault();
    const cleanCode = accessCode.trim();
    if (!cleanCode) {
      setError("Please enter the coordinator access code.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await onLoginCode(cleanCode);
    } catch (err) {
      setError(err.message || "Invalid access code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = signupEmail.trim();
    const cleanInvite = inviteCode.trim();

    if (!cleanName) {
      setError("Please enter your full name.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (signupPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!cleanInvite) {
      setError("Please enter the coordinator invite code.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await onSignup({
        name: cleanName,
        email: cleanEmail,
        password: signupPassword,
        confirmPassword,
        inviteCode: cleanInvite,
      });
    } catch (err) {
      setError(err.message || "Could not create account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-indigo-50/50 to-slate-100 px-4 py-8">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-md border border-slate-200/90 p-6 sm:p-8">
        {/* Branding */}
        <div className="flex items-center gap-3 mb-5">
          <div className="h-11 w-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              ClassRescue
            </h1>
            <p className="text-sm text-slate-500">
              Resolve college timetable disruptions without clashes.
            </p>
          </div>
        </div>

        {signedOut && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>You have been signed out safely.</span>
          </div>
        )}

        {/* Two tabs: Sign in / Create account */}
        <div
          role="tablist"
          aria-label="Authentication options"
          className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 mb-5"
        >
          <button
            role="tab"
            type="button"
            aria-selected={tab === "signin"}
            onClick={() => switchTab("signin")}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              tab === "signin"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sign in
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "signup"}
            onClick={() => switchTab("signup")}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              tab === "signup"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create account
          </button>
        </div>

        {tab === "signin" ? (
          useAccessCode ? (
            <form onSubmit={handleCodeSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor="access-code"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Coordinator access code
                </label>
                <div className="relative">
                  <KeyRound
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="access-code"
                    type={showAccessCode ? "text" : "password"}
                    autoComplete="off"
                    autoFocus
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Enter access code"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode((v) => !v)}
                    aria-label={showAccessCode ? "Hide access code" : "Show access code"}
                    aria-pressed={showAccessCode}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                  >
                    {showAccessCode ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-sm py-2.5 px-4 shadow-sm transition"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {loading ? "Signing in..." : "Sign in"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setUseAccessCode(false);
                  setError("");
                }}
                className="w-full text-center text-xs font-medium text-indigo-600 hover:text-indigo-800 py-1 transition"
              >
                ← Back to email and password sign in
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <PasswordInput
                id="login-password"
                label="Password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                shown={showLoginPw}
                onToggle={() => setShowLoginPw((v) => !v)}
              />

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-sm py-2.5 px-4 shadow-sm transition"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {loading ? "Signing in..." : "Sign in"}
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2 text-slate-400">or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setUseAccessCode(true);
                  setError("");
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm py-2.5 px-4 transition"
              >
                <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Sign in with access code
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleSignup} className="space-y-3.5">
            <div>
              <label
                htmlFor="signup-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Full name
              </label>
              <div className="relative">
                <User
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  autoFocus
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Coordinator name"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
                />
              </div>
            </div>

            <PasswordInput
              id="signup-password"
              label="Password (min 8 characters)"
              autoComplete="new-password"
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              placeholder="At least 8 characters"
              shown={showSignupPw}
              onToggle={() => setShowSignupPw((v) => !v)}
            />

            <PasswordInput
              id="signup-confirm-password"
              label="Confirm password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              shown={showConfirmPw}
              onToggle={() => setShowConfirmPw((v) => !v)}
            />

            <div>
              <label
                htmlFor="signup-invite-code"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Invite code
              </label>
              <div className="relative">
                <KeyRound
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="signup-invite-code"
                  type={showInviteCode ? "text" : "password"}
                  autoComplete="off"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Coordinator invite code"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowInviteCode((v) => !v)}
                  aria-label={showInviteCode ? "Hide invite code" : "Show invite code"}
                  aria-pressed={showInviteCode}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  {showInviteCode ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Ask your department admin for the coordinator invite code.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-sm py-2.5 px-4 shadow-sm transition"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>
        )}

        <p className="mt-5 text-xs text-slate-500 leading-relaxed text-center">
          AI reads disruption messages only. Every timetable change is clash-checked by code before you apply it.
        </p>
      </div>
    </div>
  );
}
