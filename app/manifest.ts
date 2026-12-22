import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Navigo",
    short_name: "Navigo",
    description: "Flights, seats and face check-in",
    start_url: "/",
    display: "standalone",
    background_color: "#edf5fd",
    theme_color: "#070b25",
    icons: [
      { src: "/icon.png", sizes: "any", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  }
}
