const BLOCKED_IMAGE_DOMAINS = [
  "instagram.com",
  "cdninstagram.com",
  "facebook.com",
  "fbcdn.net",
  "fbsbx.com",
  "pinterest.com",
  "pinimg.com",
  "istockphoto.com",
  "shutterstock.com",
  "gettyimages.com",
  "alamy.com",
  "dreamstime.com",
  "depositphotos.com",
  "tiktok.com",
  "youtube.com",
  "ytimg.com",
  "picsum.photos",
  "researchgate.net",
  "academia.edu",
  "semanticscholar.org",
];

/**
 * Validates that a URL is an HTTPS photo URL from an allowed host.
 */
export function isValidImage(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return false;

    if (
      BLOCKED_IMAGE_DOMAINS.some(
        (domain) =>
          url.hostname === domain || url.hostname.endsWith(`.${domain}`)
      )
    ) {
      return false;
    }

    const lowerPath = url.pathname.toLowerCase();
    if (
      /\.(svg|ico|gif)(\?|$)/i.test(lowerPath) ||
      /crawler|tracking|pixel|placeholder|favicon|sprite|logo|avatar|default-thumb|location-map|study-area/i.test(
        lowerPath
      )
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}
