import { assetPath } from "./links";

/** One search result as the dialog lists it. */
export interface SearchHit {
  readonly url: string;
  readonly title: string;
  /** The C++ type the topic models, such as `std::unordered_set<Key>`, when it has one. */
  readonly cpp: string | undefined;
  /** A passage around the match, as HTML whose only tags are Pagefind's `<mark>`. */
  readonly excerpt: string;
}

/** What Pagefind returns for one result, for the fields the dialog reads. */
export interface PagefindData {
  readonly url: string;
  readonly excerpt: string;
  readonly meta: Readonly<Record<string, string | undefined>>;
}

/** The part of Pagefind's JavaScript API (https://pagefind.app/docs/api/) the dialog uses. */
export interface Pagefind {
  options(options: { baseUrl: string }): Promise<void>;
  /** Resolves to null when a later call superseded this one. */
  debouncedSearch(
    query: string,
  ): Promise<{ results: readonly { data(): Promise<PagefindData> }[] } | null>;
}

/**
 * Whether a key press opens search: ⌘K or Ctrl+K anywhere, and `/` when the reader is not typing
 * (blueprint, "Keyboard first").
 */
export function opensSearch(
  e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
  typing: boolean,
): boolean {
  if (e.altKey || e.shiftKey) return false;
  if (e.metaKey || e.ctrlKey) return e.key.toLowerCase() === "k";
  return e.key === "/" && !typing;
}

/** Turns Pagefind's result into a hit, titled by the page's first heading. */
export function toHit(data: PagefindData): SearchHit {
  return {
    url: data.url,
    title: data.meta["title"] ?? data.url,
    cpp: data.meta["cpp"],
    excerpt: data.excerpt,
  };
}

/** Loads the index `pagefind` wrote into the built site, so result links include the base. */
export async function loadPagefind(base: string): Promise<Pagefind> {
  const pagefind = (await import(
    /* @vite-ignore */ assetPath(base, "pagefind/pagefind.js")
  )) as Pagefind;
  await pagefind.options({ baseUrl: base });
  return pagefind;
}
