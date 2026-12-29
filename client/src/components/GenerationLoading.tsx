import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Plane,
  LoaderCircle,
  CheckCircle2,
  TriangleAlert,
} from "lucide-react";

import { Progress } from "@/components/ui/progress";
import { glass } from "@/lib/helpers";

export type TravelSearchProgressStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed";

export interface TravelSearchProgress {
  status: TravelSearchProgressStatus;
  detail?: string;
}

const stages = [
  "Researching your destination",
  "Discovering attractions and places",
  "Creating day-wise itinerary",
  "Calculating travel expenses",
  "Retrieving destination images",
  "Finding location coordinates",
  "Finalizing your trip",
];

interface GenerationLoadingProps {
  travelSearch?: TravelSearchProgress;
}

export default function GenerationLoading({
  travelSearch = { status: "pending" },
}: GenerationLoadingProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((s) =>
        Math.min(s + 1, stages.length - 1)
      );
    }, 2500);

    return () => clearInterval(timer);
  }, []);

  const searchStatus = travelSearch.status;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#e8f0ff] via-white to-[#f3f7ff] p-4">

      <div className="absolute -left-32 top-24 h-72 w-72 rounded-full bg-blue-300/40 blur-3xl sm:h-96 sm:w-96" />

      <div className="absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-sky-200/60 blur-3xl sm:h-96 sm:w-96" />

      <motion.div
        className="absolute left-0 top-1/4 flex items-center"
        initial={{ x: "-20vw" }}
        animate={{
          x: "110vw",
          y: [0, -25, 0, 25, 0],
        }}
        transition={{
          duration: 7,
          repeat: Infinity,
          ease: "linear",
        }}
      >
        <div className="h-px w-32 bg-gradient-to-r from-transparent to-blue-500" />

        <Plane className="h-9 w-9 rotate-45 text-blue-600" />
      </motion.div>

      <div
        className={`relative w-full max-w-md rounded-3xl p-6 sm:p-8 ${glass}`}
      >
        <h1 className="text-center text-2xl font-bold">
          Planning your trip...
        </h1>

        <p className="mt-1 text-center text-sm text-slate-600">
          Our AI agents are preparing your personalized trip.
        </p>

        <Progress
          value={((step + 1) / (stages.length + 1)) * 100}
          className="mt-6"
        />

        <ul className="mt-6 space-y-3">
          {stages.map((text, i) => (
            <li
              key={text}
              className={`flex items-center gap-3 text-sm ${
                i === step
                  ? "text-blue-700"
                  : "text-slate-400"
              }`}
            >
              {i === step ? (
                <LoaderCircle className="h-5 w-5 animate-spin text-blue-600" />
              ) : (
                <span className="h-5 w-5 rounded-full border border-slate-300" />
              )}

              {text}
            </li>
          ))}

          {/* Live status for concurrent flight & hotel search (never faked) */}
          <li
            className={`flex items-start gap-3 border-t border-slate-200/70 pt-3 text-sm ${
              searchStatus === "running"
                ? "text-blue-700"
                : searchStatus === "completed"
                  ? "text-emerald-700"
                  : searchStatus === "failed"
                    ? "text-amber-700"
                    : "text-slate-400"
            }`}
          >
            {searchStatus === "running" ? (
              <LoaderCircle className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-blue-600" />
            ) : searchStatus === "completed" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : searchStatus === "failed" ? (
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            ) : (
              <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-slate-300" />
            )}

            <div className="min-w-0">
              <p className="font-medium">
                Searching for flights and hotels
                <span className="ml-2 text-xs font-normal capitalize opacity-80">
                  ({searchStatus})
                </span>
              </p>
              {travelSearch.detail && (
                <p className="mt-0.5 text-xs opacity-80">
                  {travelSearch.detail}
                </p>
              )}
            </div>
          </li>
        </ul>

        <p className="mt-6 text-center text-xs text-slate-500">
          Estimated progress. Please wait for your trip.
        </p>
      </div>
    </div>
  );
}
