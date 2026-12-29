import { Link } from "react-router-dom";

import logo from "@/assets/icon.png";
import { APP_NAME } from "@/lib/helpers";

export default function LandingFooter() {
  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 py-10 text-sm text-neutral-600 sm:px-6 md:flex-row">
        <div className="flex items-center gap-2.5">
          <img src={logo} alt={APP_NAME} className="h-6 w-6 object-contain" />
          <span className="font-semibold text-neutral-950">{APP_NAME}</span>
          <span className="text-neutral-300">·</span>
          <span className="text-neutral-500">
            © {new Date().getFullYear()} {APP_NAME}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <a href="#features" className="transition-colors hover:text-neutral-950">
            Features
          </a>
          <a href="#destinations" className="transition-colors hover:text-neutral-950">
            Destinations
          </a>
          <a href="#how-it-works" className="transition-colors hover:text-neutral-950">
            How it works
          </a>
          <Link to="/login" className="transition-colors hover:text-neutral-950">
            Login
          </Link>
          <Link to="/signup" className="transition-colors hover:text-neutral-950">
            Sign Up
          </Link>
        </div>
      </div>
    </footer>
  );
}
