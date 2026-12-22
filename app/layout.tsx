import type { Metadata, Viewport } from "next"
import "./globals.css"
import NaviBotWrapper from "@/components/NaviBotWrapper"
import { THEME_SCRIPT } from "@/lib/theme-script"
import { SITE_URL } from "@/lib/site"

export const viewport: Viewport = {
  themeColor: "#f2f6fb",
  width: "device-width",
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Navigo: flights, seats and face check-in",
    template: "%s | Navigo",
  },
  description:
    "Compare all-in fares, choose your exact seat and board with your face. Navigo is your travel partner from search to gate.",
  keywords: [
    "Navigo",
    "flights",
    "flight booking",
    "DigiYatra",
    "smart airport",
    "biometric check-in",
    "boarding pass",
    "airline tickets",
  ],
  authors: [{ name: "Navigo Aviation Systems" }],
  openGraph: {
    title: "Navigo: flights, seats and face check-in",
    description:
      "Compare all-in fares, choose your exact seat and board with your face.",
    type: "website",
    locale: "en_IN",
    siteName: "Navigo",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" data-theme="light" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        {children}
        <NaviBotWrapper />
      </body>
    </html>
  )
}