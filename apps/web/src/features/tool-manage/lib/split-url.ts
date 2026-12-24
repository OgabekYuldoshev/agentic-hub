/** "https://a.uz/x?lang=uz&id={number}": the address without its query, and the parameters the query names. */
export function splitUrl(typed: string): { url: string; query: { name: string; example: string }[] } {
  const [address = ""] = typed.trim().split("#");
  const start = address.indexOf("?");
  if (start < 0) return { url: address, query: [] };
  const query = [...new URLSearchParams(address.slice(start + 1))].map(([name, value]) => ({
    name,
    // "{number}" only marks a place, it is not a value
    example: /^\{.*\}$/.test(value) ? "" : value
  }));
  return { url: address.slice(0, start), query };
}

export const domainOf = (url: string) => URL.parse(url)?.origin;
