export type DestinationCategory =
  | "Monument"
  | "Beach"
  | "Hill Station"
  | "Temple"
  | "Palace"
  | "Waterfall"
  | "Nature"
  | "City Attraction"
  | "Fort"
  | "Heritage";

export interface CuratedDestination {
  id: string;
  name: string;
  city: string;
  state: string;
  category: DestinationCategory;
  imageUrl: string;
}

export interface DiscoveredPlace {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  coordinates: {
    lat: number | null;
    lng: number | null;
  };
  category: string | null;
  address: string | null;
  imageUrl: string | null;
  source: "geoapify";
}

export interface PlacesSearchResponse {
  success: true;
  mode: "attraction" | "city" | "empty";
  query: string;
  resolvedCity: string | null;
  resolvedState: string | null;
  resolvedCountry: string | null;
  primary: DiscoveredPlace | null;
  results: DiscoveredPlace[];
  pagination: {
    limit: number;
    offset: number;
    count: number;
    hasMore: boolean;
    nextOffset: number | null;
  };
  meta: {
    provider: "geoapify";
    cached: boolean;
    durationMs: number;
  };
}
