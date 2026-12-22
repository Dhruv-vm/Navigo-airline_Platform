<div align="center">

<img src="docs/branding/navigo-readme-banner.png" alt="Navigo — Your Journey. Intelligently Connected." width="100%" />

<br />
<br />

**Search a flight. Hold a seat. Board with a signed pass.**

Navigo is a full-stack flight booking and smart-airport platform. Passengers search with dynamic fares, choose seats on a real cabin map, pay through a sandbox checkout and receive a QR boarding pass, while airline staff run bookings, passengers, seats and gates from one console.

<br />

<img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.2-020617?style=flat-square&logo=nextdotjs&logoColor=white" />
<img alt="React" src="https://img.shields.io/badge/React-19.2-020617?style=flat-square&logo=react&logoColor=61DAFB" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-020617?style=flat-square&logo=typescript&logoColor=3178C6" />
<img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4.3-020617?style=flat-square&logo=tailwindcss&logoColor=38BDF8" />
<img alt="Neon" src="https://img.shields.io/badge/Neon-Postgres-020617?style=flat-square&logo=postgresql&logoColor=38BDF8" />
<img alt="Payments" src="https://img.shields.io/badge/Payments-sandbox-FBBF24?style=flat-square&logoColor=020617" />

<br />

[**Repository**](https://github.com/Dhruv-vm/Navigo-airline_Platform) &nbsp;·&nbsp;
[Three experiences](#explore-navigo--three-experiences) &nbsp;·&nbsp;
[Getting started](#getting-started) &nbsp;·&nbsp;
[Status](#current-status-and-roadmap) &nbsp;·&nbsp;
[Team](#the-people-behind-navigo)

</div>

<br />

> [!NOTE]
> Navigo runs locally as a **demonstration**. There is no public deployment yet. Payments use a **sandbox gateway**, so no real money moves, and face check-in is **not connected** to the official DigiYatra service. The screenshots below were taken before the December 2026 redesign and still need to be retaken.

<br />

<table>
<tr>
<td valign="top" width="33%">

**Product**<br />
[What is Navigo?](#what-is-navigo)<br />
[The identity behind Navigo](#the-identity-behind-navigo)<br />
[Three experiences](#explore-navigo--three-experiences)<br />
[How Navigo works](#how-navigo-works)

</td>
<td valign="top" width="33%">

**Experiences**<br />
[Passenger experience](#passenger-experience)<br />
[The booking journey](#the-booking-journey-step-by-step)<br />
[Smart check-in](#smart-check-in)<br />
[Admin experience](#admin-experience) · [NaviBot](#navibot-assistant)

</td>
<td valign="top" width="33%">

**Engineering**<br />
[Capabilities](#platform-capabilities) · [Technology](#technology-stack)<br />
[Architecture](#architecture) · [Database](#database-structure)<br />
[Getting started](#getting-started) · [Configuration](#environment-configuration)<br />
[Testing](#testing-and-quality) · [Security](#security-considerations) · [License](#license)

</td>
</tr>
</table>

<br />

<a name="what-is-navigo"></a>
<img src="docs/branding/bands/band-overview.png" alt="01 · What is Navigo — From search to the boarding gate." width="100%" />

## What is Navigo?

**What it is.** A single Next.js application that follows an airline passenger from the first search to the boarding gate, plus the console airline staff use behind the scenes. Passengers search routes, compare dynamically priced flights, pick a seat on a cabin map, add extras, pay and receive a boarding pass. Staff monitor bookings, passengers, seat inventory, gates and an audit trail.

**The problem it explores.** Booking a flight touches several things that are easy to get wrong: two people grabbing the same seat, a booking confirmed twice, fares that ignore demand, and boarding passes that can be copied. Navigo handles each one in code. Seats are rows with a unique constraint and a 15-minute hold, confirmation only succeeds while the booking is still a draft, fares respond to demand and timing, and every boarding pass carries an HMAC-signed token that the gate verifies.

**What is real and what is simulated.** Search, seat holds, booking, PNR generation, boarding passes and gate verification are implemented end to end. Face check-in compares real face descriptors, worked out in the browser. Payments go through a sandbox gateway. The [status table](#current-status-and-roadmap) lists every case.

<br />

<a name="the-identity-behind-navigo"></a>
<img src="docs/branding/bands/band-identity.png" alt="02 · Brand identity — One mark. One night sky. One gold route." width="100%" />

## The Identity Behind Navigo

Navigo's identity comes straight from the product: a **map-pin symbol** with an aircraft crossing a sunrise, a **night-sky palette** of deep navy surfaces, and a **sky-to-gold gradient** that marks every primary action, from *Search Flights* to *Pay*. The same elements run through the passenger app, the dashboard cockpit and the admin console.

<img src="docs/branding/identity/logo-and-symbol.png" alt="The Navigo logo on deep space and on light surfaces, the pin symbol, and the flight-route pattern" width="100%" />

<p><sub>The official pin symbol (<code>public/logo.png</code>) with the NAVIGO wordmark as it appears in the app's navigation bar, on dark and light surfaces. The flight-route pattern was drawn for this README from the dashed routes on the admin radar and in the booking flow.</sub></p>

<br />

<img src="docs/branding/identity/colors.png" alt="Navigo colour palette: Deep Space, Cockpit Surface, Sky Signal, Runway Blue, Gold Leaf, Amber Glow, Clearance Green and Instrument Grey" width="100%" />

<p><sub>Values come from <code>app/globals.css</code> and the dashboard. The primary button gradient (<code>.pill-cta</code>) runs Sky Signal → Runway Blue → Gold Leaf → Amber Glow over a Deep Space page, with Cockpit Surface panels.</sub></p>

<br />

<img src="docs/branding/identity/typography.png" alt="Navigo typography: Unbounded for display, Manrope for headlines and interface, JetBrains Mono for flight data" width="100%" />

<p><sub>Three typefaces, all loaded in <code>app/globals.css</code>: <b>Unbounded</b> for display headlines such as the dashboard's "Ready for takeoff", <b>Manrope</b> for headlines and interface text, and <b>JetBrains Mono</b> for departure boards, PNRs and seat numbers.</sub></p>

<br />

## Explore Navigo — Three Experiences

Navigo serves three people: the **passenger** who books and flies, the **traveller at the airport** checking in and boarding, and the **airline administrator** running the operation. Each experience below has a showcase, a journey map, numbered steps with genuine screenshots and a feature summary.

<br />

<a name="passenger-experience"></a>
<img src="docs/branding/bands/band-passenger-experience.png" alt="03 · Passenger experience — Find a flight. Pick your seat. Board." width="100%" />

<img src="docs/branding/showcase/showcase-passenger.png" alt="Passenger dashboard, business-class seat map and booking confirmation with boarding pass" width="100%" />

<img src="docs/branding/journeys/journey-passenger.png" alt="Passenger journey: Dashboard, Search, Results, Select, Passengers, Seats, Add-ons, Payment, Confirmation, Boarding pass" width="100%" />

<table>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/trend.svg" width="36" alt="" /><br /><b>Dynamic fares</b><br />Prices respond to seat availability, days to departure and day of the week, within 0.8–2.0× of the base fare. A 7-day calendar shows the cheapest dates.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/filter.svg" width="36" alt="" /><br /><b>Results that help you choose</b><br />Filter by stops, price and airline. Best, Cheapest, Fastest and Value picks, plus a price-insight panel.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/users.svg" width="36" alt="" /><br /><b>Passenger manifest</b><br />ID-aligned traveller details with a primary contact and an optional saved-passenger address book.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/seat.svg" width="36" alt="" /><br /><b>Real seat maps</b><br />Economy, Premium Economy, Business and First on one aircraft map, per passenger and per leg, held for 15 minutes.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/luggage.svg" width="36" alt="" /><br /><b>Add-ons</b><br />Extra baggage tiers, meals, lounge access, travel protection and Wi-Fi, with a live fare summary.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/card.svg" width="36" alt="" /><br /><b>Sandbox checkout</b><br />Luhn-checked card entry with brand detection, a UPI option and NavPoints redemption at 2 points per ₹1.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/ticket.svg" width="36" alt="" /><br /><b>Booking and PNR</b><br />Each confirmed booking gets a unique 6-character PNR, and the draft can't be confirmed twice.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/qr.svg" width="36" alt="" /><br /><b>Boarding passes</b><br />Per-leg passes with barcode and QR, printable or downloadable as PDF from the dashboard and My Trips.</td>
</tr>
</table>

<br />

<a name="the-booking-journey-step-by-step"></a>
<img src="docs/branding/bands/band-booking-journey.png" alt="04 · The booking journey — Ten steps from search to boarding pass." width="100%" />

## The Booking Journey, Step by Step

Each step shows what the passenger does and what Navigo does in response. Screens are from one real booking: XYZ Demo, IndiGo DEL → BLR on 12 Dec 2026, Business Class seat 31A.

#### 01 · Open the dashboard

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/dashboard.png" alt="Passenger dashboard" /></td>
<td width="40%" valign="top"><b>You</b> sign in and land on the cockpit dashboard, which has a Book a Flight button, the next trip and quick actions.<br /><br /><b>Navigo</b> loads your bookings (<code>GET /api/bookings</code>), puts the next flight on a live departure board with a countdown, and shows trip counts and your NavPoints balance.</td>
</tr></table>

#### 02 · Search for flights

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/flight-search.png" alt="Flight search" /></td>
<td width="40%" valign="top"><b>You</b> choose one way or return, pick airports and dates, and set the number of travellers.<br /><br /><b>Navigo</b> suggests popular routes and draws a 7-day cheapest-dates chart with the same pricing engine (<code>lib/pricing.ts</code>) used for real fares.</td>
</tr></table>

#### 03 · Explore the results

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/flight-results.png" alt="Flight results" /></td>
<td width="40%" valign="top"><b>You</b> filter by stops, price and airline, and compare the Best, Cheapest, Fastest and Value picks.<br /><br /><b>Navigo</b> returns scheduled flight instances for the date with dynamic, all-inclusive fares (<code>GET /api/flights</code>), plus the NavPoints each one earns.</td>
</tr></table>

#### 04 · Check details and select a flight

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/flight-details.png" alt="Flight details and fare breakdown" /></td>
<td width="40%" valign="top"><b>You</b> open Flight Details, review the schedule and fare breakdown, then select the flight.<br /><br /><b>Navigo</b> adds estimated taxes and fees to the base fare and keeps your selection in <code>sessionStorage</code> as you move through checkout.</td>
</tr></table>

#### 05 · Enter passenger details

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/passenger-details.png" alt="Passenger details" /></td>
<td width="40%" valign="top"><b>You</b> fill in title, names, date of birth, gender, nationality and contact details, and can save the traveller for next time.<br /><br /><b>Navigo</b> validates the manifest, then creates a <b>draft</b> booking with its passengers (<code>POST /api/bookings</code>).</td>
</tr></table>

#### 06 · Choose seats

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/seat-selection.png" alt="Business class seat selection" /></td>
<td width="40%" valign="top"><b>You</b> pick a cabin tier and a seat for each passenger on each leg, here Business Class lie-flat seat 31A.<br /><br /><b>Navigo</b> shows live availability (<code>GET /api/flights/[instanceId]/seats</code>). On continue it stores the seats in <code>booking_seats</code>, which allows one booking per physical seat, and sets a <b>15-minute hold</b>.</td>
</tr></table>

#### 07 · Add extras

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/add-ons.png" alt="Add-ons" /></td>
<td width="40%" valign="top"><b>You</b> add a baggage tier, a meal, lounge access or other extras.<br /><br /><b>Navigo</b> loads the catalogue (<code>GET /api/addons</code>), recalculates the total live and shows the seat-hold countdown. If the hold lapses, you're sent back to seat selection.</td>
</tr></table>

#### 08 · Review and pay

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/checkout.png" alt="Checkout and payment" /></td>
<td width="40%" valign="top"><b>You</b> review the fare and pay by card or UPI, optionally redeeming NavPoints.<br /><br /><b>Navigo</b> validates the card (Luhn check, brand detection) and runs the payment through a <b>sandbox gateway</b>, so no real money moves. Live mode exists only as a server-side Razorpay signature check (see <a href="#payments">Payments</a>).</td>
</tr></table>

#### 09 · Booking confirmed

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/booking-confirmation.png" alt="Booking confirmation" /></td>
<td width="40%" valign="top"><b>You</b> see the confirmation with your PNR and boarding pass, ready to download.<br /><br /><b>Navigo</b> calls <code>POST /api/bookings/[id]/confirm</code>. The booking moves from <code>draft</code> to <code>confirmed</code> only if it's still a draft, gets a unique 6-character PNR (here <code>T3AVMS</code>), and NavPoints are credited.</td>
</tr></table>

#### 10 · Carry your boarding pass

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/passenger/boarding-pass.png" alt="Digital boarding pass" /></td>
<td width="40%" valign="top"><b>You</b> open Digital Pass from the dashboard or My Trips, then print it or download it as a PDF.<br /><br /><b>Navigo</b> shows passenger, PNR, flight, gate, seat, barcode and QR, and builds the PDF in the browser with jsPDF and html2canvas-pro.</td>
</tr></table>

<details>
<summary><b>More passenger screens</b></summary>
<br />
<table>
<tr>
<td width="100%"><img src="docs/branding/screenshots/passenger/my-trips.png" alt="My Trips" /><br /><sub><b>My Trips</b> — booking history with search, filters, web check-in and boarding-pass shortcuts.</sub></td>
</tr>
</table>
</details>

<br />

<a name="smart-check-in"></a>
<img src="docs/branding/bands/band-smart-checkin.png" alt="05 · Smart check-in — Check in with a PNR. Board with a signed pass." width="100%" />

## Smart Check-In

Check-in works without signing in, using a PNR and the passenger's last name. Smart boarding then adds consented face enrolment, an HMAC-signed QR pass and a gate scan that marks the passenger as boarded.

> [!IMPORTANT]
> This flow works the way DigiYatra does, but it is **not connected** to the official DigiYatra platform and doesn't check Aadhaar. Face recognition runs **on the traveller's device** with [face-api](https://github.com/vladmandic/face-api). Photos and video never leave the browser. The server gets a 128-number descriptor, encrypts it with AES-256-GCM, and erases it 12 hours after the flight leaves. One face can be checked in for only one traveller: a face that matches another traveller on the same flight or booking is refused at check-in and again at the gate.

<img src="docs/branding/showcase/showcase-checkin.png" alt="Check-in booking lookup, passenger verification and smart boarding consent" width="100%" />

<img src="docs/branding/journeys/journey-smart-checkin.png" alt="Smart check-in journey: Find booking, Verify passenger, Give consent, Face capture, Signed QR pass, Gate scan" width="100%" />

#### 01 · Find the booking

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/checkin/booking-lookup.png" alt="Check-in booking lookup" /></td>
<td width="40%" valign="top"><b>You</b> enter the PNR and the passenger's last name.<br /><br /><b>Navigo</b> calls <code>POST /api/checkin/verify-pnr</code>. Anyone other than the signed-in booking owner must match a passenger's last name, which stops PNR guessing.</td>
</tr></table>

#### 02 · Verify the passenger

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/checkin/passenger-verification.png" alt="Passenger verification" /></td>
<td width="40%" valign="top"><b>You</b> confirm the flight, primary traveller and seat, then choose who is checking in.<br /><br /><b>Navigo</b> shows only the booking's own details: airline, flight, date, traveller and seat.</td>
</tr></table>

#### 03 · Give consent

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/checkin/smart-boarding-consent.png" alt="Smart boarding consent" /></td>
<td width="40%" valign="top"><b>You</b> read what smart boarding does and tick the consent box.<br /><br /><b>Navigo</b> records consent and its time with the check-in. Saving a face for future flights is a separate choice and can be undone at any time.</td>
</tr></table>

#### 04 · Face capture

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/checkin/face-capture.png" alt="Face capture step" /></td>
<td width="40%" valign="top"><b>You</b> centre your face in the frame.<br /><br /><b>Navigo</b> finds the face, asks for a head turn in a random direction so a printed photo can't pass, then averages four frames into one descriptor. If the face changes part-way, the scan starts again.</td>
</tr></table>

#### 05 · Signed QR pass

<table><tr>
<td width="60%" align="center" valign="middle"><sub><i>Not captured: this step needs a real face on camera.</i></sub></td>
<td width="40%" valign="top"><b>Navigo</b> calls <code>POST /api/checkin/smart</code>. It issues a boarding token signed with HMAC-SHA256 (keyed by <code>JWT_SECRET</code>), and records the check-in in <code>smart_checkins</code> with status <code>registered</code>.</td>
</tr></table>

#### 06 · Gate scan

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/checkin/gate-scanner.png" alt="Gate scanner" /></td>
<td width="40%" valign="top"><b>Gate staff</b> scan or paste the token at <code>/gate-scanner</code> or in the admin gate console.<br /><br /><b>Navigo</b> calls <code>POST /api/gate/verify</code>, which checks the signature, expiry and booking status, asks for a live face scan on face passes, and compares it with the encrypted descriptor. A match marks the passenger <code>boarded</code>. Repeat scans, replaced passes and other faces are refused and logged. Shown idle, because a real scan changes the booking.</td>
</tr></table>

<table>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/search.svg" width="36" alt="" /><br /><b>PNR lookup</b><br />Booking retrieval with a last-name check for non-owners.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/face.svg" width="36" alt="" /><br /><b>Camera step</b><br />On-device recognition with explicit consent and a head-turn check.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/shield.svg" width="36" alt="" /><br /><b>QR validation</b><br />HMAC-signed tokens with expiry, booking checks and a repeat-scan guard.</td>
</tr>
</table>

<br />

<a name="admin-experience"></a>
<img src="docs/branding/bands/band-admin-experience.png" alt="06 · Admin experience — Run the airport from one command center." width="100%" />

## Admin Experience

The console at `/admin` gives airline staff one place to watch bookings, passengers, cabin inventory, gates and revenue. It has its own sign-in and accepts only admin tokens that carry a role.

<img src="docs/branding/showcase/showcase-admin.png" alt="Admin Command Center, bookings desk and gate operations console" width="100%" />

<img src="docs/branding/journeys/journey-admin.png" alt="Admin journey: Sign in, Overview, Bookings, Passengers, Seats and gates, Analytics" width="100%" />

#### 01 · Sign in

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/login.png" alt="Admin sign-in" /></td>
<td width="40%" valign="top"><b>Staff</b> sign in with an email and password, or use a one-click demo role: Super Admin, Flight Operations, Booking Agent, Finance or Gate Staff.<br /><br /><b>Navigo</b> sets an httpOnly session cookie holding an admin JWT that carries the role. Demo roles appear in development only, unless <code>ALLOW_DEMO_ADMIN=true</code>. Staff passwords come from <code>ADMIN_PASSWORD</code>.</td>
</tr></table>

#### 02 · Command Center overview

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/dashboard.png" alt="Admin Command Center" /></td>
<td width="40%" valign="top"><b>Staff</b> see bookings, revenue, travellers, face check-ins, the next departures and the latest bookings.<br /><br /><b>Navigo</b> counts every figure from the database (<code>GET /api/admin/stats</code>).</td>
</tr></table>

#### 03 · Manage bookings

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/bookings.png" alt="Admin bookings" /></td>
<td width="40%" valign="top"><b>Staff</b> search by PNR, name, email or flight, filter by status and open a booking's details.<br /><br /><b>Navigo</b> lists reservations with route, travel date, seat and cabin, amount and payment method, and status (<code>GET /api/admin/bookings</code>). Filtered here to the demo booking.</td>
</tr></table>

#### 04 · Passengers

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/passengers.png" alt="Admin passengers" /></td>
<td width="40%" valign="top"><b>Staff</b> look up travellers by name, PNR, email or mobile.<br /><br /><b>Navigo</b> shows each passenger's active PNR, contact details, nationality, frequent-flyer number and smart check-in enrolment (<code>GET /api/admin/passengers</code>).</td>
</tr></table>

#### 05 · Seats and gates

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/gates.png" alt="Gate operations and QR scanner" /></td>
<td width="40%" valign="top"><b>Staff</b> manage cabin inventory and seat overrides in Seats & Cabins, and verify boarding tokens in the gate console.<br /><br /><b>Navigo</b> handles seat overrides through <code>POST /api/admin/seats</code> and checks gate scans with the same verification as <code>/gate-scanner</code>. Other passengers' PNRs are blurred.</td>
</tr></table>

#### 06 · Analytics and audit

<table><tr>
<td width="60%"><img src="docs/branding/screenshots/admin/audit-logs.png" alt="Audit trail" /></td>
<td width="40%" valign="top"><b>Staff</b> review route yields and the audit trail of staff actions.<br /><br /><b>Navigo</b> records admin actions through <code>/api/admin/audit-logs</code>. The log is stored in <code>admin_audit_logs</code>.</td>
</tr></table>

<details>
<summary><b>More admin screens</b></summary>
<br />
<table>
<tr>
<td width="50%"><img src="docs/branding/screenshots/admin/seats.png" alt="Seat inventory" /><br /><sub><b>Seats & Cabins</b> — cabin layout and occupancy per scheduled flight.</sub></td>
<td width="50%"><img src="docs/branding/screenshots/admin/analytics.png" alt="Analytics" /><br /><sub><b>Analytics</b> — revenue by day, route, cabin and payment method.</sub></td>
</tr>
</table>
</details>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/dashboard.svg" width="36" alt="" /><br /><b>Operational overview</b><br />Live booking, passenger, revenue and occupancy figures.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/ticket.svg" width="36" alt="" /><br /><b>Booking management</b><br />Search, inspect, cancel and refund any reservation.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/users.svg" width="36" alt="" /><br /><b>Passenger records</b><br />Manifests, contact details and smart check-in enrolment.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/clipboard.svg" width="36" alt="" /><br /><b>Oversight</b><br />Flights and instances, seats, gates, add-ons, pricing, alerts, settings and audit logs.</td>
</tr>
</table>

<br />

<a name="navibot-assistant"></a>

### NaviBot assistant

NaviBot is the floating assistant on every page, with a full-screen view at `/navibot`. It is **rule-based**: `POST /api/navibot` matches keywords to intents rather than calling a language model. It can:

- list your bookings and check trip status;
- look up a PNR;
- search flights and routes;
- explain smart check-in;
- show fare trends;
- answer baggage and add-on questions;
- show your NavPoints;
- explain cancellations.

Its "instant booking" intent prepares a pre-filled checkout that hands off to the normal payment step.

<br />

## How Navigo works

```mermaid
flowchart TB
    subgraph A["Admin · runs the operation"]
        direction LR
        A1["Sign in with<br/>a role"] --> A2["Monitor KPIs,<br/>bookings, passengers"] --> A3["Seats, gates<br/>and audit trail"]
    end

    subgraph P["Passenger · books a flight"]
        direction LR
        P1["Search with<br/>dynamic fares"] --> P2["Draft booking<br/>+ passengers"] --> P3["Seats held<br/>15 minutes"] --> P4["Sandbox<br/>payment"] --> P5["Confirmed<br/>+ PNR"] --> P6["Boarding pass<br/>QR + PDF"]
    end

    subgraph C["Airport · checks in and boards"]
        direction LR
        C1["PNR + last name"] --> C2["Consent and<br/>face capture"] --> C3["HMAC-signed<br/>QR token"] --> C4["Gate verify →<br/>boarded"]
    end

    P -->|confirmed bookings| C
    A -->|oversees| P
    A -->|gate console| C
```

<br />

<a name="engineering"></a>
<img src="docs/branding/bands/band-engineering.png" alt="07 · Engineering — Server-held seats. Signed passes. Honest status." width="100%" />

## Platform capabilities

<table>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/timer.svg" width="36" alt="" /><br /><b>Seat holds</b><br />Seats are rows in <code>booking_seats</code>, one per physical seat, and a booking's hold expires after 15 minutes.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/check.svg" width="36" alt="" /><br /><b>Race-safe confirmation</b><br />Confirm only updates a booking still in <code>draft</code>, and retries PNR generation on a collision.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/key.svg" width="36" alt="" /><br /><b>Signed boarding passes</b><br />HMAC-SHA256 tokens with expiry, checked at the gate with a repeat-scan guard.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/trend.svg" width="36" alt="" /><br /><b>Dynamic pricing</b><br />Demand × days-to-departure × weekday × deterministic jitter, clamped to 0.8–2.0× the base fare.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/database.svg" width="36" alt="" /><br /><b>One real database</b><br />Neon Postgres with the full schema in the repository. Seats, bookings and check-ins change inside transactions.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/lock.svg" width="36" alt="" /><br /><b>Separate admin auth</b><br />Admin routes accept only admin JWTs with a valid role; client-sent role headers are ignored.</td>
</tr>
</table>

## Technology stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16.2 (App Router; pages in `app/`, route handlers in `app/api/`) |
| UI | React 19.2, TypeScript 5.9, Tailwind CSS 4.3, Framer Motion 13, Lucide icons |
| Data | Neon Postgres through `pg`, schema in `db/schema.sql` |
| Auth | Custom JWT sessions (`jsonwebtoken`) and `bcryptjs` password hashes |
| Face check-in | `@vladmandic/face-api` in the browser, `jsqr` for reading passes |
| Documents | `jspdf`, `html2canvas-pro`, `qrcode.react` |
| Tooling | ESLint 9 with `eslint-config-next` |

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>pages, face scan, QR reader"] -->|JSON + session token| N["Next.js route handlers<br/>app/api"]
    N -->|transactions| D[("Neon Postgres")]
    N -.->|live mode only| R["Razorpay signature check"]
```

- **Authentication.** `/api/auth/signup` stores a bcrypt hash. `/api/auth/login` sets an httpOnly, SameSite=Lax cookie (`navigo_session`) holding a JWT signed with `JWT_SECRET`; page scripts can't read it, and requests that change data must come from Navigo's own origin (`lib/auth-cookie.ts`). Staff get a separate `navigo_admin` cookie whose JWT carries a role (`lib/admin-auth.ts`). Scripts and kiosks may still send `Authorization: Bearer …`.
- **Prices.** Every amount is worked out on the server: fares (`lib/pricing.ts`), seat upgrades (`livePricedSeats`), extras (the `addons` table), NavPoints (`users.nav_points`) and refunds (`lib/cancel.ts`). The browser's numbers are only compared against them.
- **Data access.** `lib/db.ts` holds one connection pool (20 connections, `DB_POOL_MAX`). Seat holds, payment confirmation, cancellation, check-in and boarding run in transactions with row locks, and a transaction never waits for a second connection, so many people at once can't take the same seat, spend the same points twice, cancel twice or board on the same pass. Schema additions run once at server start (`lib/migrate.ts`, from `instrumentation.ts`), never inside a request.
- **Flights and instances.** `flights` holds the schedule; `flight_instances` are dated departures with gate, status and per-cabin availability. Dates are created the first time someone opens them, so there is nothing to top up.

<a name="payments"></a>
**Payments.** The confirm route runs in **sandbox** mode by default. With `PAYMENT_GATEWAY_MODE=live` and `RAZORPAY_KEY_SECRET` set, it requires a Razorpay payment ID, order ID and signature, and verifies the signature with HMAC-SHA256 on the server. No Razorpay checkout widget is wired into the client yet.

<img src="docs/branding/diagrams/navigo-booking-workflow.svg" alt="Booking workflow: eight steps with their API routes and status changes" width="100%" />

<details>
<summary><b>API route handlers</b></summary>

| Group | Routes |
| :--- | :--- |
| Auth | `POST /api/auth/signup` · `login` · `logout` · `forgot-password` · `reset-password` · `admin-demo`, `GET /api/auth/me` |
| Flights & pricing | `GET, POST /api/flights` (each flight carries `why`, the reasons for its fare), `GET /api/flights/[instanceId]/seats`, `GET /api/flights/gate`, `GET /api/fares`, `GET /api/fares/outlook`, `GET /api/explore` |
| Bookings | `GET, POST /api/bookings`, `GET /api/bookings/[bookingId]/passengers`, `GET, POST, DELETE /api/bookings/[bookingId]/seats`, `POST /api/bookings/[bookingId]/confirm`, `GET, POST /api/bookings/[bookingId]/cancel`, `POST /api/bookings/[bookingId]/manage` (seat change, extras), `GET /api/bookings/[bookingId]/receipt` |
| Account | `GET, PATCH, DELETE /api/account`, `GET, DELETE /api/saved-passengers`, `GET /api/points` |
| Catalogue | `GET, PATCH /api/addons` |
| Check-in & gate | `POST /api/checkin/verify-pnr`, `POST /api/checkin/smart`, `GET, POST, DELETE /api/biometrics/profile`, `GET, POST /api/gate/verify` |
| Assistant | `POST /api/navibot` |
| Admin | `/api/admin/stats` · `flights` · `instances` · `seats` · `bookings` · `passengers` · `checkin` · `gates` · `alerts` · `addons` · `pricing` · `settings` · `audit-logs` |

</details>

## Database structure

The full schema is in [`db/schema.sql`](db/schema.sql) and can be applied again safely at any time.

| Table | Holds |
| :--- | :--- |
| `users`, `saved_passengers` | Accounts (bcrypt hashes) and their saved travellers |
| `flights`, `flight_instances` | The daily timetable, and each dated departure with its gate and status |
| `bookings`, `booking_passengers` | Draft, confirmed, cancelled and refunded bookings, and who is on them |
| `booking_seats`, `seat_blocks` | One row per sold or held seat, and seats staff keep back. Each seat on a flight is unique |
| `addons`, `booking_addons` | The extras on sale and what was bought |
| `user_biometric_profiles`, `smart_checkins`, `gate_events` | Encrypted face descriptors, check-ins, and every gate scan |
| `admin_audit_logs`, `app_settings` | Staff actions, fare limits and face-match strictness |

## Project structure

```text
navigo/
├── app/
│   ├── page.tsx                  # Home and flight search
│   ├── flights/                  # Results, filters, flight details
│   ├── checkout/                 # passengers · seats · addons · payment
│   ├── dashboard/  my-trips/     # Passenger account
│   ├── check-in/                 # PNR lookup and smart check-in
│   ├── gate/  gate-scanner/      # Gate display and boarding verification
│   ├── navibot/                  # Full-page assistant
│   ├── admin/                    # Operations console
│   ├── login/ signup/ forgot-password/ reset-password/
│   └── api/                      # Route handlers
├── components/                   # Navbar, search box, flight card, modals, NaviBot, ui/
├── lib/                          # db, pricing, inventory, cabins, checkin, face/, qr-security,
│                                 # admin-auth, auth, airports, settings
├── db/                           # Schema and the flight timetable
├── scripts/                      # Database setup and migration
├── public/                       # Logo, airline logos, seat images, face models
└── docs/branding/                # README banner, identity, bands, journeys, screenshots
```

## Getting started

**Prerequisites:** Node.js **20.9 or newer** (required by Next.js 16), npm, and a free [Neon](https://neon.tech) project.

```bash
git clone https://github.com/Dhruv-vm/Navigo-airline_Platform.git
cd Navigo-airline_Platform
npm install
cp .env.example .env.local      # add DATABASE_URL and JWT_SECRET
npm run db:setup                # create tables and the flight timetable
npm run dev                     # http://localhost:3000
```

**Moving from the old Supabase version:** keep the Supabase values in `.env.local` and run `npm run db:migrate` once instead of `db:setup`. It copies users, flights, bookings and passengers, and falls back to `.data/navigo_db.json` if Supabase can't be reached.

Cameras only work on `localhost` or over HTTPS.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Production build (`next build --webpack`) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run db:setup` | Create or update tables and add the timetable |
| `npm run db:migrate` | Copy data from Supabase or the old local cache |
| `npm run db:check` | Count what is in the database |

## Environment configuration

All variables the code reads are in [`.env.example`](.env.example).

| Variable | Scope | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `DATABASE_URL` | Server | Yes | Neon pooled connection string |
| `JWT_SECRET` | Server | Yes | Signs user and admin JWTs and the QR-pass HMAC |
| `PAYMENT_GATEWAY_MODE` | Server | No | `sandbox` (default) or `live` |
| `RAZORPAY_KEY_SECRET` | Server | No | Verifies Razorpay payment signatures in live mode |
| `ADMIN_PASSWORD` | Server | In production | Staff sign-in password |
| `ALLOW_DEMO_ADMIN` | Server | No | `true` shows the demo staff roles in production |
| `BIOMETRIC_KEY` | Server | No | Separate key for encrypting face descriptors |
| `NEXT_PUBLIC_SITE_URL` | Both | In production | Public address, for email links, the sitemap and share previews |
| `RESEND_API_KEY` | Server | For email | Sends email through Resend |
| `MAIL_FROM` | Server | For email | Sender on a domain verified in Resend |
| `DB_POOL_MAX` | Server | No | Database connections per server process (default 20) |

Only `NEXT_PUBLIC_SITE_URL` reaches the browser.

## Booking rules

| Rule | How it works |
| :--- | :--- |
| Fares | Base fare x demand x days to departure x weekday x a small per-flight variation, inside the admin's limits. Tax is 12% of the live fare, plus a fee. A standard seat is included. |
| Fare lock | A draft keeps the fare it was quoted for its 15-minute hold. |
| Travellers | Adults (12+) and children (2 to 11) take a seat and pay the fare. Infants (under 2) fly on an adult's lap for ₹1,500 per flight, no tax, one per adult. Ages are checked against the last flight's date. Up to 9 seats. |
| Seat upgrades | Priced by how full each cabin is. After booking, travellers can move free to any open seat in the same cabin until check-in or 3 hours before departure. |
| Extras | Priced from the `addons` table, also when added after booking. |
| Cancellation | Free within 24 hours of booking when departure is more than 7 days away; otherwise ₹3,000 per seated traveller per flight not yet flown (never more than that flight's fare). Closes 2 hours before departure or once anyone has boarded. Confirmed with a press-and-hold button. Finance marks the refund paid in the console. |
| NavPoints | 650 on sign-up. Earned at 4% of what's paid (120 to 600 per booking), two points take ₹1 off, at least ₹50 is always paid. Spent points come back and earned points go away on cancellation. |
| Email | Password resets, confirmations, cancellations, delays, cancellations of flights and gate changes go out through Resend when `RESEND_API_KEY` is set. |

## Testing and quality

`npm test` runs 38 API tests (`tests/*.test.mjs`, Node's built-in runner) against a running server at `BASE_URL` (default `http://localhost:3000`, with `ALLOW_DEMO_ADMIN=true`). They create their own users and bookings and cover:

- **Sign-in:** httpOnly cookies, no token in responses, logout, cross-site requests, password-guessing limits, security headers.
- **Prices:** tampered totals, server-priced seats and extras, underpayment, NavPoints that can't be invented.
- **Travellers:** child and infant fares, ages, one infant per adult.
- **Face check-in:** one face per traveller at check-in and at the gate, single-use passes.
- **After booking:** cancellation and refunds, seat changes, extras, receipts, account editing and deletion.
- **Many people at once:** 10 travellers on one seat, double-tapped Pay, the same points spent twice, two cancels, two travellers with one face, and a burst of 60 searches with 15 bookings. Each ends with exactly one winner and no server errors.

GitHub Actions (`.github/workflows/ci.yml`) runs type checks, lint, `db:setup`, a production build and the tests on every push. Before a pull request, run `npm run typecheck`, `npm run lint`, `npm run build` and `npm test`.

## Security considerations

**In place**

- Passwords are hashed with bcrypt. Sessions are JWTs in httpOnly, SameSite=Lax cookies (marked Secure when `NEXT_PUBLIC_SITE_URL` is https); scripts can't read them, and changes must come from Navigo's own origin.
- Admin endpoints require an admin session with a role, and each role reaches only its own areas.
- Sign-in, sign-up, password reset, PNR lookup, face check-in and the gate are rate-limited per address and per account, with counts in Postgres (`rate_limits`). Per-address limits trust `X-Forwarded-For`, so put the app behind a proxy that sets it.
- Content Security Policy without `unsafe-eval` in production, `frame-ancestors 'self'`, HSTS, nosniff, a strict referrer policy and camera-only permissions.
- All prices, points and refunds are decided on the server.
- PNR lookups by non-owners require the passenger's last name.
- Error responses hide database errors, stack traces and internal IDs.
- QR passes are HMAC-SHA256 signed, expire, and can't be scanned twice.
- Face check-in requires consent. Descriptors are encrypted, never shown to staff, can't be reused for another traveller, and are erased 12 hours after departure. Travellers can delete their saved face, or their whole account, from `/account`.
- The browser never talks to the database directly.

**Fix before any public deployment**

- Staff share one password. Give each person their own account.
- The head-turn check stops printed photos, not a determined attacker with a video or mask.
- Set `RESEND_API_KEY` and a verified `MAIL_FROM`, or no email is sent in production.
- Scripts still need `'unsafe-inline'` for Next's inline bootstrap and the theme script; moving to nonces would remove it.

## Deployment

Navigo runs on **Cloudflare Workers** at <https://navigo.vmdportfolio.workers.dev>, built with [vinext](https://github.com/cloudflare/vinext) (the Next.js App Router on Vite). Local development still uses `next dev`.

| Piece | How it works in production |
|---|---|
| App | One Worker (`cloudflare.config.ts`), static files from Workers Static Assets, Smart Placement near the database |
| Database | Neon Postgres through **Hyperdrive** (`navigo-neon`), which keeps warm connections at the edge. `lib/db.ts` opens a short connection per query or transaction on Workers and a pool on Node |
| Secrets | `JWT_SECRET`, `BIOMETRIC_KEY`, `ADMIN_PASSWORD` (+ `RESEND_API_KEY`, `MAIL_FROM`, `RAZORPAY_KEY_SECRET` when set), uploaded from the git-ignored `.env.cloudflare` |
| Background work | Emails, fare history and cache refreshes run through `after()` (`lib/background.ts`), so they finish after the response |
| Staff access | Demo role buttons are off in production; sign in with `ADMIN_PASSWORD` |

**Deploy:** `npm run deploy:cloudflare` (or double-click `Deploy Navigo.command` on the Mac). The first run signs in to Cloudflare, creates the Hyperdrive config and the secrets file, then builds, uploads and checks the live site. Later runs reuse both.

**Preview the Worker locally:** `NAVIGO_HYPERDRIVE_ID=00000000000000000000000000000000 NAVIGO_HYPERDRIVE_DEV_URL=postgresql://user:pass@localhost:5432/navigo npm run build:vinext && npm run start:vinext`, with test secrets in `.dev.vars`.

<a name="current-status-and-roadmap"></a>

## Current status and roadmap

| Capability | Status |
| :--- | :--- |
| Search, results, dynamic pricing | Implemented |
| Passenger details, saved passengers | Implemented |
| Seat maps, 15-minute holds | Implemented |
| Add-ons, booking confirmation, PNR | Implemented |
| Boarding pass, QR, PDF | Implemented |
| Gate verification | Implemented |
| Dashboard, My Trips | Implemented |
| Admin console | Implemented, live data |
| Payments | **Simulated** — sandbox; live mode only verifies Razorpay signatures |
| Face recognition | Implemented on-device; not linked to the official DigiYatra |
| NaviBot | **Rule-based** — keyword intents, no LLM |
| NavPoints | Implemented, stored on the server |
| Cancellation, seat change, extras after booking | Implemented |
| Children and infants | Implemented |
| Account page | Implemented |
| Email | Implemented through Resend; needs a key |
| Admin audit log | Implemented |
| Automated tests and CI | 38 API tests, GitHub Actions |

**Next steps (proposed):**

- [ ] Give each staff member their own account.
- [ ] Integrate Razorpay checkout end to end.
- [ ] Add a Resend key and a verified sender domain.
- [ ] Deploy.

<br />

<a name="the-people-behind-navigo"></a>
<img src="docs/branding/bands/band-team.png" alt="08 · The team — The people behind Navigo." width="100%" />

## The People Behind Navigo

<table>
<tr>
<td width="100%" align="center" valign="top">
<br />
<a href="https://github.com/Dhruv-vm"><img src="https://github.com/Dhruv-vm.png?size=280" width="140" alt="Dhruv-vm" /></a>
<br /><br />
<p><sub><b>CREATOR &amp; MAINTAINER</b></sub></p>
<h3>Dhruv V M</h3>
<a href="https://github.com/Dhruv-vm">@Dhruv-vm</a>
<br /><br />
Designed and built Navigo: the booking flow, seat maps, smart check-in, admin console and this documentation. Every commit in the repository's history is theirs.
<br /><br />
</td>
</tr>
</table>

## Contributing

1. Fork the repository and branch from `main` (`feature/…`, `fix/…` or `docs/…`).
2. Follow the existing components and the [identity above](#the-identity-behind-navigo) for UI work.
3. Run `npm run typecheck`, `npm run lint`, `npm run build` and `npm test` before opening a pull request.
4. Explain the change and how you tested it, with screenshots for UI changes.

Never commit `.env.local`, keys or real passenger data.

## License

No license has been added yet, so all rights are reserved by the author. Please ask before reusing the code.

**Acknowledgements.** Interface and README icons from [Lucide](https://lucide.dev) (ISC). Typefaces [Manrope](https://fonts.google.com/specimen/Manrope), [Unbounded](https://fonts.google.com/specimen/Unbounded) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL Open Font License).

<br />

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/branding/logo/navigo-logo-white.png" />
  <img src="docs/branding/logo/navigo-logo-ink.png" alt="Navigo" width="220" />
</picture>
<br />
<p><sub>Your Journey. Intelligently Connected.</sub></p>
</div>
