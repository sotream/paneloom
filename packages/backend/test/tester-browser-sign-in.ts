// Signs a Playwright page in for the token-mode browser suites: POST /auth/token-login through the context's request,
// which shares the cookie jar with its pages, so the session cookie lands in the page (token-session-and-signout).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PageLike = any;

export async function signInWithToken(page: PageLike, baseUrl: string, token: string | undefined): Promise<void> {
  if (!token) throw new Error("signInWithToken: no token");
  const res = await page.context().request.post(new URL("/auth/token-login", baseUrl).href, { data: { token } });
  if (res.status() !== 204) throw new Error(`token-login answered ${res.status()}`);
}
