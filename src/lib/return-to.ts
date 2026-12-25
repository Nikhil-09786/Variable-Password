const KEY = "uvas_return";
const MAX_AGE_MS = 10 * 60_000;

/** Remembers an app's request while the user signs in. */
export function rememberReturn(path: string): void {
  sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
}

/** Where to go after signing in. Only our own consent page is allowed, never an outside address. */
export function takeReturn(): string {
  try {
    const { path, at } = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    sessionStorage.removeItem(KEY);
    if (typeof path === "string" && path.startsWith("/authorize?") && Date.now() - at < MAX_AGE_MS) return path;
  } catch {
    // Storage is blocked or damaged: use the normal page.
  }
  return "/account";
}
