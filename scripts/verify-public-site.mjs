import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5201").origin;
const checkCanonicalHosts = process.argv.includes("--check-canonical-hosts");
if (checkCanonicalHosts) {
  assert.equal(origin, "https://pokepilot.app", "Host checks are production-only");
}
let checks = 0;
async function get(path, status = 200) {
  const response = await fetch(new URL(path, origin), {
    redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, status, `${path}: unexpected HTTP status`);
  checks++;
  return response;
}

const homepage = await get("/");
const html = await homepage.text();
assert.match(html, /id="root"/);
assert.match(html, /<noscript>[\s\S]*href="\/help\/ko\.html"[\s\S]*<\/noscript>/);
assert.equal(await (await get("/?auth_error=google")).text(), html);
const csp = homepage.headers.get("content-security-policy") ?? "";
assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com(?:;|\s)/);
assert.match(csp, /connect-src[^;]*https:\/\/cloudflareinsights\.com(?:;|\s)/);
assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);

const sitemap = new JSDOM(await (await get("/sitemap.xml")).text(), { contentType: "application/xml" });
const site = "https://pokepilot.app";
const documents = new Map();
const titles = new Set();
const descriptions = new Set();
for (const loc of sitemap.window.document.querySelectorAll("loc")) {
  const canonical = new URL(loc.textContent);
  const path = canonical.pathname;
  assert.equal(canonical.href, site + path, `${path}: expected a clean production URL`);
  assert.ok(!documents.has(path), `${path}: duplicate sitemap entry`);
  const response = path === "/" ? homepage : await get(path);
  const page = new JSDOM(path === "/" ? html : await response.text(), { url: canonical.href });
  const doc = page.window.document;
  assert.doesNotMatch(response.headers.get("x-robots-tag") ?? "", /\b(noindex|none)\b/i, path);
  assert.doesNotMatch(doc.querySelector('meta[name="robots"]')?.content ?? "", /\b(noindex|none)\b/i, path);
  assert.equal(doc.querySelectorAll('link[rel="canonical"]').length, 1, path);
  assert.equal(doc.querySelector('link[rel="canonical"]').getAttribute("href"), canonical.href, path);
  assert.ok(doc.querySelector("h1")?.textContent.trim(), `${path}: missing heading`);
  const description = doc.querySelector('meta[name="description"]')?.content.trim();
  assert.ok(doc.title && !titles.has(doc.title), `${path}: missing or duplicate title`);
  assert.ok(description && !descriptions.has(description), `${path}: missing or duplicate description`);
  titles.add(doc.title);
  descriptions.add(description);
  const languages = Object.fromEntries([...doc.querySelectorAll('link[rel="alternate"][hreflang]')]
    .map(link => [link.hreflang, link.getAttribute("href")]));
  if (path !== "/" && path !== "/privacy.html") {
    assert.deepEqual(Object.keys(languages).sort(), ["en", "ko", "x-default"], path);
    assert.equal(languages[doc.documentElement.lang], canonical.href, path);
    assert.equal(languages["x-default"], languages.en, path);
    assert.notEqual(languages.ko, languages.en, path);
  }
  documents.set(path, {
    languages,
    anchors: new Set([...doc.querySelectorAll("[id]")].map(node => node.id)),
    links: [...doc.querySelectorAll("a[href]")].map(link => new URL(link.href)),
  });
  page.window.close();
  if (path === "/") continue;
  const alias = path.replace(/\.html$/, "");
  for (const variant of [alias, `${alias}/`]) {
    const redirect = await get(variant, 301);
    assert.equal(new URL(redirect.headers.get("location"), origin).pathname, path);
  }
}
sitemap.window.close();
for (const [path, { languages, links }] of documents) {
  for (const href of Object.values(languages)) {
    const target = new URL(href);
    assert.equal(target.origin, site, path);
    assert.deepEqual(documents.get(target.pathname)?.languages, languages, `${path}: missing return link from ${href}`);
  }
  for (const link of links) {
    if (link.origin !== site || !(link.pathname === "/" || link.pathname.endsWith(".html"))) continue;
    const target = documents.get(link.pathname);
    assert.ok(target, `${path}: missing sitemap page ${link.pathname}`);
    if (link.hash) assert.ok(target.anchors.has(decodeURIComponent(link.hash.slice(1))), `${path}: broken link ${link.href}`);
  }
}
for (const locale of ["ko", "en"]) {
  for (const slug of ["team-builder", "damage-calculator"]) {
    const url = `/${locale}/${slug}.html`;
    assert.ok(documents.has(url), `${url}: missing tool page`);
    assert.ok(documents.get(`/help/${locale}.html`)?.links.some(link => link.pathname === url), `${url}: not linked from guide`);
  }
}
for (const path of [
  "/__missing__", "/help/__missing__.html", "/assets/__missing__.js",
  "/help/kabamanda-team.txt", "/help/kabamanda-five-team.txt",
  "/help/analysis-examples/ko-team-low.json", "/help/analysis-examples/en-team-input.png",
]) {
  const body = await (await get(path, 404)).text();
  assert.match(body, /Page not found/);
  assert.doesNotMatch(body, /id="root"/);
}
const api = await get("/api/__missing__", 404);
assert.match(api.headers.get("content-type"), /application\/json/);
assert.ok((await (await get("/robots.txt")).text()).includes(`Sitemap: ${site}/sitemap.xml`));
await get("/ads.txt");
for (const format of ["singles", "doubles"]) {
  await get(`/help/${format}-team.txt`);
  await get(`/help/${format}-five-team.txt`);
}
for (const locale of ["ko", "en"]) {
  const retired = [
    [`kabamanda-${locale}`, `singles-${locale}`],
    [`api-key-${locale}`, locale],
  ];
  for (const [legacy, current] of retired) {
    for (const suffix of ["", "/", ".html"]) {
      const response = await get(`/help/${legacy}${suffix}`, 301);
      assert.equal(new URL(response.headers.get("location"), origin).pathname, `/help/${current}.html`);
    }
  }
}
if (checkCanonicalHosts) {
  // These redirects are zone settings, not Worker asset-routing rules.
  for (const host of ["http://pokepilot.app", "http://www.pokepilot.app", "https://www.pokepilot.app"]) {
    for (const path of ["/?source=seo-check", "/help/ko.html?source=seo-check&lang=ko"]) {
      let current = new URL(path, host);
      const expected = new URL(path, origin).href;
      for (let hop = 0; current.href !== expected; hop++) {
        assert.ok(hop < 3, `${host}${path}: redirect loop or excessive hops`);
        const response = await fetch(current, {
          redirect: "manual", signal: AbortSignal.timeout(15000),
        });
        checks++;
        assert.ok([301, 308].includes(response.status), `${current.href}: expected permanent HTTPS/canonical redirect, got ${response.status}`);
        assert.ok(response.headers.get("location"), `${current.href}: missing Location`);
        const next = new URL(response.headers.get("location"), current);
        assert.equal(next.protocol, "https:", `${current.href}: redirect must use HTTPS`);
        assert.ok(["pokepilot.app", "www.pokepilot.app"].includes(next.hostname), "Unexpected redirect host");
        assert.equal(next.pathname, current.pathname, "Redirect changed the path");
        assert.equal(next.search, current.search, "Redirect changed the query string");
        current = next;
      }
      await get(expected);
    }
  }
}
console.log(`Public routing and SEO checks passed (${documents.size} pages, ${checks} HTTP responses): ${origin}`);
