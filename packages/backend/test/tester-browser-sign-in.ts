// Signs a Playwright page in for the token-mode browser suites.
// ponytail: the sessionStorage half is removed once #1181 (token-session-and-signout) is merged: the app no longer reads the key.
// (a) the sessionStorage seed signs in on main, where POST /auth/token-login does not exist;
// (b) the token-login call signs in after token-session-and-signout: the context's request shares the cookie jar with its pages,
//     so the session cookie lands in the page. 204 is the new route, 404 is main; anything else is a broken setup.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PageLike = any;

export async function signInWithToken(page: PageLike, baseUrl: string, token: string | undefined): Promise<void> {
  if (!token) throw new Error("signInWithToken: no token");
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), token);
  const res = await page.context().request.post(new URL("/auth/token-login", baseUrl).href, { data: { token } });
  if (res.status() !== 204 && res.status() !== 404) throw new Error(`token-login answered ${res.status()}`);
}
