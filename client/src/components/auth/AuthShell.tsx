import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import logo from "@/assets/icon.png";
import { APP_NAME } from "@/lib/helpers";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900">
      {/* Minimal top header */}
      <header className="bg-white">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2 text-[#111111] transition-opacity hover:opacity-80"
          >
            <img src={logo} alt={APP_NAME} className="h-6 w-6 object-contain" />
            <span className="text-[16px] font-bold tracking-tight">{APP_NAME}</span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-[#5c5a55] transition-colors hover:text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </div>
      </header>

      {/* Centered auth card */}
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 text-center">
            <img
              src={logo}
              alt={APP_NAME}
              className="mx-auto mb-4 h-10 w-10 object-contain"
            />
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-neutral-500">{subtitle}</p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-6">
            {children}
          </div>

          <div className="mt-6 text-center text-sm text-neutral-600">
            {footer}
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-100 py-5 text-center text-xs text-neutral-400">
        © {new Date().getFullYear()} {APP_NAME} · Plan smarter journeys with AI
      </footer>
    </div>
  );
}
