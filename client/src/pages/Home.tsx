import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import { motion } from "motion/react";
import India from "@svg-maps/india";
import {
    ArrowRight,
    Loader2,
    MapPin,
    Sparkles,
    X,
} from "lucide-react";
import type { RootState } from "../redux/store";

import PageLayout from "@/components/PageLayout";
import TouristDiscovery from "@/components/TouristDiscovery";
import { CURATED_DESTINATIONS } from "@/data/curatedDestinations";
import { searchDestinations } from "@/lib/placesApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { APP_NAME, glass } from "@/lib/helpers";
import type { DiscoveredPlace } from "@/types/places";

const STATE_ALIASES: Record<string, string[]> = {
    odisha: ["orissa"],
    orissa: ["odisha"],
    uttarakhand: ["uttaranchal"],
    "jammu and kashmir": ["jammu & kashmir", "j&k"],
    "jammu & kashmir": ["jammu and kashmir", "j&k"],
    delhi: ["nct of delhi", "new delhi"],
    puducherry: ["pondicherry"],
    "andaman and nicobar islands": ["andaman & nicobar islands", "andaman and nicobar"],
};

function normState(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchesState(candidate: string | null | undefined, selected: string): boolean {
    if (!candidate) return false;
    const a = normState(candidate);
    const b = normState(selected);
    if (!a || !b) return false;
    if (a === b || a.includes(b) || b.includes(a)) return true;
    return (STATE_ALIASES[b] ?? []).some((alias) => {
        const na = normState(alias);
        return a === na || a.includes(na);
    });
}

interface StatePlaceCard {
    id: string;
    name: string;
    city: string | null;
    state: string;
    category: string | null;
    imageUrl: string | null;
    coordinates?: { lat: number | null; lng: number | null };
}

interface SvgBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

function StatePlaceImage({ src, alt }: { src: string | null; alt: string }) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (!src || failed) {
        return (
            <div className="flex h-full w-full items-center justify-center text-blue-500">
                <MapPin className="h-7 w-7 opacity-75" />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
    );
}

export default function Home() {
    const navigate = useNavigate();
    const { user } = useSelector((state: RootState) => state.auth);
    const [hovered, setHovered] = useState("");
    const [selectedState, setSelectedState] = useState<string | null>(null);
    const [statePlaces, setStatePlaces] = useState<StatePlaceCard[]>([]);
    const [stateLoading, setStateLoading] = useState(false);
    const [stateError, setStateError] = useState("");
    const [activeBox, setActiveBox] = useState<SvgBox | null>(null);

    const statePanelRef = useRef<HTMLElement | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const pathRefs = useRef<Record<string, SVGPathElement | null>>({});

    const firstName = user?.name?.split(" ")[0];

    // State shown on map overlays: locked selectedState takes priority, otherwise hovered state
    const activeMapState = selectedState || hovered || null;

    const handleSelectState = (stateName: string) => {
        if (!stateName) return;
        setSelectedState(stateName);
        setTimeout(() => {
            statePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
    };

    // Measure exact SVG bounding box for whichever state is currently active (works for all 36 states/UTs)
    useEffect(() => {
        if (!activeMapState) {
            setActiveBox(null);
            return;
        }
        const matchedLoc = India.locations.find(
            (loc) => normState(loc.name ?? "") === normState(activeMapState)
        );
        const el = matchedLoc ? pathRefs.current[matchedLoc.id] : null;
        if (el) {
            try {
                const b = el.getBBox();
                setActiveBox({ x: b.x, y: b.y, width: b.width, height: b.height });
                return;
            } catch {
                // Ignore if element is not yet laid out
            }
        }
        setActiveBox(null);
    }, [activeMapState]);

    useEffect(() => {
        if (!selectedState) {
            setStatePlaces([]);
            setStateError("");
            setStateLoading(false);
            return;
        }

        // Start immediately with curated places strictly belonging to the selected state
        const curatedInState: StatePlaceCard[] = CURATED_DESTINATIONS.filter((d) =>
            matchesState(d.state, selectedState)
        ).map((d) => ({
            id: d.id,
            name: d.name,
            city: d.city,
            state: d.state,
            category: d.category,
            imageUrl: d.imageUrl,
        }));

        setStatePlaces(curatedInState);
        setStateError("");

        if (!user) {
            return;
        }

        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const fetchStatePlaces = async () => {
            setStateLoading(true);
            try {
                const res = await searchDestinations(
                    {
                        q: `${selectedState}, India`,
                        stateFilter: selectedState,
                        limit: 12,
                    },
                    controller.signal
                );
                if (controller.signal.aborted) return;

                const seen = new Set(curatedInState.map((p) => normState(p.name)));
                const combined = [...curatedInState];

                const livePool: DiscoveredPlace[] = [
                    ...(res.primary ? [res.primary] : []),
                    ...res.results,
                ];

                for (const place of livePool) {
                    if (!matchesState(place.state, selectedState)) continue;
                    const key = normState(place.name);
                    if (!key || seen.has(key)) continue;
                    seen.add(key);
                    combined.push({
                        id: place.id,
                        name: place.name,
                        city: place.city,
                        state: place.state || selectedState,
                        category: place.category,
                        imageUrl: place.imageUrl,
                        coordinates: place.coordinates,
                    });
                }

                setStatePlaces(combined);
            } catch {
                if (!controller.signal.aborted && curatedInState.length === 0) {
                    setStateError(`Could not load additional attractions for ${selectedState}.`);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setStateLoading(false);
                }
            }
        };

        fetchStatePlaces();

        return () => controller.abort();
    }, [selectedState, user]);

    // Single state-center pin (only state name on the map) + state places for the popups
    const activeStatePin = useMemo(() => {
        if (!activeMapState || !activeBox) return null;
        return {
            label: activeMapState,
            x: activeBox.x + activeBox.width / 2,
            y: activeBox.y + activeBox.height / 2,
        };
    }, [activeMapState, activeBox]);

    const activePopupPlaces = useMemo(() => {
        if (!activeMapState) return [] as StatePlaceCard[];
        if (selectedState && normState(selectedState) === normState(activeMapState)) {
            return statePlaces;
        }
        return CURATED_DESTINATIONS.filter((d) =>
            matchesState(d.state, activeMapState)
        ).map((d) => ({
            id: d.id,
            name: d.name,
            city: d.city,
            state: d.state,
            category: d.category,
            imageUrl: d.imageUrl,
        }));
    }, [activeMapState, selectedState, statePlaces]);

    const leftPopupPlaces = activePopupPlaces.slice(0, 2).map((p) => p.name);
    const rightPopupPlaces = activePopupPlaces.slice(2, 4).map((p) => p.name);

    const floatingLeftTitle = activeMapState
        ? `${activeMapState}${activePopupPlaces.length > 0 ? ` · ${activePopupPlaces.length} places` : ""}`
        : "";
    const floatingLeftSub =
        leftPopupPlaces.length > 0
            ? leftPopupPlaces.join(" · ")
            : activeMapState
                ? `Tap to explore ${activeMapState}`
                : "";

    const floatingRightTitle =
        rightPopupPlaces.length > 0
            ? rightPopupPlaces.join(" · ")
            : leftPopupPlaces.length > 0
                ? `Plan ${activeMapState}`
                : activeMapState
                    ? `Explore ${activeMapState}`
                    : "";
    const floatingRightSub = activeMapState
        ? selectedState && normState(selectedState) === normState(activeMapState)
            ? "Click to plan with AI"
            : "Tap state to load all places"
        : "";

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

                    {/* map card (undisturbed India map with dynamic per-state pins & routes) */}
                    <div className="relative mx-auto w-full max-w-md">
                        <div className={`rounded-3xl p-4 sm:p-6 ${glass}`}>
                            <svg viewBox={India.viewBox} className="mx-auto w-full max-w-[18rem] sm:max-w-xs">
                                {India.locations.map((state) => {
                                    const isSelected =
                                        selectedState !== null &&
                                        normState(state.name ?? "") === normState(selectedState);
                                    return (
                                        <path
                                            key={state.id}
                                            ref={(el) => {
                                                pathRefs.current[state.id] = el;
                                            }}
                                            d={state.path}
                                            onMouseEnter={() => setHovered(state.name ?? "")}
                                            onMouseLeave={() => setHovered("")}
                                            onClick={() => handleSelectState(state.name ?? "")}
                                            className={`cursor-pointer stroke-blue-300 transition-colors ${isSelected
                                                    ? "fill-blue-500"
                                                    : "fill-blue-100 hover:fill-blue-300"
                                                }`}
                                            strokeWidth={1}
                                        />
                                    );
                                })}

                                {activeStatePin && (
                                    <g className="pointer-events-none">
                                        <circle
                                            cx={activeStatePin.x}
                                            cy={activeStatePin.y}
                                            r={6}
                                            fill="#1d4ed8"
                                            stroke="white"
                                            strokeWidth={2.5}
                                        />
                                        <text
                                            x={activeStatePin.x > 440 ? activeStatePin.x - 10 : activeStatePin.x + 10}
                                            y={activeStatePin.y + 6}
                                            textAnchor={activeStatePin.x > 440 ? "end" : "start"}
                                            fontSize={19}
                                            fontWeight={700}
                                            fill="#0f172a"
                                            stroke="white"
                                            strokeWidth={4.5}
                                            paintOrder="stroke"
                                        >
                                            {activeStatePin.label}
                                        </text>
                                    </g>
                                )}
                            </svg>
                            <p className="mt-2 min-h-6 text-center text-base font-medium text-slate-700">
                                {hovered && (!selectedState || normState(hovered) !== normState(selectedState))
                                    ? `${hovered} · Tap to explore`
                                    : selectedState
                                        ? `Selected: ${selectedState} (tap any state)`
                                        : "Tap any state to explore places"}
                            </p>
                        </div>

                        {/* Dynamic floating state popups showing places inside the active state */}
                        {activeMapState && (
                            <>
                                <motion.button
                                    type="button"
                                    key={`left-${activeMapState}`}
                                    onClick={() =>
                                        navigate(
                                            `/plan-trip?destination=${encodeURIComponent(activeMapState)}`
                                        )
                                    }
                                    className={`absolute -left-4 top-10 hidden max-w-[14rem] rounded-xl px-3.5 py-2.5 text-left text-sm sm:block lg:-left-10 ${glass}`}
                                    animate={{ y: [0, -6, 0] }}
                                    transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                                >
                                    <p className="font-semibold text-slate-900">{floatingLeftTitle}</p>
                                    <p className="truncate text-xs text-slate-600">{floatingLeftSub}</p>
                                </motion.button>
                                <motion.button
                                    type="button"
                                    key={`right-${activeMapState}`}
                                    onClick={() => handleSelectState(activeMapState)}
                                    className={`absolute -right-4 bottom-16 hidden max-w-[14rem] rounded-xl px-3.5 py-2.5 text-left text-sm sm:block lg:-right-8 ${glass}`}
                                    animate={{ y: [0, 6, 0] }}
                                    transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                                >
                                    <p className="truncate font-semibold text-slate-900">{floatingRightTitle}</p>
                                    <p className="text-xs text-slate-600">{floatingRightSub}</p>
                                </motion.button>
                            </>
                        )}
                    </div>
                </div>
            </section>

            {/* Selected State Attractions (strictly filtered to the tapped state) */}
            {selectedState && (
                <section ref={statePanelRef} className="scroll-mt-24 pb-10">
                    <div className={`space-y-5 rounded-3xl p-5 sm:p-8 ${glass}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
                            <div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                                    <MapPin className="h-3.5 w-3.5" /> State Explorer
                                </span>
                                <h2 className="mt-1.5 text-2xl font-bold text-slate-900">
                                    Top Attractions in {selectedState}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Showing places strictly inside {selectedState}. Pick any spot or plan the entire state with AI.
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    onClick={() =>
                                        navigate(
                                            `/plan-trip?destination=${encodeURIComponent(selectedState)}`
                                        )
                                    }
                                    className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                                >
                                    <Sparkles className="h-4 w-4" /> Plan {selectedState} with AI
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Close state panel"
                                    onClick={() => setSelectedState(null)}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>

                        {stateLoading && statePlaces.length === 0 && (
                            <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                                Discovering attractions in {selectedState}...
                            </div>
                        )}

                        {stateError && statePlaces.length === 0 && (
                            <p className="text-sm text-amber-700">{stateError}</p>
                        )}

                        {!stateLoading && statePlaces.length === 0 && !stateError && (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
                                No cached attractions listed yet for {selectedState} — click &ldquo;Plan {selectedState} with AI&rdquo; above to generate a custom itinerary!
                            </div>
                        )}

                        {statePlaces.length > 0 && (
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {statePlaces.map((place) => {
                                    const planTarget =
                                        place.city && normState(place.city) !== normState(selectedState)
                                            ? `${place.city}, ${selectedState}`
                                            : `${place.name}, ${selectedState}`;
                                    return (
                                        <article
                                            key={place.id}
                                            className="group flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/75 transition hover:-translate-y-0.5 hover:border-blue-200"
                                        >
                                            <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-blue-100 to-sky-100">
                                                <StatePlaceImage src={place.imageUrl} alt={place.name} />
                                                {place.category && (
                                                    <Badge className="absolute left-3 top-3 bg-white/90 text-slate-800 backdrop-blur">
                                                        {place.category}
                                                    </Badge>
                                                )}
                                            </div>

                                            <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                                                <div>
                                                    <h3 className="font-semibold text-slate-900">
                                                        {place.name}
                                                    </h3>
                                                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                                        <MapPin className="h-3.5 w-3.5 text-blue-600" />
                                                        {[place.city, place.state]
                                                            .filter(Boolean)
                                                            .join(", ")}
                                                    </p>
                                                </div>

                                                <Button
                                                    size="sm"
                                                    onClick={() =>
                                                        navigate(
                                                            `/plan-trip?destination=${encodeURIComponent(planTarget)}`
                                                        )
                                                    }
                                                    className="w-full gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5" /> Plan Trip with AI
                                                </Button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}

                        {stateLoading && statePlaces.length > 0 && (
                            <p className="flex items-center gap-1.5 text-xs text-slate-500">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                Loading more places in {selectedState}...
                            </p>
                        )}
                    </div>
                </section>
            )}

            {/* Tourist Discovery & Nearby Places Search */}
            <TouristDiscovery />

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
