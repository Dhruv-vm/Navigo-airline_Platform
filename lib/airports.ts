export const airports = [
  { code: "DEL", city: "Delhi", name: "Indira Gandhi Intl" },
  { code: "BLR", city: "Bengaluru", name: "Kempegowda Intl" },
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj Intl" },
  { code: "MAA", city: "Chennai", name: "Chennai Intl" },
  { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi Intl" },
  { code: "CCU", city: "Kolkata", name: "Netaji Subhas Chandra Bose Intl" },
  { code: "DXB", city: "Dubai", name: "Dubai Intl" },
  { code: "SIN", city: "Singapore", name: "Changi" },
  { code: "SFO", city: "San Francisco", name: "San Francisco Intl" },
]
export const cityName = (code: string) => airports.find((a) => a.code === code)?.city ?? code
