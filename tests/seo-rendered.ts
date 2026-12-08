import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import next from "next";

import nextConfig from "../next.config";
import sitemap from "../src/app/sitemap";
import { siteConfig } from "../src/config/site";
import { blogPosts } from "../src/data/blog";

const hostname = "127.0.0.1";
const app = next({ dev: false, hostname });
const handle = app.getRequestHandler();
const server = createServer((request, response) => {
  void handle(request, response);
});
let origin: string;

before(async () => {
  await app.prepare();
  server.listen(0, hostname);
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  origin = "http://" + hostname + ":" + address.port;
});

after(async () => {
  if (server.listening) {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  await app.close();
});

function request(path: string) {
  return fetch(origin + path, {
    redirect: "manual",
    headers: { "user-agent": "facebookexternalhit/1.1" },
    signal: AbortSignal.timeout(15_000),
  });
}

function tagContents(html: string, attribute: string, key: string, output: string) {
  return [...html.matchAll(/<(?:meta|link)\s+[^>]*>/g)]
    .filter(([tag]) => tag.includes(" " + attribute + '="' + key + '"'))
    .map(([tag]) => tag.match(new RegExp(" " + output + '="([^"]*)"'))?.[1] ?? "");
}

type JsonLd = {
  "@type": string;
  "@context": string;
  name?: string;
  url?: string;
  mainEntityOfPage?: { "@id": string };
  itemListElement?: { item: string; position: number }[];
};

function assertSchema(html: string, path: string, canonical: string) {
  const nodes: JsonLd[] = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(([, value]) => JSON.parse(value));
  assert.ok(nodes.every((node) => node["@context"] === "https://schema.org" && node["@type"]));
  assert.ok(nodes.some((node) => node["@type"] === "Organization" &&
    node.name === siteConfig.name && node.url === siteConfig.url));

  if (path.startsWith("/blog/")) {
    const article = nodes.find((node) => node["@type"] === "Article");
    const crumbs = nodes.find((node) => node["@type"] === "BreadcrumbList")?.itemListElement;
    assert.equal(article?.mainEntityOfPage?.["@id"], canonical);
    assert.deepEqual(crumbs?.map(({ item, position }) => [item.replace(/\/$/, ""), position]), [
      [siteConfig.url, 1], [siteConfig.url + "/blog", 2], [canonical, 3],
    ]);
    if (path !== "/blog/top-api-security-vulnerabilities-2026") {
      assert.ok(nodes.some((node) => node["@type"] === "FAQPage"));
    }
  }

  const entity = path === "/services/api-security-testing" ? "Service"
    : path === "/products/uzyntra-api-firewall" ? "SoftwareApplication" : undefined;
  if (entity) assert.equal(nodes.find((node) => node["@type"] === entity)?.url, canonical);
}

test("rendered sitemap XML matches the public sitemap and stays stable", async () => {
  const response = await request("/sitemap.xml");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /xml/i);
  const xml = await response.text();
  const document = xml.match(/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">([\s\S]*)<\/urlset>\s*$/);
  assert.ok(document, "expected sitemap XML envelope");
  const entries = [...document[1].matchAll(/<url>\s*<loc>(https:\/\/[^<&"\s]+)<\/loc>\s*<changefreq>[a-z]+<\/changefreq>\s*<priority>[\d.]+<\/priority>\s*<\/url>/g)];
  assert.doesNotMatch(xml, /<lastmod>/);
  let remaining = document[1];
  for (const [entry] of entries) remaining = remaining.replace(entry, "");
  assert.equal(remaining.trim(), "", "unexpected XML sitemap content");
  assert.deepEqual(entries.map(([, url]) => url), sitemap().map(({ url }) => url));
  assert.equal(await (await request("/sitemap.xml")).text(), xml);
});

test("every sitemap page renders canonical metadata and valid, route-specific social tags", async () => {
  const titles = new Set<string>();
  const images = new Set<string>();
  for (const { url } of sitemap()) {
    const path = new URL(url).pathname;
    const response = await request(path === "/about" ? path + "?utm_source=seo-regression" : path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
    assert.ok(head, path);
    assert.deepEqual(tagContents(head, "rel", "canonical", "href"), [url], path);
    const socialUrls = tagContents(head, "property", "og:url", "content");
    assert.deepEqual(path === "/" ? socialUrls.map((value) => new URL(value).href) : socialUrls, [url], path);
    for (const name of ["robots", "googlebot"]) {
      assert.ok(tagContents(head, "name", name, "content").every((value) => !/\bnoindex\b/i.test(value)), path);
    }
    assert.doesNotMatch(response.headers.get("x-robots-tag") ?? "", /\bnoindex\b/i, path);
    const title = head.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.ok(title && title.trim(), path);
    assert.equal(title.split(siteConfig.name).length, 2, path);
    assert.ok(!titles.has(title), title);
    titles.add(title);
    assert.ok(tagContents(head, "name", "description", "content").some(Boolean), path);
    assert.ok(tagContents(head, "property", "og:title", "content").some(Boolean), path);
    assert.ok(tagContents(head, "name", "twitter:title", "content").some(Boolean), path);
    assert.deepEqual(tagContents(head, "name", "twitter:card", "content"), ["summary_large_image"], path);
    if (path === "/about") {
      assert.equal(title, "About | " + siteConfig.name);
      assert.ok(tagContents(head, "property", "og:title", "content")[0]?.includes("About"));
      assert.ok(tagContents(head, "name", "twitter:title", "content")[0]?.includes("About"));
    }

    for (const [attribute, key] of [["property", "og:image"], ["name", "twitter:image"]]) {
      const values = tagContents(head, attribute, key, "content");
      assert.ok(values.length, path + " " + key);
      for (const value of values) images.add(value);
    }
    assertSchema(html, path, url);
  }
  for (const value of images) {
    const url = new URL(value);
    assert.equal(url.origin, siteConfig.url);
    const response = await request(url.pathname);
    assert.equal(response.status, 200, value);
    assert.match(response.headers.get("content-type") ?? "", /^image\//);
    await response.body?.cancel();
  }
});

test("private routes, legacy redirects and missing documents stay out of the indexable set", async () => {
  for (const path of ["/auth", "/cart", "/account", "/admin", "/account/orders/missing",
    "/account/orders/missing/invoice"]) {
    const response = await request(path);
    const html = await response.text();
    if (response.status === 307 || response.status === 308) {
      const destination = new URL(response.headers.get("location") ?? "", origin);
      assert.equal(destination.origin, origin, path);
      assert.equal(destination.pathname, "/auth", path);
    } else {
      assert.ok(response.status === 200 || response.status === 404, path);
      assert.match(tagContents(html, "name", "robots", "content").join(", "), /\bnoindex\b/i, path);
    }
    assert.deepEqual(tagContents(html, "rel", "canonical", "href"), [], path);
  }

  const aliases = [
    ...(await nextConfig.redirects?.() ?? []),
    { source: "/courses/offensive-ai-certified-web-pentester", destination: "/offensive-ai" },
  ];
  for (const { source, destination } of aliases) {
    const response = await request(source);
    assert.equal(response.status, 308, source);
    assert.equal(new URL(response.headers.get("location") ?? "", origin).pathname, destination, source);
    await response.body?.cancel();
  }

  const draft = blogPosts.find(({ published }) => !published);
  assert.ok(draft);
  for (const path of ["/seo-regression-missing", "/certifications/seo-regression-missing", "/blog/" + draft.slug]) {
    const response = await request(path);
    assert.equal(response.status, 404, path);
    const html = await response.text();
    assert.match(tagContents(html, "name", "robots", "content").join(", "), /\bnoindex\b/i);
    assert.deepEqual(tagContents(html, "rel", "canonical", "href"), [], path);
  }
});

test("rendered robots references the sitemap and leaves public crawling open", async () => {
  const response = await request("/robots.txt");
  assert.equal(response.status, 200);
  const robots = (await response.text()).replaceAll("\r\n", "\n");
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.ok(robots.split("\n").includes("Sitemap: " + siteConfig.url + "/sitemap.xml"));
});
