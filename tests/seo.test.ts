import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import nextConfig from "../next.config";
import sitemap from "../src/app/sitemap";
import { siteConfig } from "../src/config/site";
import { blogPosts } from "../src/data/blog";
import { certificationPrograms } from "../src/data/exclusive-course-catalog";

const privatePaths = new Set(["/account", "/account/orders/[id]", "/account/orders/[id]/invoice",
  "/admin", "/auth", "/cart"]);
const certificationTemplate = "/certifications/[slug]";
const legacyCourse = "/courses/offensive-ai-certified-web-pentester";

test("sitemap covers canonical public pages only, including certification instances", async () => {
  const redirects = new Set((await nextConfig.redirects?.() ?? []).map(({ source }) => source));
  const staticPages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => path === "page.tsx" || path.endsWith("/page.tsx"))
    .map((path) => "/" + path.slice(0, -"page.tsx".length).replace(/\/$/, ""))
    .filter((path) =>
      !privatePaths.has(path) && !redirects.has(path) && path !== legacyCourse &&
      path !== certificationTemplate && !path.startsWith("/blog/"));

  const expected = [
    ...staticPages,
    ...certificationPrograms.map(({ href }) => href),
    ...blogPosts.filter(({ published }) => published).map(({ slug }) => "/blog/" + slug),
  ].map((path) => new URL(path, siteConfig.url).href).sort();

  const urls = sitemap().map(({ url }) => url);
  assert.equal(new Set(urls).size, urls.length, "duplicate sitemap URLs");
  assert.deepEqual(urls.sort(), expected);
  assert.ok(urls.includes(siteConfig.url + "/company-overview"));
});

test("sitemap is deterministic and omits dates without a verified modification source", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-08T00:00:00Z") });
  const first = sitemap();
  t.mock.timers.setTime(Date.parse("2027-01-01T12:00:00Z"));
  assert.deepEqual(sitemap(), first);
  assert.ok(first.every(({ lastModified }) => lastModified === undefined));
});

test("origin robots permits crawling and advertises the canonical sitemap", () => {
  const robots = readFileSync("public/robots.txt", "utf8").replaceAll("\r\n", "\n");
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.ok(robots.split("\n").includes("Sitemap: " + siteConfig.url + "/sitemap.xml"));
  assert.doesNotMatch(robots, /^Disallow:\s*\/$/mi);
});
