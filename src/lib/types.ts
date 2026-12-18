/** The only release-group types earwrm surfaces (per the project brief). */
export const RELEASE_TYPES = ["Album", "Single", "EP", "Mixtape", "Compilation"] as const;
export type ReleaseType = (typeof RELEASE_TYPES)[number];

/** A release-group, normalised out of MusicBrainz into what the UI renders. */
export type Release = {
  id: string; // MusicBrainz release-group MBID
  title: string;
  artist: string;
  year: number | null;
  type: ReleaseType;
  initials: string;
  c1: string;
  c2: string;
  coverUrl: string | null;
};

/** The English Wikipedia article a blurb was read from. `modified`: the text was cut short, not just excerpted. */
export type BlurbSource = { title: string; url: string; modified: boolean };

export type ReleaseDetail = Release & {
  label: string | null;
  /** Never render this directly: go through `creditedBlurb`, which drops a blurb that has no source. */
  blurb: string | null;
  blurbSource: BlurbSource | null;
  tracks: string[] | null;
};

/**
 * Wikipedia article text is CC BY-SA 4.0. Its reuse terms (read 2026-12-11) ask for a
 * link to the article, a licence notice with a link to the licence, and a note when the
 * text was changed. See docs/EXTERNAL-SOURCES.md.
 */
const WIKIPEDIA_ARTICLE_PREFIX = "https://en.wikipedia.org/wiki/";
/** Built from the title only, never from a URL in an upstream response. */
export function wikipediaArticleUrl(title: string): string {
  return WIKIPEDIA_ARTICLE_PREFIX + encodeURIComponent(title.replace(/ /g, "_"));
}

export const WIKIPEDIA_LICENSE = {
  name: "CC BY-SA 4.0",
  url: "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;

export type CreditedBlurb = {
  text: string;
  articleTitle: string;
  articleUrl: string;
  licenseName: string;
  licenseUrl: string;
  /** "Excerpt", or "Excerpt, shortened" when the sentence was cut. */
  note: string;
};

/**
 * The only way the release screen gets a blurb to show. A blurb with no usable source
 * yields null, so it cannot be rendered without its credit.
 */
export function creditedBlurb(
  detail: Pick<ReleaseDetail, "blurb" | "blurbSource"> | null | undefined,
): CreditedBlurb | null {
  if (typeof detail?.blurb !== "string") return null;
  const text = detail.blurb.trim();
  const src = detail?.blurbSource;
  if (!text || !src) return null;
  // `src` crossed the network as JSON, so check the shape rather than trust the type.
  if (typeof src.title !== "string" || !src.title.trim() || typeof src.url !== "string") return null;
  if (typeof src.modified !== "boolean") return null;
  try {
    if (src.url !== wikipediaArticleUrl(src.title)) return null;
  } catch {
    // An unpaired surrogate cannot be encoded as an article title.
    return null;
  }
  return {
    text,
    articleTitle: src.title,
    articleUrl: src.url,
    licenseName: WIKIPEDIA_LICENSE.name,
    licenseUrl: WIKIPEDIA_LICENSE.url,
    note: src.modified === true ? "Excerpt, shortened" : "Excerpt",
  };
}

export type Entry = {
  releaseId: string;
  rating: number; // 0 = logged with no rating, else 0.5..5 in halves
  review: string;
  date: string; // ISO yyyy-mm-dd
};

export type ListRecord = {
  id: string;
  name: string;
  desc: string;
  ids: string[];
};

export type Settings = {
  privateDiary: boolean;
  halfStars: boolean;
  recap: boolean;
  autoQueue: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  privateDiary: true,
  halfStars: true,
  recap: false,
  autoQueue: true,
};
