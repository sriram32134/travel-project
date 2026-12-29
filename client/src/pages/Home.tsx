import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import { motion } from "motion/react";
import India from "@svg-maps/india";
import {
    Plane,
    History,
    ArrowRight,
    Sparkles
} from "lucide-react";
import type { RootState } from "../redux/store";

import PageLayout from "@/components/PageLayout";
import { Button } from "@/components/ui/button";
import { APP_NAME, glass } from "@/lib/helpers";

// pin positions on the map svg
const cities = [
    { name: "Manali", x: 191, y: 133 },
    { name: "Delhi", x: 186, y: 210 },
    { name: "Goa", x: 122, y: 512 },
    { name: "Kerala", x: 166, y: 600 },
    { name: "Sikkim", x: 425, y: 235 },
];

const route = "M191 133 Q150 170 186 210 Q80 360 122 512 Q120 580 166 600";

const features = [
    {
        title: "Plan a trip",
        text: "Generate personalized AI travel itineraries based on your budget, dates and interests.",
        icon: Plane,
        path: "/plan-trip",
    },
    {
        title: "Previous trips",
        text: "Explore, revisit and share your saved travel plans in one place.",
        icon: History,
        path: "/trips",
    },
];

export default function Home() {
    const navigate = useNavigate();
    const { user } = useSelector((state: RootState) => state.auth);
    const [hovered, setHovered] = useState("");

    const firstName = user?.name?.split(" ")[0];

    // Navbar, Footer, background, flying plane and logout popup all come from PageLayout
    return (
        <PageLayout>
            {/* hero */}
            <section className="pb-12 sm:pb-16 lg:pt-6">
                <div className="grid items-center gap-12 lg:grid-cols-2">
                    <div className="text-center lg:text-left">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/70 px-3 py-1 text-xs font-medium text-blue-700 sm:text-sm">
                            <Sparkles className="h-3.5 w-3.5" /> Trip planning with AI
                        </span>

                        <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
                            {firstName ? `${firstName}, plan` : "Plan"} your next trip in{" "}
                            <span className="bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent">
                                minutes, not days.
                            </span>
                        </h1>

                        <p className="mx-auto mt-5 max-w-lg text-base text-slate-600 sm:text-lg lg:mx-0">
                            Give us your dates, budget and what you enjoy. {APP_NAME} puts together a day-by-day
                            plan that you can change however you like.
                        </p>

                        <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
                            <Button
                                onClick={() => navigate("/plan-trip")}
                                className="h-12 w-full gap-2 rounded-xl bg-blue-600 px-6 text-base text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700 sm:w-auto"
                            >
                                Plan a trip <ArrowRight className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => navigate("/trips")}
                                className="h-12 w-full rounded-xl border-blue-200 bg-white/60 px-6 text-base text-slate-800 hover:bg-white sm:w-auto"
                            >
                                See my trips
                            </Button>
                        </div>

                        <dl className="mx-auto mt-10 grid max-w-md grid-cols-3 gap-4 text-center lg:mx-0 lg:text-left">
                            {[
                                ["Day-wise", "itineraries"],
                                ["Budget", "aware"],
                                ["Edit", "anything"],
                            ].map(([a, b]) => (
                                <div key={a}>
                                    <dt className="text-lg font-bold text-slate-900 sm:text-xl">{a}</dt>
                                    <dd className="text-xs text-slate-500 sm:text-sm">{b}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>

                    {/* map card */}
                    <div className="relative mx-auto w-full max-w-md">
                        <div className={`rounded-3xl p-4 sm:p-6 ${glass}`}>
                            <svg viewBox={India.viewBox} className="mx-auto w-full max-w-[18rem] sm:max-w-xs">
                                {India.locations.map((state) => (
                                    <path
                                        key={state.id}
                                        d={state.path}
                                        onMouseEnter={() => setHovered(state.name ?? "")}
                                        onMouseLeave={() => setHovered("")}
                                        onClick={() => setHovered(state.name ?? "")}
                                        className="cursor-pointer fill-blue-100 stroke-blue-300 transition-colors hover:fill-blue-300"
                                        strokeWidth={1}
                                    />
                                ))}

                                <motion.path
                                    d={route}
                                    fill="none"
                                    stroke="#2563eb"
                                    strokeWidth={2}
                                    strokeDasharray="6 6"
                                    className="pointer-events-none"
                                    initial={{ pathLength: 0 }}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: 2.5, ease: "easeInOut" }}
                                />

                                {cities.map(({ name, x, y }) => (
                                    <g key={name} className="pointer-events-none">
                                        <circle cx={x} cy={y} r={6} fill="#2563eb" stroke="white" strokeWidth={2} />
                                        <text
                                            x={x + 10}
                                            y={y + 5}
                                            fontSize={18}
                                            fill="#0f172a"
                                            stroke="white"
                                            strokeWidth={4}
                                            paintOrder="stroke"
                                        >
                                            {name}
                                        </text>
                                    </g>
                                ))}
                            </svg>
                            <p className="mt-1 h-5 text-center text-sm text-slate-500">{hovered || "Tap a state"}</p>
                        </div>

                        {/* little floating cards, hidden on small screens so nothing overlaps */}
                        <motion.div
                            className={`absolute -left-4 top-10 hidden rounded-xl px-3 py-2 text-sm sm:block lg:-left-10 ${glass}`}
                            animate={{ y: [0, -8, 0] }}
                            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                        >
                            <p className="font-semibold">Goa · 4 days</p>
                            <p className="text-xs text-slate-500">Around ₹18,000</p>
                        </motion.div>
                        <motion.div
                            className={`absolute -right-4 bottom-16 hidden rounded-xl px-3 py-2 text-sm sm:block lg:-right-8 ${glass}`}
                            animate={{ y: [0, 8, 0] }}
                            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                        >
                            <p className="font-semibold">Manali · 5 days</p>
                            <p className="text-xs text-slate-500">Plan ready</p>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* features */}
            <section className="py-12 sm:py-16">
                <div className="mx-auto max-w-xl text-center">
                    <h2 className="text-2xl font-bold sm:text-3xl">Everything for the trip, in one place</h2>
                    <p className="mt-3 text-slate-600">Pick up where you left off or start something new.</p>
                </div>

                <div className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
                    {features.map(({ title, text, icon: Icon, path }) => (
                        <button
                            key={title}
                            onClick={() => navigate(path)}
                            className={`group rounded-2xl p-6 text-left transition hover:-translate-y-1 hover:bg-white/80 ${glass}`}
                        >
                            <Icon className="h-6 w-6 text-blue-600" />
                            <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                            <p className="mt-1.5 text-sm text-slate-600">{text}</p>
                            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue-600">
                                Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            {/* bottom call to action */}
            <section className="pb-8 pt-4">
                <div className="rounded-3xl bg-gradient-to-br from-blue-600 to-sky-500 px-6 py-10 text-center text-white shadow-xl shadow-blue-600/20 sm:py-14">
                    <h2 className="text-2xl font-bold sm:text-3xl">Got a place in mind?</h2>
                    <p className="mx-auto mt-3 max-w-md text-blue-50">
                        Start with the destination, we'll sort the rest out with you.
                    </p>
                    <Button
                        onClick={() => navigate("/plan-trip")}
                        className="mt-6 h-12 rounded-xl bg-white px-6 text-blue-700 hover:bg-blue-50"
                    >
                        Plan a trip <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </section>
        </PageLayout>
    );
}
