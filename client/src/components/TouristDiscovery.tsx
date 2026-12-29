import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowRight,
  Compass,
  Loader2,
  MapPin,
  Search,
  SearchX,
  X,
} from "lucide-react";

import { CURATED_DESTINATIONS } from "@/data/curatedDestinations";
import { searchDestinations } from "@/lib/placesApi";
import { glass } from "@/lib/helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  CuratedDestination,
  DiscoveredPlace,
  PlacesSearchResponse,
} from "@/types/places";

const SEARCH_DEBOUNCE_MS = 450;
const PAGE_LIMIT = 12;

function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function DestinationImage({
  src,
  alt,
  className = "h-44 w-full",
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-blue-100 via-sky-100 to-blue-200 text-blue-600 ${className}`}
      >
        <MapPin className="h-8 w-8 opacity-75" />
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
      className={`object-cover ${className}`}
    />
  );
}

function DestinationCard({
  name,
  city,
  state,
  country,
  category,
  imageUrl,
  onPlanTrip,
  featured = false,
}: {
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  category: string | null;
  imageUrl: string | null;
  onPlanTrip: () => void;
  featured?: boolean;
}) {
  const parts = [city, state, country].filter(Boolean);
  const locationText = Array.from(new Set(parts)).join(", ") || "Destination";

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl transition duration-200 hover:-translate-y-1 hover:bg-white/80 ${glass} ${
        featured ? "md:flex-row" : ""
      }`}
    >
      <div
        className={`relative overflow-hidden ${
          featured ? "h-52 w-full md:h-auto md:w-80 shrink-0" : "h-44 w-full"
        }`}
      >
        <DestinationImage
          key={imageUrl ?? name}
          src={imageUrl}
          alt={name}
          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
        />
        {category && (
          <Badge className="absolute left-3 top-3 bg-white/90 text-slate-800 backdrop-blur">
            {category}
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div>
          <h3
            className={`font-semibold text-slate-900 ${
              featured ? "text-xl" : "text-base"
            }`}
          >
            {name}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            <span className="truncate">{locationText}</span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-slate-500">
            {city ? `Trip to ${city}` : "Plan your trip"}
          </span>
          <Button
            size="sm"
            onClick={onPlanTrip}
            className="gap-1 bg-blue-600 text-white hover:bg-blue-700"
          >
            Plan Trip
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function CardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={`overflow-hidden rounded-2xl p-3 space-y-3 ${glass}`}>
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
          <div className="flex justify-end">
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Match curated local/verified images when API results share a landmark name
const curatedImageByName = new Map(
  CURATED_DESTINATIONS.map((item) => [normalizeKey(item.name), item.imageUrl])
);

function pickImage(place: DiscoveredPlace): string | null {
  return curatedImageByName.get(normalizeKey(place.name)) ?? place.imageUrl;
}

export default function TouristDiscovery() {
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [searchData, setSearchData] = useState<PlacesSearchResponse | null>(null);
  const [extraResults, setExtraResults] = useState<DiscoveredPlace[]>([]);
  const [pagination, setPagination] = useState({
    hasMore: false,
    nextOffset: null as number | null,
  });

  const abortRef = useRef<AbortController | null>(null);

  const navigateToPlanTrip = (city: string | null, fallbackName: string) => {
    const target = (city || fallbackName).trim();
    navigate(`/plan-trip?destination=${encodeURIComponent(target)}`);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      abortRef.current?.abort();
      setActiveQuery("");
      setSearchData(null);
      setExtraResults([]);
      setPagination({ hasMore: false, nextOffset: null });
      setError("");
      setLoading(false);
    }
  };

  // Debounced API search with AbortController stale-request protection
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError("");
      setActiveQuery(trimmed);
      setExtraResults([]);

      try {
        const data = await searchDestinations(
          { q: trimmed, offset: 0, limit: PAGE_LIMIT },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSearchData(data);
          setPagination({
            hasMore: data.pagination.hasMore,
            nextOffset: data.pagination.nextOffset,
          });
        }
      } catch (err) {
        if (controller.signal.aborted || axios.isCancel(err)) return;
        setSearchData(null);
        setPagination({ hasMore: false, nextOffset: null });
        setError(
          axios.isAxiosError(err)
            ? err.response?.data?.message || "Failed to search destinations."
            : "Failed to search destinations."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleLoadMore = async () => {
    if (!activeQuery || !pagination.hasMore || pagination.nextOffset === null || loadingMore) {
      return;
    }

    setLoadingMore(true);
    setError("");
    try {
      const data = await searchDestinations({
        q: activeQuery,
        offset: pagination.nextOffset,
        limit: PAGE_LIMIT,
      });

      const seen = new Set<string>();
      if (searchData?.primary) seen.add(normalizeKey(searchData.primary.name));
      for (const item of searchData?.results ?? []) {
        seen.add(normalizeKey(item.name));
      }
      for (const item of extraResults) {
        seen.add(normalizeKey(item.name));
      }

      const fresh = data.results.filter((item) => {
        const key = normalizeKey(item.name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      setExtraResults((prev) => [...prev, ...fresh]);
      setPagination({
        hasMore: data.pagination.hasMore,
        nextOffset: data.pagination.nextOffset,
      });
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || "Failed to load more results."
          : "Failed to load more results."
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const clearSearch = () => {
    abortRef.current?.abort();
    setQuery("");
    setActiveQuery("");
    setSearchData(null);
    setExtraResults([]);
    setPagination({ hasMore: false, nextOffset: null });
    setError("");
  };

  const isSearching = query.trim().length >= 2;
  const combinedResults = [...(searchData?.results ?? []), ...extraResults];

  return (
    <section id="discover" className="scroll-mt-20 py-12 sm:py-16">
      {/* Section Header */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/70 px-3 py-1 text-xs font-medium text-blue-700">
          <Compass className="h-3.5 w-3.5" /> Tourist Discovery
        </span>
        <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Discover iconic places worldwide
        </h2>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">
          Browse popular Indian suggestions or search any tourist attraction or
          city around the world to explore nearby sights.
        </p>
      </div>

      {/* Search Bar */}
      <div className={`mx-auto mt-6 max-w-2xl rounded-2xl p-2 ${glass}`}>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search tourist places, attractions or cities..."
            aria-label="Search tourist places, attractions or cities"
            className="h-11 border-0 bg-white/80 pl-10 pr-10 text-sm shadow-none focus-visible:ring-blue-500/30"
          />
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute right-3 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Default Mode: 30 Curated Suggestions (no API call required) */}
      {!isSearching && (
        <div className="mt-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-slate-900">
              Popular Indian destinations
            </h3>
            <Badge variant="secondary">
              {CURATED_DESTINATIONS.length} suggestions
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CURATED_DESTINATIONS.map((place: CuratedDestination) => (
              <DestinationCard
                key={place.id}
                name={place.name}
                city={place.city}
                state={place.state}
                country="India"
                category={place.category}
                imageUrl={place.imageUrl}
                onPlanTrip={() => navigateToPlanTrip(place.city, place.name)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Search Loading State */}
      {isSearching && loading && (
        <div className="mt-8 space-y-4">
          <p className="flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Searching places for &ldquo;{query.trim()}&rdquo;...
          </p>
          <CardSkeletonGrid count={6} />
        </div>
      )}

      {/* Search Error State */}
      {isSearching && !loading && error && (
        <div
          role="alert"
          className={`mx-auto mt-8 max-w-lg rounded-2xl p-6 text-center ${glass}`}
        >
          <p className="text-sm font-medium text-red-700">{error}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={clearSearch}>
              Clear search
            </Button>
          </div>
        </div>
      )}

      {/* Search Empty State */}
      {isSearching && !loading && !error && searchData?.mode === "empty" && (
        <div
          className={`mx-auto mt-8 flex max-w-lg flex-col items-center rounded-3xl px-6 py-12 text-center ${glass}`}
        >
          <SearchX className="h-10 w-10 text-blue-500" />
          <h3 className="mt-3 text-lg font-semibold text-slate-900">
            No matching destinations found
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            We couldn&apos;t find any city or tourist attraction matching
            &ldquo;{activeQuery}&rdquo;.
          </p>
          <Button
            className="mt-5 bg-blue-600 text-white hover:bg-blue-700"
            onClick={clearSearch}
          >
            Clear search
          </Button>
        </div>
      )}

      {/* Search Results: Attraction Mode (Primary Match + Explore Nearby) */}
      {isSearching && !loading && !error && searchData?.mode === "attraction" && (
        <div className="mt-8 space-y-8">
          {searchData.primary && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-900">
                  Primary Match
                </h3>
                <Badge className="bg-blue-100 text-blue-700">
                  {[searchData.resolvedCity, searchData.resolvedCountry]
                    .filter(Boolean)
                    .join(", ") || "Resolved destination"}
                </Badge>
              </div>

              <DestinationCard
                featured
                name={searchData.primary.name}
                city={searchData.primary.city}
                state={searchData.primary.state}
                country={searchData.primary.country}
                category={searchData.primary.category}
                imageUrl={pickImage(searchData.primary)}
                onPlanTrip={() =>
                  navigateToPlanTrip(
                    searchData.primary?.city ?? searchData.resolvedCity,
                    searchData.primary?.name ?? activeQuery
                  )
                }
              />
            </div>
          )}

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-slate-900">
                Explore Nearby
                {searchData.resolvedCity ? ` in ${searchData.resolvedCity}` : ""}
              </h3>
              <span className="text-xs text-slate-500">
                {combinedResults.length} place{combinedResults.length === 1 ? "" : "s"} · via Geoapify
              </span>
            </div>

            {combinedResults.length === 0 ? (
              <div className={`rounded-2xl p-6 text-center text-sm text-slate-600 ${glass}`}>
                No additional nearby attractions were returned for this location.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {combinedResults.map((place) => (
                  <DestinationCard
                    key={place.id}
                    name={place.name}
                    city={place.city}
                    state={place.state}
                    country={place.country}
                    category={place.category}
                    imageUrl={pickImage(place)}
                    onPlanTrip={() =>
                      navigateToPlanTrip(
                        place.city ?? searchData.resolvedCity,
                        place.name
                      )
                    }
                  />
                ))}
              </div>
            )}

            {pagination.hasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="gap-2 border-blue-200 bg-white/80 hover:bg-white"
                >
                  {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loadingMore ? "Loading..." : "Load More"}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search Results: City Mode (Explore <City>) */}
      {isSearching && !loading && !error && searchData?.mode === "city" && (
        <div className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Explore {searchData.resolvedCity || activeQuery}
              </h3>
              {(searchData.resolvedState || searchData.resolvedCountry) && (
                <p className="text-xs text-slate-500">
                  {[searchData.resolvedState, searchData.resolvedCountry]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
            </div>
            <span className="text-xs text-slate-500">
              {combinedResults.length} attraction{combinedResults.length === 1 ? "" : "s"} · via Geoapify
            </span>
          </div>

          {combinedResults.length === 0 ? (
            <div className={`rounded-2xl p-6 text-center text-sm text-slate-600 ${glass}`}>
              No tourist attractions were returned for{" "}
              {searchData.resolvedCity || activeQuery}.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {combinedResults.map((place) => (
                <DestinationCard
                  key={place.id}
                  name={place.name}
                  city={place.city}
                  state={place.state}
                  country={place.country}
                  category={place.category}
                  imageUrl={pickImage(place)}
                  onPlanTrip={() =>
                    navigateToPlanTrip(
                      place.city ?? searchData.resolvedCity,
                      place.name
                    )
                  }
                />
              ))}
            </div>
          )}

          {pagination.hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="gap-2 border-blue-200 bg-white/80 hover:bg-white"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                {loadingMore ? "Loading..." : "Load More"}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
