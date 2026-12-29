import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";

import logo from "@/assets/icon.png";
import { APP_NAME } from "@/lib/helpers";
import { Button } from "@/components/ui/button";

const navLinks = [
  { label: "Features", href: "#features" },
  { label: "Destinations", href: "#destinations" },
  { label: "How it works", href: "#how-it-works" },
];

export default function LandingNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm">
      <nav className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6">
        {/* Left: Brand + navigation links */}
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-2 text-[#111111] transition-opacity hover:opacity-80"
          >
            <img src={logo} alt={APP_NAME} className="h-6 w-6 object-contain" />
            <span className="text-[16px] font-bold tracking-tight">{APP_NAME}</span>
          </Link>

          <div className="hidden items-center gap-5 md:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[14px] font-medium text-[#37352f] transition-colors hover:text-[#111111]"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>

        {/* Right: Auth buttons */}
        <div className="hidden items-center gap-1.5 md:flex">
          <Button
            variant="ghost"
            render={<Link to="/login" />}
            className="h-8 rounded-[6px] px-3 text-[14px] font-medium text-[#37352f] hover:bg-[#f1f1ef] hover:text-[#111111]"
          >
            Login
          </Button>
          <Button
            render={<Link to="/signup" />}
            className="h-8 rounded-[6px] bg-[#121212] px-3.5 text-[14px] font-medium text-white shadow-none hover:bg-[#2b2b2b]"
          >
            Sign Up
          </Button>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen((prev) => !prev)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-neutral-200 text-neutral-700 md:hidden"
        >
          {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </nav>

      {/* Mobile menu panel */}
      {menuOpen && (
        <div className="border-t border-neutral-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4">
            <Button
              variant="outline"
              render={<Link to="/login" />}
              onClick={() => setMenuOpen(false)}
              className="h-10 w-full border-neutral-300 text-neutral-900"
            >
              Login
            </Button>
            <Button
              render={<Link to="/signup" />}
              onClick={() => setMenuOpen(false)}
              className="h-10 w-full bg-neutral-950 text-white hover:bg-neutral-800"
            >
              Sign Up
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
