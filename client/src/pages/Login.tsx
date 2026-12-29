import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, Info, Lock, Phone } from "lucide-react";

import AuthShell from "@/components/auth/AuthShell";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const DEMO_LOGIN_MESSAGE =
  "Mobile and password login is currently unavailable. Please continue with Google.";

export default function Login() {
  // Strictly UI-only demonstration state; never submitted, stored, or sent anywhere.
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");
  const [googleError, setGoogleError] = useState("");

  const handleDemoSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setGoogleError("");
    setInfoMessage(DEMO_LOGIN_MESSAGE);
  };

  return (
    <AuthShell
      heading="Welcome to AITrip"
      subtitle="Enter your details to continue planning your trip."
      activeStep={1}
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            to="/signup"
            className="font-semibold text-[#168BDB] hover:text-[#075A9C] hover:underline"
          >
            Sign up
          </Link>
        </>
      }
    >
      <form onSubmit={handleDemoSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="login-mobile"
            className="text-xs font-medium text-slate-700"
          >
            Mobile number
          </label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-mobile"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="Enter mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="h-11 rounded-lg border-slate-300 bg-white pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-[#168BDB] focus-visible:ring-[#168BDB]/25"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="text-xs font-medium text-slate-700"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => {
                setGoogleError("");
                setInfoMessage(DEMO_LOGIN_MESSAGE);
              }}
              className="text-xs font-medium text-[#168BDB] transition-colors hover:text-[#075A9C] hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="off"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-lg border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-[#168BDB] focus-visible:ring-[#168BDB]/25"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {infoMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-[#B9E3FF] bg-[#EAF6FF] px-3 py-2.5 text-xs leading-relaxed text-[#075A9C]"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#168BDB]" />
            <span>{infoMessage}</span>
          </div>
        )}

        <Button
          type="submit"
          className="h-11 w-full rounded-lg bg-[#168BDB] text-sm font-semibold text-white shadow-[0_4px_14px_rgba(22,139,219,0.28)] transition hover:bg-[#075A9C]"
        >
          Login
        </Button>
      </form>

      {/* Divider */}
      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-medium text-slate-400">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Existing Firebase + Session Cookie Google Auth (untouched) */}
      <GoogleAuthButton onError={setGoogleError} label="Sign in with Google" />

      {googleError && (
        <p className="mt-2.5 text-center text-xs text-red-600" role="alert">
          {googleError}
        </p>
      )}
    </AuthShell>
  );
}
