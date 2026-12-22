import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/checkout", "/dashboard", "/my-trips", "/trips", "/gate", "/gate-scanner", "/reset-password", "/account"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
