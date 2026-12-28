import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:4175";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "The visual system suite only accepts a loopback preview.");
const routes = ["/", "/services", "/contact", "/faq", "/about", "/locations", "/auto-insurance-los-angeles-ca", "/insurance/mar-vista", "/privacy", "/accessibility", "/404"];
const sizes = [[320, 640], [390, 844], [620, 844], [621, 844], [640, 844], [641, 844], [768, 1024], [844, 390], [900, 700], [901, 700], [1440, 900]];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
page.setDefaultTimeout(10_000);
let checks = 0;
const failures = [];
const check = (ok, note) => { checks++; if (!ok) failures.push(note); };
const metric = async () => page.evaluate(() => {
  const get = selector => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { top: rect.top, height: rect.height, width: rect.width, right: rect.right };
  };
  return {
    main: document.querySelectorAll("main").length,
    heading: document.querySelectorAll("main h1").length,
    width: document.documentElement.scrollWidth,
    font: getComputedStyle(document.body).fontFamily,
    h1Font: getComputedStyle(document.querySelector("main h1")).fontFamily,
    hero: get(".ria-hero__office"),
    heroTitle: get(".ria-hero h1"),
    heroAction: get(".ria-hero__actions .atlas-button"),
    dossier: get(".dossier-hero__visual"),
  };
});
for (const route of routes) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto(base + route, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const result = await metric();
    check(result.main === 1 && result.heading === 1, width + "x" + height + " " + route + ": one main and heading");
    check(result.width <= width + 1, width + "x" + height + " " + route + ": horizontal overflow " + (result.width - width) + "px");
    check(result.font.includes("Source Sans 3 Variable"), route + ": body font " + result.font);
    check(result.h1Font.includes("Source Sans 3 Variable"), route + ": heading font " + result.h1Font);
    if (route === "/" && width === 844 && height === 390) {
      const top = await page.locator(".ria-hero__actions .atlas-button").evaluate(el => el.getBoundingClientRect().bottom);
      check(top <= height + 1, "short landscape 844x390: quote button ends at y=" + Math.round(top));
    }
  }
}

await page.goto(base + "/", { waitUntil: "networkidle" });
const breakpoints = [];
for (const width of [620, 621, 640, 641, 900, 901]) {
  await page.setViewportSize({ width, height: 844 });
  breakpoints.push({ width, ...(await page.evaluate(() => {
    const title = document.querySelector(".ria-hero h1").getBoundingClientRect();
    const image = document.querySelector(".ria-hero__office").getBoundingClientRect();
    return { titleSize: parseFloat(getComputedStyle(document.querySelector(".ria-hero h1")).fontSize), titleTop: title.top, imageTop: image.top, imageHeight: image.height };
  })) });
}
for (let i = 1; i < breakpoints.length; i++) {
  const before = breakpoints[i - 1], after = breakpoints[i];
  if (after.width - before.width === 1) {
    check(Math.abs(after.titleSize - before.titleSize) <= 2, before.width + "->" + after.width + "px: abrupt home-title type change");
    check(Math.abs(after.imageHeight - before.imageHeight) <= 16, before.width + "->" + after.width + "px: abrupt home-image size change");
  }
}
console.log(JSON.stringify({ checks, routes: routes.length, sizes: sizes.length, breakpoints, failures }, null, 2));
await browser.close();
if (failures.length) process.exitCode = 1;
