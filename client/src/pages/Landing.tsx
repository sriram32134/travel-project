import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  CalendarRange,
  Compass,
  Map as MapIcon,
  MapPin,
  Package,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import LandingNavbar from "@/components/landing/LandingNavbar";
import LandingFooter from "@/components/landing/LandingFooter";
import TripPreviewMock from "@/components/landing/TripPreviewMock";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import heroTravellers from "@/assets/landing/hero-travellers.jpg";
import goaImg from "@/assets/landing/goa.jpg";
import manaliImg from "@/assets/landing/manali.jpg";
import jaipurImg from "@/assets/landing/jaipur.jpg";
import rishikeshImg from "@/assets/landing/rishikesh.jpg";
import udaipurImg from "@/assets/landing/udaipur.jpg";

interface QuickCard {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  iconBg: string;
  iconColor: string;
  badge?: string;
  featured?: boolean;
  linkColor?: string;
}

const heroQuickCards: QuickCard[] = [
  {
    title: "AI",
    badge: "5-Agent",
    description: "Tell us your dates & budget. Tripp.AI plans the rest.",
    icon: Sparkles,
    href: "#features",
    iconBg: "bg-[#f3e8ff]",
    iconColor: "text-[#9333ea]",
    linkColor: "text-[#9333ea]",
    featured: true,
  },
  {
    title: "Itineraries",
    description: "Day-by-day schedules with timings, durations, and tips.",
    icon: CalendarRange,
    href: "#features",
    iconBg: "bg-[#ffe4e6]",
    iconColor: "text-[#e11d48]",
  },
  {
    title: "Budgets",
    description: "Estimated INR costs per activity and category alerts.",
    icon: Wallet,
    href: "#features",
    iconBg: "bg-[#e0f2fe]",
    iconColor: "text-[#0284c7]",
  },
  {
    title: "Maps",
    description: "Interactive India pins by day with Google Maps links.",
    icon: MapIcon,
    href: "#destinations",
    iconBg: "bg-[#fef3c7]",
    iconColor: "text-[#d97706]",
  },
];

interface FeatureItem {
  title: string;
  description: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
}

const allFeatures: FeatureItem[] = [
  {
    title: "AI-Powered Trip Planning",
    description:
      "Enter your origin, destination, dates, travellers, budget, and travel style. Tripp.AI researches the destination and generates a tailored plan.",
    icon: Sparkles,
    iconBg: "bg-[#f3e8ff]",
    iconColor: "text-[#9333ea]",
  },
  {
    title: "Personalized Itineraries",
    description:
      "Get realistic day-wise schedules organized around your interests, including attraction timings, durations, descriptions, and daily transport notes.",
    icon: CalendarRange,
    iconBg: "bg-[#ffe4e6]",
    iconColor: "text-[#e11d48]",
  },
  {
    title: "Smart Budget Planning",
    description:
      "Review estimated INR costs per activity, per day, and across six spending categories with interactive charts and over-budget warnings.",
    icon: Wallet,
    iconBg: "bg-[#e0f2fe]",
    iconColor: "text-[#0284c7]",
  },
  {
    title: "Interactive Travel Maps",
    description:
      "Visualize mapped attractions across India on a clean interactive map, filter stops by day, and jump straight into Google Maps.",
    icon: MapIcon,
    iconBg: "bg-[#fef3c7]",
    iconColor: "text-[#d97706]",
  },
  {
    title: "Destination Discovery",
    description:
      "Read concise destination summaries, highlights, local food notes, suggested stays, attraction photos, and original source links.",
    icon: Compass,
    iconBg: "bg-[#dcfce7]",
    iconColor: "text-[#16a34a]",
  },
  {
    title: "Travel Recommendations",
    description:
      "Browse curated travel guide packages matched to your route, duration, group size, and budget — plus share your complete trip on WhatsApp.",
    icon: Package,
    iconBg: "bg-[#e0e7ff]",
    iconColor: "text-[#4f46e5]",
  },
];

interface DestinationCard {
  name: string;
  region: string;
  subtitle: string;
  suggestedDuration: string;
  highlights: string[];
  summary: string;
  image: string;
}

const destinations: DestinationCard[] = [
  {
    name: "GOA",
    region: "West Coast, India",
    subtitle: "Beaches & Portuguese heritage",
    suggestedDuration: "4–5 Days",
    highlights: ["Palolem Beach", "Fontainhas Quarter", "Fort Aguada", "Spice Plantations"],
    summary:
      "Sunlit coastal stretches, historic Latin Quarter lanes, local Goan cuisine, and relaxed seaside days organized into a balanced day-by-day plan.",
    image: goaImg,
  },
  {
    name: "MANALI",
    region: "Himachal Pradesh",
    subtitle: "Alpine valleys & pine trails",
    suggestedDuration: "4–5 Days",
    highlights: ["Solang Valley", "Old Manali", "Hadimba Temple", "Beas Riverside"],
    summary:
      "Snow-dusted peaks, misty forest walks, and mountain cafes mapped cleanly with realistic daily pacing and estimated travel costs.",
    image: manaliImg,
  },
  {
    name: "JAIPUR",
    region: "Rajasthan",
    subtitle: "Royal forts & terracotta streets",
    suggestedDuration: "3 Days",
    highlights: ["Hawa Mahal", "Amber Fort", "City Palace", "Johari Bazaar"],
    summary:
      "Warm sandstone architecture, historic palaces, and vibrant local markets grouped geographically so you spend less time commuting.",
    image: jaipurImg,
  },
  {
    name: "RISHIKESH",
    region: "Uttarakhand",
    subtitle: "Emerald river & foothills",
    suggestedDuration: "3 Days",
    highlights: ["Laxman Jhula", "Triveni Ghat", "Beatles Ashram", "Riverside Walks"],
    summary:
      "A calm Himalayan river getaway pairing scenic ghats, suspension bridges, and local cafes inside a simple budget-aware itinerary.",
    image: rishikeshImg,
  },
  {
    name: "UDAIPUR",
    region: "Rajasthan",
    subtitle: "Lakes, ghats & marble palaces",
    suggestedDuration: "3–4 Days",
    highlights: ["Lake Pichola", "City Palace", "Fateh Sagar Lake", "Bagore Ki Haveli"],
    summary:
      "Golden sunset reflections over heritage lakes, lakeside walks, and royal courtyards planned clearly across each day.",
    image: udaipurImg,
  },
];

const steps = [
  {
    step: "01",
    title: "Share your trip details",
    description:
      "Pick your origin, destination, dates, travellers, budget in INR, travel style, and the experiences you care about.",
  },
  {
    step: "02",
    title: "AI builds your plan",
    description:
      "Our multi-agent pipeline researches places, structures each day, estimates expenses, fetches photos, and geocodes stops.",
  },
  {
    step: "03",
    title: "Explore, map & share",
    description:
      "Save your trip, inspect the budget charts and interactive map, review matching guide packages, or share directly on WhatsApp.",
  },
];

export default function Landing() {
  const [selectedPlace, setSelectedPlace] = useState<DestinationCard | null>(null);

  return (
    <div className="min-h-screen bg-white text-[#111111]">
      <LandingNavbar />

      <main>
        {/* ---------- Notion-Style Tight Above-the-Fold Hero ---------- */}
        <section className="mx-auto max-w-[1040px] px-4 pb-14 pt-6 sm:px-6 sm:pt-8">
          {/* Headline + Subhead + Compact CTAs */}
          <div className="mx-auto max-w-3xl text-center">
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="text-[38px] font-bold leading-[1.06] tracking-[-0.035em] text-[#111111] sm:text-[54px] lg:text-[62px]"
            >
              Your Next Adventure
              <br />
              Starts Here.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.06, ease: "easeOut" }}
              className="mx-auto mt-3.5 max-w-[600px] text-[15px] font-medium leading-[1.45] text-[#37352f] sm:text-[18px]"
            >
              Discover destinations, create personalized itineraries, explore
              amazing places, and plan smarter journeys with AI.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.12, ease: "easeOut" }}
              className="mt-5 flex flex-wrap items-center justify-center gap-2.5"
            >
              <Button
                render={<Link to="/signup" />}
                className="h-9 gap-1.5 rounded-[6px] bg-[#121212] px-4 text-[14px] font-semibold text-white shadow-none hover:bg-[#2b2b2b]"
              >
                Start Planning
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                render={<a href="#destinations" />}
                className="h-9 rounded-[6px] border-[#dfdfdd] bg-white px-4 text-[14px] font-medium text-[#111111] shadow-none hover:bg-[#f6f5f4]"
              >
                Explore Trips
              </Button>
            </motion.div>
          </div>

          {/* Monochrome editorial illustration tightly cropped to sit directly on the 4 cards */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: "easeOut" }}
            className="mx-auto mt-4 max-w-[600px] overflow-hidden sm:mt-5"
          >
            <img
              src={heroTravellers}
              alt="Travellers planning a journey together with a map, camera, and notebook"
              className="-mb-[10%] -mt-[8%] w-full select-none object-contain mix-blend-multiply"
            />
          </motion.div>

          {/* 4 Notion-Style Colored-Icon Cards touching the illustration */}
          <div className="relative z-10 mx-auto grid max-w-[920px] gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {heroQuickCards.map(
              (
                { title, description, icon: Icon, href, iconBg, iconColor, badge, featured, linkColor },
                index
              ) => (
                <motion.a
                  key={title}
                  href={href}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.22 + index * 0.04 }}
                  className={`group flex flex-col rounded-[12px] p-4 transition-all ${
                    featured
                      ? "border border-neutral-200/80 bg-white shadow-[0_8px_24px_rgba(0,0,0,0.06)] hover:shadow-[0_12px_28px_rgba(0,0,0,0.09)]"
                      : "bg-[#f6f5f4] hover:bg-[#efeeec]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] ${iconBg} ${iconColor}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="text-[17px] font-bold tracking-tight text-[#111111]">
                      {title}
                    </h2>
                    {badge && (
                      <span className="rounded-[4px] bg-[#f3e8ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#9333ea]">
                        {badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[12.5px] leading-[1.45] text-[#5c5a55]">
                    {description}
                  </p>
                  {featured && (
                    <span
                      className={`mt-2.5 inline-flex items-center gap-1 text-[12px] font-semibold ${linkColor ?? "text-[#111111]"}`}
                    >
                      Learn more
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  )}
                </motion.a>
              )
            )}
          </div>

          {/* App Workspace Preview Window peeking directly underneath the 4 cards */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="mx-auto mt-6 max-w-[920px]"
          >
            <TripPreviewMock />
          </motion.div>
        </section>

        {/* ---------- Destination Discovery Cards (scroll reveal) ---------- */}
        <section
          id="destinations"
          className="scroll-mt-16 border-t border-neutral-200/70 bg-[#fbfbfa] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-[1040px] px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4 }}
              className="mx-auto max-w-xl text-center"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#787774]">
                Destination Discovery
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-[#111111] sm:text-4xl">
                Places to start planning next
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#5c5a55] sm:text-[15px]">
                Scroll through popular destinations across India. Select any
                card to preview what Tripp.AI organizes for your trip.
              </p>
            </motion.div>

            {/* Editorial photographic destination cards — 2 featured + 3 square row */}
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {destinations.map((place, index) => {
                const spanClass =
                  index < 2 ? "lg:col-span-3 aspect-[4/3]" : "lg:col-span-2 aspect-square";

                return (
                  <motion.button
                    key={place.name}
                    type="button"
                    onClick={() => setSelectedPlace(place)}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.18 }}
                    transition={{
                      duration: 0.45,
                      delay: (index % 3) * 0.07,
                      ease: "easeOut",
                    }}
                    className={`group relative w-full overflow-hidden rounded-[12px] bg-neutral-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 ${spanClass}`}
                  >
                    <img
                      src={place.image}
                      alt={`${place.name} — ${place.subtitle}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/15 transition-opacity duration-300 group-hover:from-black/75" />

                    <span className="absolute right-3.5 top-3.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#111111]">
                      {place.suggestedDuration}
                    </span>

                    <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-white">
                      <h3 className="text-xl font-bold tracking-[0.2em] sm:text-2xl">
                        {place.name}
                      </h3>
                      <p className="mt-1.5 text-xs font-medium tracking-wide text-white/90 sm:text-sm">
                        {place.subtitle}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 rounded-full border border-white/45 bg-black/25 px-3 py-1 text-[11px] font-medium text-white transition-all duration-300 group-hover:bg-white group-hover:text-[#111111]">
                        Preview plan
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- 6 Core Features Section ---------- */}
        <section
          id="features"
          className="scroll-mt-16 border-t border-neutral-200/70 bg-white py-20 sm:py-24"
        >
          <div className="mx-auto max-w-[1040px] px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4 }}
              className="mx-auto max-w-xl text-center"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#787774]">
                Features
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-[#111111] sm:text-4xl">
                Everything you need to plan a trip
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#5c5a55] sm:text-[15px]">
                Built around real trip planning workflows — clear schedules,
                practical cost estimates, and mapped destinations in one workspace.
              </p>
            </motion.div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {allFeatures.map(({ title, description, icon: Icon, iconBg, iconColor }, index) => (
                <motion.article
                  key={title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.38, delay: (index % 3) * 0.05 }}
                  className="rounded-[12px] bg-[#f6f5f4] p-6 transition-colors hover:bg-[#efeeec]"
                >
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-[7px] ${iconBg} ${iconColor}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-[16px] font-bold text-[#111111]">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5c5a55]">
                    {description}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- How It Works ---------- */}
        <section
          id="how-it-works"
          className="scroll-mt-16 border-t border-neutral-200/70 bg-[#fbfbfa] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-[1040px] px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#787774]">
                How It Works
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-[#111111] sm:text-4xl">
                From idea to itinerary in minutes
              </h2>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {steps.map(({ step, title, description }, index) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.38, delay: index * 0.06 }}
                  className="rounded-[12px] border border-neutral-200/80 bg-white p-6"
                >
                  <span className="font-mono text-xs font-semibold text-[#9b9a97]">
                    {step}
                  </span>
                  <h3 className="mt-3 text-[16px] font-bold text-[#111111]">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5c5a55]">
                    {description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Final Call to Action ---------- */}
        <section className="border-t border-neutral-200/70 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[820px] px-4 sm:px-6">
            <div className="rounded-[16px] bg-[#f6f5f4] px-6 py-12 text-center sm:px-12 sm:py-16">
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#111111] sm:text-4xl">
                Ready to plan your next trip?
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#5c5a55] sm:text-[15px]">
                Sign in with Google and generate a complete day-by-day itinerary
                with estimated budgets and mapped stops.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <Button
                  render={<Link to="/signup" />}
                  className="h-10 w-full gap-1.5 rounded-[6px] bg-[#121212] px-5 text-sm font-semibold text-white shadow-none hover:bg-[#2b2b2b] sm:w-auto"
                >
                  Start Planning
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  render={<Link to="/login" />}
                  className="h-10 w-full rounded-[6px] border-[#dfdfdd] bg-white px-5 text-sm font-medium text-[#111111] shadow-none hover:bg-[#efeeec] sm:w-auto"
                >
                  Login
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />

      {/* Destination preview modal */}
      <Dialog
        open={selectedPlace !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedPlace(null);
        }}
      >
        <DialogContent className="overflow-hidden border-neutral-200 bg-white p-0 sm:max-w-lg">
          {selectedPlace && (
            <>
              <div className="relative h-52 w-full">
                <img
                  src={selectedPlace.image}
                  alt={selectedPlace.name}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="inline-flex items-center gap-1 text-xs text-white/85">
                    <MapPin className="h-3.5 w-3.5" />
                    {selectedPlace.region} · {selectedPlace.suggestedDuration}
                  </p>
                  <h3 className="mt-1 text-2xl font-bold tracking-[0.14em]">
                    {selectedPlace.name}
                  </h3>
                </div>
              </div>

              <div className="space-y-4 p-6">
                <DialogHeader>
                  <DialogTitle className="text-base font-bold text-[#111111]">
                    {selectedPlace.subtitle}
                  </DialogTitle>
                  <DialogDescription className="text-sm leading-relaxed text-[#5c5a55]">
                    {selectedPlace.summary}
                  </DialogDescription>
                </DialogHeader>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#9b9a97]">
                    Common highlights to include
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedPlace.highlights.map((item) => (
                      <span
                        key={item}
                        className="rounded-md bg-[#f6f5f4] px-2.5 py-1 text-xs font-medium text-[#37352f]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <DialogFooter className="border-t border-neutral-100 pt-4 sm:justify-between">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedPlace(null)}
                    className="rounded-[6px] border-[#dfdfdd] text-[#37352f] hover:bg-[#f6f5f4]"
                  >
                    Close
                  </Button>
                  <Button
                    render={<Link to="/signup" />}
                    onClick={() => setSelectedPlace(null)}
                    className="gap-1.5 rounded-[6px] bg-[#121212] text-white hover:bg-[#2b2b2b]"
                  >
                    Plan this trip
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </DialogFooter>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
