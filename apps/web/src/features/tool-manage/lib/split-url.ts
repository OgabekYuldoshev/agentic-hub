/** "/x?lang=uz&id={number}": the path without its query, and the parameters the query names. */
export function splitQuery(typed: string): { path: string; query: { name: string; example: string }[] } {
  const [path = ""] = typed.trim().split("#");
  const start = path.indexOf("?");
  if (start < 0) return { path, query: [] };
  const query = [...new URLSearchParams(path.slice(start + 1))].map(([name, value]) => ({
    name,
    // "{number}" only marks a place, it is not a value
    example: /^\{.*\}$/.test(value) ? "" : value
  }));
  return { path: path.slice(0, start), query };
}

/** "https://a.uz/x" as its domain and the rest; null when it does not begin with a domain. */
export function splitDomain(typed: string): { domain: string; path: string } | null {
  const [start = ""] = /^https?:\/\/[^/?#]+/i.exec(typed.trim()) ?? [];
  const domain = URL.parse(start)?.origin;
  return domain ? { domain, path: typed.trim().slice(start.length) } : null;
}
