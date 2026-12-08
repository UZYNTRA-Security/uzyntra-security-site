import type { Metadata } from "next";

import { siteConfig } from "@/config/site";

export function websiteMetadata(path: string): Pick<Metadata, "alternates" | "openGraph"> {
  const url = new URL(path, siteConfig.url).href;

  return {
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: siteConfig.locale,
      siteName: siteConfig.name,
      url,
      images: [
        {
          url: siteConfig.ogImage,
          secureUrl: siteConfig.ogImage,
          width: 1200,
          height: 630,
          type: "image/webp",
          alt: `${siteConfig.name} — ${siteConfig.tagline}`,
        },
      ],
    },
  };
}
