/** For every call that carries a key: a redirect could take it, and what is sent with it, to another server. */
export const strictFetch: typeof fetch = (input, init) => fetch(input, { ...init, redirect: "error" });

export const originOf = (url: string | null) => (url === null ? null : new URL(url).origin);
