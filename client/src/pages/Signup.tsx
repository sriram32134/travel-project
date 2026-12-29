import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, Info } from "lucide-react";

import AuthShell from "@/components/auth/AuthShell";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEMO_SIGNUP_MESSAGE =
  "Mobile and password registration is currently unavailable. Please continue with Google.";

export default function Signup() {
  // Strictly UI-only demonstration state; never submitted, stored, or sent anywhere.
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");
  const [googleError, setGoogleError] = useState("");

  const handleDemoSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setGoogleError("");
    setInfoMessage(DEMO_SIGNUP_MESSAGE);
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start planning smarter journeys with Tripp.AI."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-neutral-950 underline underline-offset-4 hover:text-neutral-700"
          >
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleDemoSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="signup-mobile" className="text-xs font-medium text-neutral-700">
            Mobile number
          </Label>
          <Input
            id="signup-mobile"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="Enter your mobile number"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            className="h-10 rounded-lg border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:border-neutral-900 focus-visible:ring-neutral-900/15"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-password" className="text-xs font-medium text-neutral-700">
            Password
          </Label>
          <div className="relative">
            <Input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="off"
              placeholder="Create a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 rounded-lg border-neutral-300 bg-white pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:border-neutral-900 focus-visible:ring-neutral-900/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-400 transition-colors hover:text-neutral-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-confirm-password" className="text-xs font-medium text-neutral-700">
            Confirm password
          </Label>
          <div className="relative">
            <Input
              id="signup-confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="off"
              placeholder="Confirm your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-10 rounded-lg border-neutral-300 bg-white pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus-visible:border-neutral-900 focus-visible:ring-neutral-900/15"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-400 transition-colors hover:text-neutral-700"
            >
              {showConfirmPassword ? (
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
            className="flex items-start gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs leading-relaxed text-neutral-700"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500" />
            <span>{infoMessage}</span>
          </div>
        )}

        <Button
          type="submit"
          className="h-10 w-full rounded-lg bg-neutral-950 text-sm font-medium text-white shadow-none hover:bg-neutral-800"
        >
          Create Account
        </Button>
      </form>

      {/* Divider */}
      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-neutral-200" />
        <span className="text-xs text-neutral-400">or</span>
        <span className="h-px flex-1 bg-neutral-200" />
      </div>

      {/* Shared Firebase + Session Cookie Google Auth */}
      <GoogleAuthButton onError={setGoogleError} />

      {googleError && (
        <p className="mt-3 text-center text-xs text-red-600" role="alert">
          {googleError}
        </p>
      )}
    </AuthShell>
  );
}
