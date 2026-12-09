import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { publishedPosts } from "@/data/blog";
import { certificationPrograms, coursePrograms } from "@/data/exclusive-course-catalog";

const base = siteConfig.url;

const serviceSlugs = [
  "api-security-testing",
  "penetration-testing",
  "backend-engineering",
  "blockchain-security",
  "automation-ai",
] as const;

const corePages = ["about", "company-overview", "contact", "download"] as const;
const legalPages = ["privacy-policy", "terms", "responsible-disclosure"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  // Editorial display dates and build timestamps do not establish content freshness.
  return [
    {
      url: new URL("/", base).href,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${base}/services`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/blog`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...publishedPosts.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
    ...serviceSlugs.map((slug) => ({
      url: `${base}/services/${slug}`,
      changeFrequency: "monthly" as const,
      priority: slug === "api-security-testing" || slug === "penetration-testing" ? 0.9 : 0.8,
    })),
    {
      url: `${base}/courses`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/offensive-ai`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/certifications`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...certificationPrograms.map((program) => ({
      url: `${base}${program.href}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...coursePrograms.map((program) => ({
      url: `${base}${program.href}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    {
      url: `${base}/products`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/products/uzyntra-api-firewall`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...corePages.map((slug) => ({
      url: `${base}/${slug}`,
      changeFrequency: slug === "download" ? "weekly" as const : "monthly" as const,
      priority: slug === "download" ? 0.8 : 0.7,
    })),
    ...legalPages.map((slug) => ({
      url: `${base}/${slug}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
