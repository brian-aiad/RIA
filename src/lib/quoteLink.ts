type Coverage = "auto" | "home" | "business" | "specialty";

// Never forward the page query, draft or customer details. The review
// build keeps the isolated form for local delivery and recovery tests.
export function quoteLink(coverage?: Coverage) {
  const query = coverage ? "?coverage=" + coverage : "";
  return import.meta.env.MODE === "production"
    ? "https://quotzal.com/rafla/quote" + query
    : "/contact" + query + "#quote-request";
}
