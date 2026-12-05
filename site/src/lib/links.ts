export const repoUrl = "https://github.com/nemo30s/heapview";

/** Joins the deploy base (`/heapview` or `/heapview/`) and a site path into a link ending in `/`. */
export function withBase(base: string, path: string): string {
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  return `${base.replace(/\/+$/, "")}/${trimmed === "" ? "" : `${trimmed}/`}`;
}
