import assert from "node:assert/strict";
import { mkdirSync, renameSync } from "node:fs";
import { chromium, webkit } from "playwright";

const review = process.env.QA_BASE_URL ?? "http://127.0.0.1:4176";
const offlineBuild = process.env.QA_DIRECT_URL ?? "http://127.0.0.1:4175";
for (const base of [review, offlineBuild]) assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
const output = "output/interaction";
mkdirSync(output, { recursive: true });
const failures = [];
let checks = 0;
function check(value, label) {
  checks++;
  assert(value, label);
}

async function exercise(browser, width) {
  const name = browser.browserType().name() + "-" + width;
  const touch = width < 900;
  const record = width === 390 || width === 1440;
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : 844 },
    reducedMotion: record ? "no-preference" : "reduce",
    hasTouch: touch,
    recordVideo: record ? { dir: output, size: { width, height: 844 } } : undefined,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  const requests = [];
  let blockPhoto = true;
  let finishInterrupted;
  const interrupted = new Promise(resolve => { finishInterrupted = resolve; });
  page.on("pageerror", error => errors.push(error.message));
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (![review, offlineBuild].includes(url.origin)) return route.abort();
    if (url.pathname === "/api/quote") {
      requests.push(req.postDataJSON());
      const success = requests.length > 1;
      if (requests.length === 2) await interrupted;
      else await new Promise(resolve => setTimeout(resolve, 550));
      return route.fulfill({ status: success ? 200 : 503, json: { ok: success } }).catch(() => {});
    }
    if (req.method() !== "GET") return route.abort();
    if (url.pathname.includes("desk-change") && blockPhoto) return route.abort();
    return route.continue();
  });
  const find = selector => page.locator(selector);
  const focus = selector => page.waitForFunction(css => document.activeElement?.matches(css), selector);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const go = async url => {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
  };
  try {
    await go(review + "/");
    if (touch) {
      await find(".atlas-nav__menu").tap();
      await focus(".mobile-nav__top button");
      await page.keyboard.press("Shift+Tab");
      await focus(".mobile-nav__quote");
      await page.keyboard.press("Tab");
      await focus(".mobile-nav__top button");
      await page.keyboard.press("Escape");
      await focus(".atlas-nav__menu");
      check(!await find("main").evaluate(el => el.inert), "menu unlock");
    } else {
      const action = find(".ria-hero .atlas-button");
      await action.hover({ position: { x: 5, y: 15 } });
      check(await action.evaluate(el => !!el.style.getPropertyValue("--arrow-x")), "fine pointer");
      await action.dispatchEvent("pointercancel");
      check(await action.evaluate(el => !el.style.getPropertyValue("--arrow-x")), "pointer reset");
    }
    const tab = find("#service-desk-tab-change");
    await tab.evaluate(el => el.scrollIntoView({ block: "center" }));
    if (touch) await tab.tap(); else await tab.click();
    await find(".desk-retry").waitFor();
    blockPhoto = false;
    await find(".desk-retry").click();
    await page.waitForFunction(() => document.querySelector('[data-photo="ready"] img')?.naturalWidth);
    await tab.focus();
    await page.keyboard.press("ArrowRight");
    await focus("#service-desk-tab-claim");
    await page.keyboard.press("End");
    await focus("#service-desk-tab-documents");
    await page.locator('[role="tablist"]').evaluate(el => el.dir = "rtl");
    await page.keyboard.press("ArrowRight");
    await focus("#service-desk-tab-claim");
    check(await find('[role="tab"][aria-selected="true"]').count() === 1, "single tab");
    await page.waitForTimeout(300);
    check(await find(".selection-rule").evaluate(el => {
      const a = el.getBoundingClientRect();
      const b = document.querySelector('[aria-selected="true"]').getBoundingClientRect();
      return Math.abs(a.x - b.x) < 2 && Math.abs(a.bottom - b.bottom) < 2;
    }), "selection alignment");
    const prior = await page.evaluate(() => scrollY);
    await find(".broker-cases__file a").evaluate(el => el.click());
    await page.waitForURL("**/contact");
    await find("#quote-request").waitFor();
    await page.goBack();
    await page.waitForFunction(y => Math.abs(scrollY - y) < 20, prior);
    await go(review + "/faq");
    const input = find("#faq-search");
    await input.fill("missing-answer-xyz");
    check(await find(".faq-search__empty").isVisible(), "empty search");
    await input.fill("sr22");
    await input.press("Enter");
    await focus("summary");
    await page.keyboard.press("Escape");
    await focus("#faq-search");
    await input.press("Escape");
    check(await find(".answer-drawer").count() === 17, "clear all");
    await input.fill("claim");
    await input.press("ArrowDown");
    await focus("summary");
    await page.keyboard.press("ArrowUp");
    await focus("#faq-search");
    await input.fill("earthquake");
    check(await find(".answer-drawer").count() === 1, "latest query only");
    await go(review + "/contact?coverage=business#quote-request");
    const send = find(".quote-request__submit button");
    await find("#quote-name").fill("Example Visitor");
    await find("#quote-email").fill("visitor@example.com");
    await find("#quote-message").fill("Local fixture only");
    await find(".quote-request__consent a").click();
    await page.waitForURL("**/privacy");
    await page.getByRole("heading", { name: "Scope of this notice" }).waitFor();
    await page.goBack();
    await find("#quote-name").waitFor();
    check(await find("#quote-name").inputValue() === "Example Visitor", "draft restored");
    check(await find("#quote-coverage").inputValue() === "business", "preselection");
    await find("#quote-coverage").selectOption("home");
    await context.setOffline(true);
    await page.waitForFunction(() => document.querySelector(".quote-request__submit button")?.disabled);
    check(!requests.length, "offline no send");
    await context.setOffline(false);
    await page.waitForFunction(() => !document.querySelector(".quote-request__submit button")?.disabled);
    const start = await send.boundingBox();
    await send.evaluate(el => { el.click(); el.click(); });
    await page.waitForFunction(() => document.querySelector("fieldset")?.getAttribute("aria-busy") === "true");
    check(Math.abs(start.width - (await send.boundingBox()).width) < 1, "stable progress width");
    await find(".quote-request__submit a").waitFor();
    check(requests.length === 1 && await find("#quote-message").inputValue() === "Local fixture only", "duplicate guard and draft");
    const retry = page.waitForRequest(req => new URL(req.url()).pathname === "/api/quote");
    await send.click();
    await retry;
    await find(".quote-request__consent a").click();
    await page.waitForURL("**/privacy");
    await page.getByRole("heading", { name: "Scope of this notice" }).waitFor();
    await page.goBack();
    await find("#quote-name").waitFor();
    finishInterrupted();
    check(await find("#quote-coverage").inputValue() === "home", "manual choice survives Back");
    check((await find(".quote-request__submit p").innerText()).includes("interrupted"), "interruption notice");
    await send.click();
    await find(".quote-request__call a").focus();
    await find(".quote-request__success").waitFor();
    check(await find(".quote-request__call a").evaluate(el => el === document.activeElement), "no focus theft");
    check(requests.length === 3 && requests.every(r => r.coverage === "home" && r.idempotencyKey === requests[0].idempotencyKey), "retry identity");
    await go(offlineBuild + "/contact?coverage=home#quote-request");
    check(await find(".quote-direct a").count() === 2 && !await find("form").count(), "unavailable channel");
    check(await find(".quote-request .ria-kicker").innerText().then(t => /renters/i.test(t)), "coverage context");
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
    await page.addStyleTag({ content: "html {font-size:200% !important}" });
    await find(".quote-direct a").first().evaluate(el => el.append(" — Telefonische Versicherungsberatung anfordern"));
    check(await fits(), "200% text + translated label");
    check(!errors.length, errors.join(", "));
    console.log(name, "passed");
  } catch (error) {
    failures.push([name, error.message, error.stack.split("\n").find(line => line.includes("qa-interaction-system"))]);
    await page.screenshot({ path: output + "/" + name + "-failure.jpg" });
  } finally {
    finishInterrupted();
    const video = page.video();
    await context.close();
    if (video) renameSync(await video.path(), output + "/" + name + ".webm");
  }
}
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    await Promise.all([320, 390, 768, 1440].map(width => exercise(browser, width)));
  } finally { await browser.close(); }
}
console.log(JSON.stringify({ checks, failures }, null, 2));
if (failures.length) process.exitCode = 1;
