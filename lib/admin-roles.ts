// Roles and permissions. Safe to import in the browser: contains no credentials.
export type AdminRole = "SUPER_ADMIN" | "FLIGHT_OPERATIONS" | "BOOKING_AGENT" | "FINANCE" | "GATE_STAFF"

export const ADMIN_ROLES_META: Record<AdminRole, { label: string; description: string }> = {
  SUPER_ADMIN: { label: "Super Admin", description: "Full access to every module" },
  FLIGHT_OPERATIONS: { label: "Flight Operations", description: "Flights, schedule, seats and gates" },
  BOOKING_AGENT: { label: "Booking Agent", description: "Bookings, passengers and check-in" },
  FINANCE: { label: "Finance", description: "Revenue, refunds and add-ons" },
  GATE_STAFF: { label: "Gate Staff", description: "Check-in desk and boarding gates" },
}

export type AdminModule =
  | "overview" | "flights" | "instances" | "seats" | "bookings" | "passengers" | "checkin" | "gates"
  | "revenue" | "addons" | "pricing" | "alerts" | "settings" | "audit-logs"

const PERMISSIONS: Record<Exclude<AdminRole, "SUPER_ADMIN">, AdminModule[]> = {
  FLIGHT_OPERATIONS: ["overview", "flights", "instances", "seats", "gates", "alerts"],
  BOOKING_AGENT: ["overview", "bookings", "passengers", "checkin", "gates", "alerts"],
  FINANCE: ["overview", "revenue", "addons", "bookings", "pricing"],
  GATE_STAFF: ["overview", "gates", "checkin", "alerts"],
}

export const hasAdminPermission = (role: AdminRole, module: AdminModule) =>
  role === "SUPER_ADMIN" || (PERMISSIONS[role]?.includes(module) ?? false)
