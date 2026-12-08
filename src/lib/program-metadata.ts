import type { Metadata } from "next";

import { siteConfig } from "@/config/site";
import type { ExclusiveProgram } from "@/data/exclusive-course-catalog";

export function createProgramMetadata(program: ExclusiveProgram): Metadata {
  const title =
    program.kind === "course"
      ? `${program.title} Course | ${program.code}`
      : `${program.title} | ${program.code} Certification`;

  const socialTitle = siteConfig.seo.titleTemplate.replace("%s", () => title);
  const description = `${program.summary} ${program.duration}. ${program.code}.`;
  const url = `${siteConfig.url}${program.href}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: socialTitle,
      description,
      url,
      images: [
        {
          url: program.image,
          width: 1200,
          height: 630,
          alt: `${program.title} ${program.code}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [{ url: program.image, alt: `${program.title} ${program.code}` }],
    },
  };
}
