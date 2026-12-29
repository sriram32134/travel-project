import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Compass, Map, Sparkles } from "lucide-react";

import blue3dBlocks from "@/assets/auth/blue-3d-blocks.jpg";

interface AuthShellProps {
  heading?: string;
  title?: string;
  subtitle: string;
  activeStep?: 1 | 2;
  children: ReactNode;
  footer: ReactNode;
}

const visualHighlights = [
  { icon: Sparkles, label: "AI Plans" },
  { icon: Compass, label: "Live Search" },
  { icon: Map, label: "Global Maps" },
];

/**
 * Split-screen authentication shell in the AITrip light-blue design system.
 * Pure white left authentication panel + curved light-blue 3D geometric right panel.
 * Pure presentation wrapper — does not manage authentication logic or state.
 */
export default function AuthShell({
  heading,
  title,
  subtitle,
  activeStep = 1,
  children,
  footer,
}: AuthShellProps) {
  const displayHeading = heading ?? title ?? "Welcome to AITrip";

  return (
    <div className="grid min-h-screen w-full bg-white text-slate-900 lg:grid-cols-[44%_56%]">
      {/* Left Panel: Clean Pure White Authentication Area */}
      <section className="flex min-h-screen flex-col justify-between bg-white px-6 py-7 sm:px-10 lg:px-12">
        {/* Top-left AITrip branding */}
        <header className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#69C5F5] via-[#168BDB] to-[#075A9C] shadow-[0_4px_12px_rgba(22,139,219,0.28)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 text-white"
                fill="none"
              >
                <path
                  d="M3 17 L9.5 7 L14 13 L17 9 L21 17"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-[17px] font-bold tracking-tight text-[#075A9C]">
              AI<span className="text-[#168BDB]">Trip</span>
            </span>
          </Link>

          <Link
            to="/"
            className="text-xs font-medium text-slate-500 transition-colors hover:text-[#168BDB]"
          >
            Home
          </Link>
        </header>

        {/* Centered Form Column */}
        <main className="mx-auto w-full max-w-[360px] py-10">
          <div className="mb-7">
            <h1 className="text-[28px] font-bold tracking-tight text-slate-950 sm:text-[32px]">
              {displayHeading}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          </div>

          {children}

          <div className="mt-6 text-center text-sm text-slate-600">
            {footer}
          </div>
        </main>

        {/* Bottom 2-segment indicator echoing the reference layout */}
        <footer className="flex items-center justify-center gap-2 pb-1">
          <span
            className={`h-1 w-14 rounded-full transition-colors ${
              activeStep === 1 ? "bg-[#168BDB]" : "bg-[#B9E3FF]/70"
            }`}
          />
          <span
            className={`h-1 w-14 rounded-full transition-colors ${
              activeStep === 2 ? "bg-[#168BDB]" : "bg-[#B9E3FF]/70"
            }`}
          />
        </footer>
      </section>

      {/* Right Panel: Curved Light-Blue 3D Geometric Visual Panel */}
      <aside className="relative hidden min-h-screen overflow-hidden bg-[#EAF6FF] lg:flex lg:items-center lg:justify-center lg:rounded-l-[48px]">
        <img
          src={blue3dBlocks}
          alt="Layered 3D geometric sky-blue architectural shapes"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Delicate bright sky-blue edge glaze to keep panel luminous */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#EAF6FF]/20 via-transparent to-[#B9E3FF]/20"
        />

        {/* Bright frosted-white travel-tech focal card with crisp deep-blue typography */}
        <div className="relative z-10 mx-10 w-full max-w-[420px] rounded-3xl border border-white/90 bg-white/80 p-8 text-center shadow-[0_20px_60px_rgba(7,90,156,0.16)] backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6FF] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#075A9C]">
            <Sparkles className="h-3 w-3 text-[#168BDB]" />
            AITrip Platform
          </span>

          <h2 className="mt-4 text-3xl font-extrabold leading-[1.15] tracking-tight text-[#075A9C]">
            Explore More.
            <br />
            <span className="text-[#168BDB]">Travel Smarter.</span>
          </h2>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Personalized itineraries, flight and hotel quotes, and interactive
            worldwide maps — all in one bright workspace.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2.5">
            {visualHighlights.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-[#B9E3FF]/80 bg-[#EAF6FF]/85 px-2.5 py-3"
              >
                <Icon className="h-4 w-4 text-[#168BDB]" />
                <span className="text-[11px] font-semibold text-[#075A9C]">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
