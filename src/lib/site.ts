/**
 * Public URL. Production sets NEXT_PUBLIC_SITE_URL; Vercel preview deployments fall back to
 * their own branch URL so canonical links and the sitemap never point previews at production.
 */
function siteUrl() {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const previewHost = process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL || process.env.NEXT_PUBLIC_VERCEL_URL;
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" && previewHost) return `https://${previewHost}`;
  return "https://rockclimberstribe.com";
}

export const site = {
  name: "Rock Climbers Tribe",
  tagline: "Unbiased reviews for top climbing products",
  description:
    "Honest climbing gear reviews and beginner guides: shoes, harnesses, ropes, helmets, carabiners and more, tested and compared for rock climbers.",
  url: siteUrl(),
  adsenseClient: process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "",
  gaId: process.env.NEXT_PUBLIC_GA_ID ?? "",
  metaPixelId: process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "",
  googleVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? "",
};

/** Built-in brand assets, rendered by scripts/brand-assets.mjs */
export const brand = {
  themeColor: "#1c1b19",
  logo: "/brand/logo-512.png",
  shareImage: { url: "/brand/og-default.png", width: 1200, height: 630, alt: "Rock Climbers Tribe: Climb smarter. Buy once." },
};

/** The WordPress import pointed the Organization logo at an article banner; treat it as unset */
const LEGACY_ORG_LOGO = "/wp-content/uploads/2023/02/Rock-CLimbers-01.png";

/** Organization schema logo: the admin setting, or the square brand logo */
export function orgLogo(setting: string | undefined) {
  const v = setting?.trim();
  return v && v !== LEGACY_ORG_LOGO ? v : brand.logo;
}

/** Share image used when a page has no image of its own: the admin setting, or the built-in card */
export function defaultShareImage(setting: string | undefined) {
  const v = setting?.trim();
  return v ? { url: v, width: undefined, height: undefined, alt: undefined } : brand.shareImage;
}

export function formatDate(d: Date | string | null | undefined, lang = "en") {
  if (!d) return "";
  return new Date(d).toLocaleDateString(lang === "es" ? "es-ES" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
