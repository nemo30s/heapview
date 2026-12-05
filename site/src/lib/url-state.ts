/**
 * What the URL holds so a link or a reload shows the same thing (blueprint, _State lives in the
 * URL_): `?view=memory&input=42,7,19,3&step=5`. Pages may keep other parameters of their own.
 */
export interface UrlState {
  readonly view?: string;
  readonly input?: string;
  readonly step: number;
}

/**
 * Reads the state from query parameters. A `view` the page does not offer and a `step` that is
 * not a whole number are ignored rather than failing, so an old or hand-edited link still opens.
 */
export function readUrlState(params: URLSearchParams, views: readonly string[] = []): UrlState {
  const view = params.get("view");
  const input = params.get("input");
  const step = Number(params.get("step") ?? "0");
  return {
    ...(view !== null && views.includes(view) ? { view } : {}),
    ...(input !== null ? { input } : {}),
    step: Number.isSafeInteger(step) && step > 0 ? step : 0,
  };
}

/**
 * `params` with the state written in, leaving other parameters alone. Step 0 and a missing view
 * or input are left out, so the plain page URL stays plain.
 */
export function writeUrlState(params: URLSearchParams, state: UrlState): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (name: string, value: string | undefined) => {
    if (value === undefined) next.delete(name);
    else next.set(name, value);
  };
  set("view", state.view);
  set("input", state.input);
  set("step", state.step === 0 ? undefined : String(state.step));
  return next;
}

/**
 * The address to replace the current one with: the same path and fragment, so a skip link or an
 * anchor the reader followed survives, and no `?` when there is nothing to keep.
 */
export function stateHref(
  location: Pick<Location, "pathname" | "hash">,
  params: URLSearchParams,
): string {
  const query = params.toString();
  return `${location.pathname}${query === "" ? "" : `?${query}`}${location.hash}`;
}
