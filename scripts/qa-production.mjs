import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fullSiteMiddleware as middleware } from "../middleware.js";

const failures = [];
let checks = 0;
const check = (condition, message) => {
  checks += 1;
  if (!condition) failures.push(message);
};

const robots = readFileSync(resolve("public/robots.txt"), "utf8");
const homepage = readFileSync(resolve("index.html"), "utf8");
const static404 = readFileSync(resolve("public/404.html"), "utf8");
const sitemap = readFileSync(resolve("public/sitemap.xml"), "utf8");
const vercelConfig = JSON.parse(readFileSync(resolve("vercel.json"), "utf8"));
const distDir = resolve(process.env.QA_DIST_DIR ?? "dist");

check(robots.includes("Allow: /"), "Production robots.txt does not allow the public site");
check(robots.includes("Sitemap: https://www.raflainsurance.com/sitemap.xml"), "Production sitemap directive is missing");
check(!homepage.includes('name="robots" content="noindex'), "Homepage contains a noindex directive");
check(static404.includes('content="noindex, nofollow, noarchive"'), "Static 404 robots meta is incomplete");
check((static404.match(/<a\s/g) ?? []).length === 4, "Static 404 recovery links are incomplete");

const publicRoutes = [...sitemap.matchAll(/<loc>https:\/\/www\.raflainsurance\.com(\/[^<]*)<\/loc>/g)]
  .map((match) => match[1])
  .filter((route) => route !== "/");
const titles = new Set();
const descriptions = new Set();
const built404 = readFileSync(resolve(distDir, "404.html"), "utf8");
check(built404.includes('name="robots" content="noindex, nofollow, noarchive"'), "Built error page must remain noindex");
check(built404.includes('class="not-found-atlas"'), "Built error page must use the designed recovery template");
check(built404.includes('href="sms:+12138795955"'), "Built error page must retain the current text contact");
check(publicRoutes.length === 24, "Sitemap must include all 25 public pages");
check(vercelConfig.cleanUrls === true && vercelConfig.trailingSlash === false, "Clean static routing configuration is missing");
check(!vercelConfig.rewrites?.some(rule => rule.destination === "/index.html"), "App-shell rewrites bypass route HTML");
for (const route of ["/", ...publicRoutes]) {
  const html = readFileSync(resolve(distDir, route === "/" ? "index.html" : `${route.slice(1)}.html`), "utf8");
  const canonical = `https://www.raflainsurance.com${route}`;
  if (!process.env.QA_DIST_DIR || distDir === resolve("dist")) {
    const targets = [...html.matchAll(/href="(https:\/\/quotzal\.com[^"]*)"/g)].map(match => match[1]);
    check(targets.length >= 3 && targets.every(url => /^https:\/\/quotzal\.com\/rafla\/quote(?:\?coverage=(auto|home|business|specialty))?$/.test(url)), route + ": unexpected Rafla quote target");
    check(!/href="\/contact[^"]*#quote-request"/.test(html), route + ": stale quote link");
    if (route === "/services") for (const line of ["auto", "home", "business", "specialty"]) {
      check(targets.includes("https://quotzal.com/rafla/quote?coverage=" + line), "Missing quote link for " + line);
    }
  }
  const title = html.match(/<title>(.*?)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]*)"/ )?.[1];
  check(Boolean(title) && !titles.has(title), `${route}: missing or duplicate title`);
  check(Boolean(title) && title.length <= 65, `${route}: title exceeds 65 characters`);
  check(Boolean(description) && !descriptions.has(description), `${route}: missing or duplicate description`);
  check(Boolean(description) && description.length <= 170, `${route}: description exceeds 170 characters`);
  titles.add(title); descriptions.add(description);
  check(html.includes(`rel="canonical" href="${canonical}"`), `${route}: incorrect canonical`);
  check(html.includes(`property="og:url" content="${canonical}"`), `${route}: incorrect Open Graph URL`);
  check((html.match(/<h1[ >]/g) ?? []).length === 1, `${route}: expected one server-rendered h1`);
  check(html.includes("<main") && html.includes('type="application/ld+json"'), `${route}: crawlable content/schema missing`);
  check(!html.includes('id="root"></div>'), `${route}: empty app shell`);
  check(!/noindex/.test(html), `${route}: unexpected noindex`);
  check(!html.includes("Open preparation guide") && !html.includes("Prepare for a quote"), `${route}: obsolete quote-guide CTA remains in prerendered HTML`);
  if (route === "/contact") {
    const online = process.env.QA_DIST_DIR === "dist-review" || Boolean(process.env.RESEND_API_KEY?.trim() && process.env.QUOTE_FROM_EMAIL?.trim());
    check(html.includes('id="quote-request"') && (online
      ? html.includes('id="quote-name"') && html.includes('id="quote-message"')
      : html.includes('class="quote-direct"') && html.includes('href="tel:+13105727246"') && html.includes('href="sms:+12138795955"') && !html.includes('<form')),
    "Contact page must match the configured quote channel");
  }
}

const servicesHtml = readFileSync(resolve(distDir, "services.html"), "utf8");
for (const path of [
  "/auto-insurance-los-angeles-ca",
  "/home-insurance-los-angeles-ca",
  "/sr22-insurance-los-angeles",
  "/no-license-auto-insurance-los-angeles",
  "/commercial-auto-insurance-los-angeles",
]) check(servicesHtml.includes(`href="${path}"`), `Services hub is missing direct coverage-guide link ${path}`);

const privacyHtml = readFileSync(resolve(distDir, "privacy.html"), "utf8");
check(privacyHtml.includes("When online quote requests are available") && privacyHtml.includes("If the form is unavailable"), "Privacy page must describe both quote request states");
const accessibilityHtml = readFileSync(resolve(distDir, "accessibility.html"), "utf8");
check(accessibilityHtml.includes("online forms when available") && !accessibilityHtml.includes("quote dialog"), "Accessibility page must describe the current form and control types");

for (const host of ["raflainsurance.com", "www.raflainsurance.com"]) {
  const cleanResponse = await middleware(new Request(`https://${host}/insurance/mar-vista`));
  check(cleanResponse.status === 200, `${host}: clean request returned ${cleanResponse.status}`);
  check(cleanResponse.headers.get("x-middleware-next") === "1", `${host}: clean request did not continue to the full site`);
  check(!cleanResponse.headers.has("x-robots-tag"), `${host}: clean request retained a noindex header`);

  const queryResponse = await middleware(new Request(`https://${host}/insurance/mar-vista?q=private&utm_source=test`));
  check(queryResponse.status === 308, `${host}: query cleanup returned ${queryResponse.status}`);
  check(queryResponse.headers.get("location") === `https://${host}/insurance/mar-vista`, `${host}: query cleanup target is incorrect`);
  for (const coverage of ["auto", "home", "business", "specialty"]) {
    const categoryResponse = await middleware(new Request(`https://${host}/contact?coverage=${coverage}`));
    check(categoryResponse.status === 200, `${host}: supported ${coverage} quote selection was redirected`);
  }
  const mixedQuery = await middleware(new Request(`https://${host}/contact?coverage=home&email=private@example.com`));
  check(mixedQuery.status === 308 && mixedQuery.headers.get("location") === `https://${host}/contact?coverage=home`, `${host}: quote query cleanup did not preserve only the supported coverage`);
  const invalidQuery = await middleware(new Request(`https://${host}/contact?coverage=invalid`));
  check(invalidQuery.status === 308 && invalidQuery.headers.get("location") === `https://${host}/contact`, `${host}: invalid quote selection was retained`);
}

console.log(JSON.stringify({ checks, failures }, null, 2));
if (failures.length) process.exitCode = 1;
