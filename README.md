<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/banner-dark.webp" />
  <img src="docs/readme/banner-light.webp" alt="Navigo: your journey, intelligently connected. Flight search, seat maps, boarding passes and face boarding." width="100%" />
</picture>

<br />

**Search a flight. Pick your seat. Board with your face.**

Navigo is a full-stack flight booking and smart-airport platform. Travellers see a live fare for every date, choose a seat on a real cabin map, pay through a sandbox checkout, carry QR boarding passes and board with a face scan. Airline staff run flights, bookings, seats, gates and revenue from one console. Every screen comes in a night theme and a day theme.

<br />

<a href="https://navigo.vmdportfolio.workers.dev"><img alt="Live on Cloudflare" src="https://img.shields.io/badge/Live-navigo.vmdportfolio.workers.dev-FBBF24?style=for-the-badge&logo=cloudflare&logoColor=020617&labelColor=FBBF24" /></a>

<img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.5-020617?style=flat-square&logo=nextdotjs&logoColor=white" />
<img alt="React" src="https://img.shields.io/badge/React-19.3-020617?style=flat-square&logo=react&logoColor=61DAFB" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-020617?style=flat-square&logo=typescript&logoColor=3178C6" />
<img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4.3-020617?style=flat-square&logo=tailwindcss&logoColor=38BDF8" />
<img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-020617?style=flat-square&logo=cloudflare&logoColor=F38020" />
<img alt="Neon" src="https://img.shields.io/badge/Neon-Postgres_+_Hyperdrive-020617?style=flat-square&logo=postgresql&logoColor=38BDF8" />
<img alt="Tests" src="https://img.shields.io/badge/tests-38_passing-34D399?style=flat-square" />

<br />

[**Open the live app**](https://navigo.vmdportfolio.workers.dev) &nbsp;·&nbsp;
[Bright and dark](#bright-and-dark) &nbsp;·&nbsp;
[Booking journey](#the-booking-journey) &nbsp;·&nbsp;
[Getting started](#getting-started) &nbsp;·&nbsp;
[Deployment](#deployment)

</div>

<br />

> [!NOTE]
> Navigo is a **demonstration**, live at [navigo.vmdportfolio.workers.dev](https://navigo.vmdportfolio.workers.dev). Payments go through a **sandbox gateway**, so no real money moves, and face check-in is **not connected** to the official DigiYatra service. The screenshots come from the current build with demo travellers, and every picture in this README follows your GitHub theme: switch GitHub between light and dark to see the other sky.

<br />

<table>
<tr>
<td valign="top" width="33%">

**Product**<br />
[What is Navigo?](#what-is-navigo)<br />
[Bright and dark](#bright-and-dark)<br />
[The identity behind Navigo](#the-identity-behind-navigo)<br />
[How Navigo works](#how-navigo-works)

</td>
<td valign="top" width="33%">

**Experiences**<br />
[Passenger experience](#passenger-experience)<br />
[The booking journey](#the-booking-journey)<br />
[Smart check-in](#smart-check-in)<br />
[Admin experience](#admin-experience) · [NaviBot](#navibot-assistant)

</td>
<td valign="top" width="33%">

**Engineering**<br />
[Capabilities](#platform-capabilities) · [Technology](#technology-stack)<br />
[Architecture](#architecture) · [Database](#database-structure)<br />
[Getting started](#getting-started) · [Deployment](#deployment)<br />
[Testing](#testing-and-quality) · [Security](#security-considerations) · [License](#license)

</td>
</tr>
</table>

<br />

<a name="what-is-navigo"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/01-overview-dark.webp" />
  <img src="docs/readme/bands/01-overview-light.webp" alt="01 · What is Navigo: from search to the boarding gate." width="100%" />
</picture>

## What is Navigo?

**What it is.** One Next.js application that follows a traveller from the first search to the boarding gate, plus the console airline staff use behind the scenes. Travellers search routes, compare live fares, pick a cabin and a seat, add extras, pay and get a boarding pass for every traveller. Staff watch departures, bookings, seat inventory, gates, revenue and alerts.

**The problem it explores.** Booking a flight touches things that are easy to get wrong: two people grabbing the same seat, a payment confirmed twice, prices taken from the browser, points spent twice, and boarding passes that can be copied or used by someone else. Navigo handles each one on the server. Seats are rows with a unique constraint and a 15-minute hold, every amount is worked out on the server, payment only confirms a booking that is still a draft, and each pass is HMAC-signed, single-use and tied to one face.

**What is real and what is simulated.** Search, pricing, seat holds, booking, PNRs, cancellation, refunds, NavPoints, boarding passes, face check-in and gate verification all run end to end against Postgres. Face descriptors are computed in the browser and compared on the server. Payments go through a sandbox gateway. The [status table](#current-status-and-roadmap) lists every case.

<br />

<a name="bright-and-dark"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/02-two-themes-dark.webp" />
  <img src="docs/readme/bands/02-two-themes-light.webp" alt="02 · Bright and dark: two skies, one product." width="100%" />
</picture>

## Bright and dark

Navigo has two complete themes, not a dark mode bolted on. **Night** is the deep-space cockpit: navy glass panels, a moon, stars and city lights under the clouds. **Day** is the same sky at noon: clear blue, a warm sun and white cloud decks. Both use the same layout, the same gold route and the same components, so nothing moves when you switch.

<img src="docs/readme/two-skies.webp" alt="The Navigo home page split diagonally: night theme on the left, day theme on the right, with the theme switch on the seam" width="100%" />

The switch sits in the navigation bar on every page. The new sky grows out of the button as a circle (a view transition), the choice is remembered on the device, and a tiny script in the page head applies it before the first paint, so the page never flashes the wrong theme. People who prefer reduced motion get an instant switch.

<p align="center"><img src="docs/readme/theme-switch.webp" alt="Animation: the home page and the seat map switching from night to day and back, with the day sky growing out of the theme button" width="88%" /></p>

<details open>
<summary><b>Six screens, night and day side by side</b></summary>
<br />

<img src="docs/readme/pairs/results.webp" alt="Flight results, night and day" width="100%" />
<img src="docs/readme/pairs/seats.webp" alt="Business-class seat map, night and day" width="100%" />
<img src="docs/readme/pairs/trips.webp" alt="My trips with the porthole countdown, night and day" width="100%" />
<img src="docs/readme/pairs/confirmation.webp" alt="Booking confirmed with boarding passes, night and day" width="100%" />
<img src="docs/readme/pairs/checkin.webp" alt="Face check-in, night and day" width="100%" />
<img src="docs/readme/pairs/admin-overview.webp" alt="Operations console overview, night and day" width="100%" />

</details>

**On a phone.** Every page is built for small screens first: the navigation folds into a menu, results and seat maps stack, and the NaviBot button slides out of the way while you scroll.

<img src="docs/readme/mobile-dark.webp" alt="Five phone screens in the night theme: home, results, my trips, check-in and dashboard" width="100%" />
<img src="docs/readme/mobile-light.webp" alt="Five phone screens in the day theme: home, results, my trips, check-in and dashboard" width="100%" />

<br />

<a name="the-identity-behind-navigo"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/03-identity-dark.webp" />
  <img src="docs/readme/bands/03-identity-light.webp" alt="03 · Brand identity: one mark, one night sky, one gold route." width="100%" />
</picture>

## The Identity Behind Navigo

Navigo's identity comes straight from the product: a **map-pin symbol** with an aircraft crossing a sunrise, a **deep-space palette** for the night sky with a **clear-sky palette** for the day, and a **sky-to-gold gradient** that marks every primary action, from *Search flights* to *Pay*. The same elements run through the booking flow, the trips cockpit and the admin console, in both themes.

<img src="docs/branding/identity/logo-and-symbol.png" alt="The Navigo logo on deep space and on light surfaces, the pin symbol, and the flight-route pattern" width="100%" />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/identity/colors-dark.webp" />
  <img src="docs/readme/identity/colors-light.webp" alt="Navigo colour tokens for the current theme: canvas, surface, raised, ink, muted, Sky Signal, Runway Blue, gold or amber, Amber Glow, Clearance Green, alert and the route gradient" width="100%" />
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/identity/typography-dark.webp" />
  <img src="docs/readme/identity/typography-light.webp" alt="Navigo typography: Unbounded for display, Manrope for headlines and interface, JetBrains Mono for flight data" width="100%" />
</picture>

<p><sub>Colours come from <code>app/globals.css</code>: the night tokens live in <code>:root</code> and the day tokens in <code>[data-theme="light"]</code>, under the same names, so each picture above shows the palette for the theme you are reading in. Three typefaces, loaded locally: <b>Unbounded</b> for display, <b>Manrope</b> for headlines and interface text, and <b>JetBrains Mono</b> for departure boards, PNRs and seat numbers.</sub></p>

<br />

<a name="passenger-experience"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/04-passenger-dark.webp" />
  <img src="docs/readme/bands/04-passenger-light.webp" alt="04 · Passenger experience: find a flight, pick your seat, board." width="100%" />
</picture>

## Passenger experience

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/showcase-passenger-dark.webp" />
  <img src="docs/readme/showcase-passenger-light.webp" alt="The trips cockpit with a porthole countdown, the Business seat map and the booking confirmation with boarding passes" width="100%" />
</picture>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/trend.svg" width="32" alt="" /><br /><b>Live fares</b><br />Each date has its own price, driven by seats left, days to departure and the weekday, inside the admin's limits. A 7-day strip and a 30-day calendar show the cheapest days.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/filter.svg" width="32" alt="" /><br /><b>Results that help you choose</b><br />Best, Cheapest, Fastest and Earliest picks, filters by time and airline, and a note when fares are about to rise.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/users.svg" width="32" alt="" /><br /><b>Travellers</b><br />Adults, children and lap infants with ages checked against the travel date, a primary contact, and saved travellers for next time.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/seat.svg" width="32" alt="" /><br /><b>Real seat maps</b><br />Economy, Premium Economy, Business and First on one aircraft map with full rows, per traveller and per flight, held for 15 minutes.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/luggage.svg" width="32" alt="" /><br /><b>Extras</b><br />Bags, meals, lounge access, priority boarding, Wi-Fi and insurance, priced from the catalogue on the server.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/card.svg" width="32" alt="" /><br /><b>Sandbox checkout</b><br />Card or UPI, NavPoints off the total (2 points = ₹1), and a total the server checks before confirming.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/ticket.svg" width="32" alt="" /><br /><b>Manage the trip</b><br />Cancel with a press-and-hold button and a clear refund, move seats in the same cabin, add extras later, download a receipt.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/qr.svg" width="32" alt="" /><br /><b>Boarding passes</b><br />One pass per traveller and flight, with barcode and QR, in My Trips and as a PDF.</td>
</tr>
</table>

<br />

<a name="the-booking-journey"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/05-journey-dark.webp" />
  <img src="docs/readme/bands/05-journey-light.webp" alt="05 · The booking journey: eight screens from search to boarding pass." width="100%" />
</picture>

## The booking journey

One real booking, start to finish: Aarav and Diya Mehta, Air India AI-123 from Delhi to Dubai on 29 December, two seats together in Business.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/journeys/passenger-dark.webp" />
  <img src="docs/readme/journeys/passenger-light.webp" alt="Booking journey: Search, Compare, Pick a cabin, Travellers, Seats, Extras, Pay, Booked" width="100%" />
</picture>

#### 01 · Search

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/home.webp" /><img src="docs/readme/screens/light/home.webp" alt="Home page with the search box and fare strip" /></picture></td>
<td width="40%" valign="top"><b>You</b> choose one way or return, the airports, the date and who is travelling.<br /><br /><b>Navigo</b> draws the lowest all-in fare for each of the next days with the same pricing engine used at checkout (<code>GET /api/fares</code>), so the cheapest date is visible before you search.</td>
</tr></table>

#### 02 · Compare flights

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/results.webp" /><img src="docs/readme/screens/light/results.webp" alt="Flight results with a 7-day fare strip and filters" /></picture></td>
<td width="40%" valign="top"><b>You</b> compare the Best, Cheapest, Fastest and Earliest picks and filter by time and airline.<br /><br /><b>Navigo</b> returns every flight on the date with a live, all-in fare and the reasons behind it (<code>GET /api/flights</code>), and warns when fares are about to step up.</td>
</tr></table>

#### 03 · Pick a cabin

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/cabins.webp" /><img src="docs/readme/screens/light/cabins.webp" alt="The cabin picker open on a flight card" /></picture></td>
<td width="40%" valign="top"><b>You</b> open a flight and pick Economy, Premium Economy, Business or First.<br /><br /><b>Navigo</b> prices each cabin from how full it is and explains why this flight costs what it does.</td>
</tr></table>

#### 04 · Travellers

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/travellers.webp" /><img src="docs/readme/screens/light/travellers.webp" alt="Traveller details with a live boarding pass preview" /></picture></td>
<td width="40%" valign="top"><b>You</b> enter each traveller as on their ID, or pick a saved one.<br /><br /><b>Navigo</b> checks names, ages and traveller types against the travel date, then creates a <b>draft</b> booking with its fare locked for 15 minutes (<code>POST /api/bookings</code>).</td>
</tr></table>

#### 05 · Seats

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/seats.webp" /><img src="docs/readme/screens/light/seats.webp" alt="Business seat map with two seats picked" /></picture></td>
<td width="40%" valign="top"><b>You</b> pick a seat for each traveller on the map, or let Navigo pick seats together.<br /><br /><b>Navigo</b> shows live availability (<code>GET /api/flights/[instanceId]/seats</code>) and saves the picks inside one transaction with the flight locked, so two people can never hold the same seat (<code>POST /api/bookings/[id]/seats</code>).</td>
</tr></table>

#### 06 · Extras

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/extras.webp" /><img src="docs/readme/screens/light/extras.webp" alt="Extras with meals, lounge and priority boarding added" /></picture></td>
<td width="40%" valign="top"><b>You</b> add bags, meals, lounge access or priority boarding, per traveller.<br /><br /><b>Navigo</b> prices extras from the <code>addons</code> table and keeps the running total and the hold countdown in view.</td>
</tr></table>

#### 07 · Pay

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/payment.webp" /><img src="docs/readme/screens/light/payment.webp" alt="Payment with a test card and NavPoints" /></picture></td>
<td width="40%" valign="top"><b>You</b> pay by card or UPI and choose whether to use NavPoints.<br /><br /><b>Navigo</b> recomputes the total on the server, spends and earns points with the account row locked, and confirms only a booking that is still a draft (<code>POST /api/bookings/[id]/confirm</code>). The card stays in the browser; the gateway is a sandbox.</td>
</tr></table>

#### 08 · Booked

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/confirmation.webp" /><img src="docs/readme/screens/light/confirmation.webp" alt="Booking confirmed with a PNR and two boarding passes" /></picture></td>
<td width="40%" valign="top"><b>You</b> get your PNR and a boarding pass for every traveller, ready to download.<br /><br /><b>Navigo</b> issues a unique 6-character PNR, credits NavPoints and emails the confirmation when email is configured.</td>
</tr></table>


<details>
<summary><b>After booking: trips, dashboard, account and NaviBot</b></summary>
<br />

<table>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/trips.webp" /><img src="docs/readme/screens/light/trips.webp" alt="My trips with the porthole countdown" /></picture><br /><sub><b>My trips</b>: the next flight in a porthole with a live countdown, seat, gate and PNR, and every booking below.</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/dashboard.webp" /><img src="docs/readme/screens/light/dashboard.webp" alt="Dashboard" /></picture><br /><sub><b>Dashboard</b>: the next trip, NavPoints, face check-in status and shortcuts.</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/account.webp" /><img src="docs/readme/screens/light/account.webp" alt="Account page" /></picture><br /><sub><b>Account</b>: profile, password, NavPoints, saved travellers, face data and account deletion.</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/navibot.webp" /><img src="docs/readme/screens/light/navibot.webp" alt="NaviBot" /></picture><br /><sub><b>NaviBot</b>: fares, trips, gates and baggage questions in plain words.</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/login.webp" /><img src="docs/readme/screens/light/login.webp" alt="Log in with a live departures board" /></picture><br /><sub><b>Log in</b>: a live departures board with the lowest fares on popular routes.</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/404.webp" /><img src="docs/readme/screens/light/404.webp" alt="Page not found" /></picture><br /><sub><b>404</b>: a flip-board gate that doesn't exist, with a way back.</sub></td>
</tr>
</table>
</details>

<br />

<a name="smart-check-in"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/06-checkin-dark.webp" />
  <img src="docs/readme/bands/06-checkin-light.webp" alt="06 · Smart check-in: check in at home, board with your face." width="100%" />
</picture>

## Smart check-in

Check-in works with a PNR and the traveller's last name. Each traveller can then register their face once, get a signed QR pass and walk through a gate that compares a live scan with the face on file.

> [!IMPORTANT]
> This flow works the way DigiYatra does, but it is **not connected** to the official DigiYatra platform and doesn't check Aadhaar. Face recognition runs **on the traveller's device** with [face-api](https://github.com/vladmandic/face-api). Photos and video never leave the browser. The server gets a 128-number descriptor, encrypts it with AES-256-GCM, and erases it 12 hours after the flight leaves. One face can be checked in for only one traveller: a face that matches another traveller on the same flight or booking is refused at check-in and again at the gate.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/showcase-checkin-dark.webp" />
  <img src="docs/readme/showcase-checkin-light.webp" alt="Face check-in page, a boarding pass and the gate console" width="100%" />
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/journeys/checkin-dark.webp" />
  <img src="docs/readme/journeys/checkin-light.webp" alt="Check-in journey: Find booking, Your trip, Boarding pass, Gate scan" width="100%" />
</picture>

#### 01 · Find the booking

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/checkin.webp" /><img src="docs/readme/screens/light/checkin.webp" alt="Check-in with your face: PNR lookup and upcoming trips" /></picture></td>
<td width="40%" valign="top"><b>You</b> enter the PNR and last name, or pick one of your upcoming trips.<br /><br /><b>Navigo</b> looks the booking up (<code>POST /api/checkin/verify-pnr</code>). Anyone other than the signed-in owner must match a traveller's last name, which stops PNR guessing.</td>
</tr></table>

#### 02 · Scan your face, get your pass

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/boarding-pass.webp" /><img src="docs/readme/screens/light/boarding-pass.webp" alt="Boarding passes for the booking" /></picture></td>
<td width="40%" valign="top"><b>You</b> consent, then look at the camera and turn your head when asked.<br /><br /><b>Navigo</b> finds the face, asks for a head turn in a random direction so a printed photo can't pass, averages four frames into one descriptor, and issues an HMAC-signed QR pass (<code>POST /api/checkin/smart</code>).</td>
</tr></table>

#### 03 · Board at the gate

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-gates.webp" /><img src="docs/readme/screens/light/admin-gates.webp" alt="Gate console with today's flights and latest scans" /></picture></td>
<td width="40%" valign="top"><b>Gate staff</b> scan the pass at the gate and look at the camera.<br /><br /><b>Navigo</b> checks the signature, expiry and booking, compares the live scan with the encrypted face on file, and marks the traveller <code>boarded</code> (<code>POST /api/gate/verify</code>). Repeat scans, other faces and replaced passes are refused and logged.</td>
</tr></table>


<table>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/search.svg" width="32" alt="" /><br /><b>PNR lookup</b><br />Booking retrieval with a last-name check for anyone but the owner.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/face.svg" width="32" alt="" /><br /><b>Camera step</b><br />On-device recognition with consent, a head-turn check and one face per traveller.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/shield.svg" width="32" alt="" /><br /><b>Signed passes</b><br />HMAC-SHA256 tokens with expiry, booking checks and a single-use guard.</td>
</tr>
</table>

<br />

<a name="admin-experience"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/07-admin-dark.webp" />
  <img src="docs/readme/bands/07-admin-light.webp" alt="07 · Admin experience: run the airport from one console." width="100%" />
</picture>

## Admin experience

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/showcase-admin-dark.webp" />
  <img src="docs/readme/showcase-admin-light.webp" alt="Operations console overview, bookings desk and revenue" width="100%" />
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/journeys/admin-dark.webp" />
  <img src="docs/readme/journeys/admin-light.webp" alt="Admin journey: Sign in, Overview, Bookings, Flights, Seats, Revenue" width="100%" />
</picture>

#### 01 · Sign in

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-login.webp" /><img src="docs/readme/screens/light/admin-login.webp" alt="Staff sign-in with a live departures board" /></picture></td>
<td width="40%" valign="top"><b>Staff</b> sign in with a staff email and password. Each role (Super Admin, Flight Operations, Booking Agent, Finance, Gate Staff) sees only its own areas.<br /><br /><b>Navigo</b> sets a separate httpOnly admin cookie whose JWT carries the role. One-click demo roles appear only in development, or when <code>ALLOW_DEMO_ADMIN=true</code>.</td>
</tr></table>

#### 02 · Overview

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-overview.webp" /><img src="docs/readme/screens/light/admin-overview.webp" alt="Operations console overview" /></picture></td>
<td width="40%" valign="top"><b>Staff</b> see today's bookings, revenue, travellers, gate boardings, the next departures and anything that needs attention.<br /><br /><b>Navigo</b> counts every figure from the database (<code>GET /api/admin/stats</code>) and raises alerts for delays, full flights and gate problems.</td>
</tr></table>

#### 03 · Bookings

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-bookings.webp" /><img src="docs/readme/screens/light/admin-bookings.webp" alt="Bookings desk" /></picture></td>
<td width="40%" valign="top"><b>Staff</b> search by PNR, name or email, filter by status and open any booking.<br /><br /><b>Navigo</b> lists every reservation with route, travel date, status and amount paid, and lets Finance mark refunds paid (<code>GET /api/admin/bookings</code>).</td>
</tr></table>

#### 04 · Flights and seats

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-flights.webp" /><img src="docs/readme/screens/light/admin-flights.webp" alt="Flight timetable" /></picture></td>
<td width="40%" valign="top"><b>Staff</b> edit the daily timetable, delay or cancel a dated flight, change gates and block seats.<br /><br /><b>Navigo</b> applies changes to <code>flights</code> and <code>flight_instances</code>, emails affected travellers about delays, cancellations and gate changes, and keeps blocked seats off the map.</td>
</tr></table>

#### 05 · Revenue

<table><tr>
<td width="60%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/screens/dark/admin-revenue.webp" /><img src="docs/readme/screens/light/admin-revenue.webp" alt="Revenue by day, route and cabin" /></picture></td>
<td width="40%" valign="top"><b>Staff</b> follow revenue by day, route, cabin and payment method.<br /><br /><b>Navigo</b> counts confirmed bookings only and takes refunds out.</td>
</tr></table>


<table>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/dashboard.svg" width="32" alt="" /><br /><b>Operational overview</b><br />Live bookings, revenue, travellers, boardings and alerts.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/ticket.svg" width="32" alt="" /><br /><b>Booking management</b><br />Search, inspect, cancel and refund any reservation.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/branding/icons/users.svg" width="32" alt="" /><br /><b>Passenger records</b><br />Manifests, contact details and face check-in status.</td>
<td width="50%" valign="top"><img src="docs/branding/icons/clipboard.svg" width="32" alt="" /><br /><b>Oversight</b><br />Flights, schedule, seats, gates, extras, pricing limits, settings and an audit log of staff actions.</td>
</tr>
</table>

<br />

<a name="navibot-assistant"></a>

### NaviBot assistant

NaviBot is the floating assistant on every page, with a full-screen view at `/navibot`. It is **rule-based**: `POST /api/navibot` matches keywords to intents instead of calling a language model. It can list your bookings and their status, look up a PNR, search flights and the cheapest days, explain check-in, answer baggage and extras questions, show your NavPoints and explain cancellations. Its quick-booking intent prepares a pre-filled checkout that hands off to the normal payment step.

<br />

## How Navigo works

```mermaid
flowchart TB
    subgraph A["Admin · runs the operation"]
        direction LR
        A1["Sign in with<br/>a role"] --> A2["Overview, bookings,<br/>flights, revenue"] --> A3["Seats, gates,<br/>alerts, audit log"]
    end

    subgraph P["Passenger · books a flight"]
        direction LR
        P1["Live fares<br/>for every date"] --> P2["Draft booking<br/>+ travellers"] --> P3["Seats held<br/>15 minutes"] --> P4["Sandbox<br/>payment"] --> P5["Confirmed<br/>+ PNR"] --> P6["Boarding pass<br/>QR + PDF"]
    end

    subgraph C["Airport · checks in and boards"]
        direction LR
        C1["PNR + last name"] --> C2["Consent and<br/>face scan"] --> C3["HMAC-signed<br/>QR pass"] --> C4["Gate verify →<br/>boarded"]
    end

    P -->|confirmed bookings| C
    A -->|oversees| P
    A -->|gate console| C
```

<br />

<a name="engineering"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/08-engineering-dark.webp" />
  <img src="docs/readme/bands/08-engineering-light.webp" alt="08 · Engineering: server-held seats, signed passes, honest prices." width="100%" />
</picture>

## Platform capabilities

<table>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/timer.svg" width="32" alt="" /><br /><b>Seat holds</b><br />Seats are rows in <code>booking_seats</code>, unique per flight, and a draft's hold expires after 15 minutes.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/check.svg" width="32" alt="" /><br /><b>Race-safe payment</b><br />Confirm only moves a booking that is still a draft, so a double-tapped Pay creates one PNR.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/key.svg" width="32" alt="" /><br /><b>Signed boarding passes</b><br />HMAC-SHA256 tokens with expiry, checked at the gate, usable once and tied to one face.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/branding/icons/trend.svg" width="32" alt="" /><br /><b>Server-side prices</b><br />Fares, seats, extras, NavPoints and refunds are all decided on the server; the browser's numbers are only compared.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/database.svg" width="32" alt="" /><br /><b>One real database</b><br />Neon Postgres with the full schema in the repository. Holds, payments, cancellations and boarding run in transactions with row locks.</td>
<td width="33%" valign="top"><img src="docs/branding/icons/lock.svg" width="32" alt="" /><br /><b>Separate staff access</b><br />Admin routes accept only admin sessions with a valid role, and each role reaches only its own areas.</td>
</tr>
</table>

## Technology stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16.5 (App Router; pages in `app/`, route handlers in `app/api/`) |
| UI | React 19.3, TypeScript 5.9, Tailwind CSS 4.3, Framer Motion, Lucide icons |
| Hosting | Cloudflare Workers, built with [vinext](https://github.com/cloudflare/vinext) (the App Router on Vite) and deployed with `cf` |
| Data | Neon Postgres through `pg`; Cloudflare Hyperdrive in production; schema in `db/schema.sql` |
| Auth | JWT sessions in httpOnly cookies (`jsonwebtoken`), `bcryptjs` password hashes |
| Face check-in | `@vladmandic/face-api` in the browser, AES-256-GCM on the server, `jsqr` for reading passes |
| Documents and email | `jspdf`, `html2canvas-pro`, `qrcode.react`; email through Resend |
| Quality | ESLint 9, `tsc`, 38 API tests on Node's test runner |

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>pages, face scan, QR reader"] -->|JSON + session cookie| W["Cloudflare Worker<br/>Next.js route handlers (vinext)"]
    W -->|small pool per request| H["Hyperdrive<br/>warm connections"]
    H --> D[("Neon Postgres")]
    W -.->|after the response| E["Resend email"]
    W -.->|live mode only| R["Razorpay signature check"]
```

- **Authentication.** `/api/auth/signup` stores a bcrypt hash. `/api/auth/login` sets an httpOnly, SameSite=Lax cookie (`navigo_session`) holding a JWT signed with `JWT_SECRET`; page scripts can't read it, and requests that change data must come from Navigo's own origin (`lib/auth-cookie.ts`). Staff get a separate `navigo_admin` cookie whose JWT carries a role (`lib/admin-auth.ts`).
- **Prices.** Every amount is worked out on the server: fares (`lib/pricing.ts`), seat upgrades, extras (the `addons` table), NavPoints (`users.nav_points`) and refunds (`lib/cancel.ts`).
- **Data access.** `lib/db.ts` keeps one pool per process on Node and, on Workers, a small pool per request (at most 5 connections, through Hyperdrive). Seat holds, payment, cancellation, check-in and boarding run in transactions with row locks, and a transaction never waits for a second connection, so many people at once can't take the same seat, spend the same points twice, cancel twice or board on the same pass.
- **Background work.** Emails, fare history and cache refreshes run through `after()` (`lib/background.ts`), so they finish after the response, on Node and on Workers.
- **Flights.** `flights` holds the daily timetable for 72 routes between 9 airports; `flight_instances` are the dated departures with gate, status and per-cabin seats, filled in for the whole 330-day booking window.

<a name="payments"></a>
**Payments.** The confirm route runs in **sandbox** mode by default. With `PAYMENT_GATEWAY_MODE=live` and `RAZORPAY_KEY_SECRET` set, it requires a Razorpay payment ID, order ID and signature, and verifies the signature with HMAC-SHA256 on the server. No Razorpay checkout widget is wired into the client yet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/diagrams/booking-workflow-dark.webp" />
  <img src="docs/readme/diagrams/booking-workflow-light.webp" alt="Booking workflow: Search, Pick a cabin, Travellers, Seats, Extras, Payment, Confirmation, Check-in and gate, with the API route each step calls and how booking, hold and check-in status change" width="100%" />
</picture>

<details>
<summary><b>API route handlers</b></summary>

| Group | Routes |
| :--- | :--- |
| Auth | `POST /api/auth/signup` · `login` · `logout` · `forgot-password` · `reset-password` · `admin-demo`, `GET /api/auth/me` |
| Flights and pricing | `GET, POST /api/flights`, `GET /api/flights/[instanceId]/seats`, `GET /api/flights/gate`, `GET /api/fares`, `GET /api/fares/outlook`, `GET /api/explore`, `GET /api/deals` |
| Bookings | `GET, POST /api/bookings`, `GET /api/bookings/[bookingId]/passengers`, `GET, POST, DELETE /api/bookings/[bookingId]/seats`, `POST /api/bookings/[bookingId]/confirm`, `GET, POST /api/bookings/[bookingId]/cancel`, `POST /api/bookings/[bookingId]/manage`, `GET /api/bookings/[bookingId]/receipt` |
| Account | `GET, PATCH, DELETE /api/account`, `GET, DELETE /api/saved-passengers`, `GET /api/points` |
| Catalogue | `GET, PATCH /api/addons` |
| Check-in and gate | `POST /api/checkin/verify-pnr`, `POST /api/checkin/smart`, `GET, POST, DELETE /api/biometrics/profile`, `GET, POST /api/gate/verify` |
| Assistant | `POST /api/navibot` |
| Admin | `/api/admin/stats` · `flights` · `instances` · `seats` · `bookings` · `passengers` · `checkin` · `gates` · `alerts` · `addons` · `pricing` · `settings` · `audit-logs` |

</details>

## Database structure

The full schema is in [`db/schema.sql`](db/schema.sql) and can be applied again safely at any time.

| Table | Holds |
| :--- | :--- |
| `users`, `saved_passengers` | Accounts (bcrypt hashes, NavPoints) and their saved travellers |
| `flights`, `flight_instances` | The daily timetable, and each dated departure with its gate, status and cabin sizes |
| `bookings`, `booking_passengers` | Draft, confirmed, cancelled and refunded bookings, and who is on them |
| `booking_seats`, `seat_blocks` | One row per sold or held seat, and seats staff keep back. Each seat on a flight is unique |
| `addons`, `booking_addons` | The extras on sale and what was bought |
| `user_biometric_profiles`, `smart_checkins`, `gate_events` | Encrypted face descriptors, check-ins, and every gate scan |
| `admin_audit_logs`, `app_settings`, `rate_limits`, `fare_history` | Staff actions, pricing limits and face-match strictness, sign-in limits, fare trends |

## Project structure

```text
navigo/
├── app/
│   ├── page.tsx                  # Home and flight search
│   ├── flights/                  # Results, filters, cabin picker
│   ├── checkout/                 # passengers · seats · addons · payment
│   ├── dashboard/  my-trips/     # Traveller cockpit and trips
│   ├── account/                  # Profile, password, saved travellers, face data
│   ├── check-in/                 # PNR lookup and face check-in
│   ├── gate/  gate-scanner/      # Gate display and boarding verification
│   ├── navibot/                  # Full-page assistant
│   ├── admin/                    # Operations console
│   ├── login/ signup/ forgot-password/ reset-password/
│   └── api/                      # Route handlers
├── components/                   # Navbar, search box, seat map, trips, modals, NaviBot, ui/
├── lib/                          # db, pricing, inventory, cabins, checkin, cancel, points, face/, mail
├── db/                           # Schema and the flight timetable
├── scripts/                      # Database setup, migration and the Cloudflare deploy
├── tests/                        # 38 API tests
├── cloudflare.config.ts          # The Worker: bindings, secrets, Hyperdrive
├── vite.config.ts                # vinext build for Cloudflare
└── docs/                         # README visuals (docs/readme) and brand identity (docs/branding)
```

## Getting started

**Prerequisites:** Node.js **20.9 or newer**, npm, and a free [Neon](https://neon.tech) project.

```bash
git clone https://github.com/Dhruv-vm/Navigo-airline_Platform.git
cd Navigo-airline_Platform
npm install
cp .env.example .env.local      # add DATABASE_URL and JWT_SECRET
npm run db:setup                # create tables and the flight timetable
npm run dev                     # http://localhost:3000
```

Cameras only work on `localhost` or over HTTPS.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Next.js development server |
| `npm run build` / `npm run start` | Node production build and server |
| `npm run build:vinext` / `npm run start:vinext` | Cloudflare Worker build and a local preview in workerd |
| `npm run deploy:cloudflare` | Build and deploy to Cloudflare (see [Deployment](#deployment)) |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm test` | 38 API tests against a running server |
| `npm run db:setup` / `npm run db:check` | Create or update tables and the timetable / count what's in the database |

## Environment configuration

All variables the code reads are in [`.env.example`](.env.example).

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | Neon pooled connection string (local and Node). On Cloudflare, Hyperdrive supplies the connection |
| `JWT_SECRET` | Yes | Signs user and admin sessions and the QR-pass HMAC |
| `BIOMETRIC_KEY` | Recommended | Separate key for encrypting face descriptors |
| `ADMIN_PASSWORD` | In production | Staff sign-in password |
| `ALLOW_DEMO_ADMIN` | No | `true` shows the one-click demo staff roles in production |
| `NEXT_PUBLIC_SITE_URL` | In production | Public address, for email links, the sitemap and share previews |
| `RESEND_API_KEY`, `MAIL_FROM` | For email | Send email through Resend from a verified domain |
| `PAYMENT_GATEWAY_MODE`, `RAZORPAY_KEY_SECRET` | No | `live` mode verifies Razorpay payment signatures |
| `DB_POOL_MAX` | No | Database connections per Node process (default 20) |

## Booking rules

| Rule | How it works |
| :--- | :--- |
| Fares | Base fare × demand × days to departure × weekday × a small per-flight variation, inside the admin's limits. Tax is 12% of the live fare, plus a fee. A standard seat is included. |
| Fare lock | A draft keeps the fare it was quoted for its 15-minute hold. |
| Travellers | Adults (12+) and children (2 to 11) take a seat and pay the fare. Infants (under 2) fly on an adult's lap for ₹1,500 per flight, one per adult. Up to 9 seats. |
| Cabins | Every cabin is a whole number of rows for its layout (for example 3-3 economy on the A320, 1-2-1 business on the 787). |
| Seat upgrades | Priced by how full each cabin is. After booking, travellers can move free to any open seat in the same cabin until check-in or 3 hours before departure. |
| Cancellation | Free within 24 hours of booking when departure is more than 7 days away; otherwise ₹3,000 per seated traveller per flight not yet flown (never more than that flight's fare). Closes 2 hours before departure or once anyone has boarded. |
| NavPoints | 650 on sign-up. Earned at 4% of what's paid (120 to 600 per booking), two points take ₹1 off, at least ₹50 is always paid. |

## Testing and quality

`npm test` runs 38 API tests (`tests/*.test.mjs`) against a running server at `BASE_URL`, on Node or on the built Worker. They cover sign-in and sessions, server-side prices, travellers and ages, face check-in, cancellation and refunds, seat changes, extras, receipts, accounts, and **many people at once**: 10 travellers on one seat, a double-tapped Pay, the same points spent twice, two cancels, two travellers with one face, and a burst of 60 searches with 15 bookings. Each ends with exactly one winner and no server errors.

Before a pull request, run `npm run typecheck`, `npm run lint`, `npm run build` and `npm test`.

## Security considerations

**In place**

- Passwords are hashed with bcrypt. Sessions are JWTs in httpOnly, SameSite=Lax, Secure cookies; scripts can't read them, and changes must come from Navigo's own origin.
- Staff endpoints require an admin session with a role, and each role reaches only its own areas. Demo roles are off in production.
- Sign-in, sign-up, password reset, PNR lookup, face check-in and the gate are rate-limited, with counts in Postgres.
- Content Security Policy without `unsafe-eval` in production, `frame-ancestors 'self'`, HSTS, nosniff, a strict referrer policy and camera-only permissions.
- All prices, points and refunds are decided on the server. The browser never talks to the database.
- QR passes are HMAC-signed, expire and can't be scanned twice. Face descriptors are encrypted, never shown to staff, can't be reused for another traveller, and are erased 12 hours after departure.
- Production secrets live in Cloudflare and in a git-ignored file on the deploying machine, never in the repository.

**Still to do**

- Staff share one password. Give each person their own account.
- The head-turn check stops printed photos, not a determined attacker with a video or mask.
- Scripts still need `'unsafe-inline'` for the inline bootstrap and the theme script; nonces would remove it.

<a name="deployment"></a>

## Deployment

Navigo runs on **Cloudflare Workers** at [navigo.vmdportfolio.workers.dev](https://navigo.vmdportfolio.workers.dev), built with [vinext](https://github.com/cloudflare/vinext). Local development still uses `next dev`.

| Piece | In production |
| :--- | :--- |
| App | One Worker (`cloudflare.config.ts`) with static files from Workers Static Assets and Smart Placement near the database |
| Database | Neon Postgres through **Hyperdrive** (`navigo-neon`), which keeps warm connections at the edge |
| Secrets | `JWT_SECRET`, `BIOMETRIC_KEY`, `ADMIN_PASSWORD` (plus email and payment keys when set), uploaded from the git-ignored `.env.cloudflare` |
| Logs | Workers Logs with every request, error and CPU time |

**Deploy:** `npm run deploy:cloudflare`. The first run signs in to Cloudflare, creates the Hyperdrive config and the secrets file, then builds, uploads and checks the live site. Later runs reuse both.

<a name="current-status-and-roadmap"></a>

## Current status and roadmap

| Capability | Status |
| :--- | :--- |
| Search, results, live pricing | Implemented |
| Travellers, children and infants, saved travellers | Implemented |
| Seat maps with full rows, 15-minute holds | Implemented |
| Extras, payment, PNR, boarding passes, PDF | Implemented |
| Cancellation, seat change, extras after booking, receipts | Implemented |
| Night and day themes | Implemented on every page |
| Face check-in and gate verification | Implemented on-device; not linked to DigiYatra |
| Admin console with roles | Implemented, live data |
| NavPoints | Implemented, stored on the server |
| Email | Implemented through Resend; needs a key |
| NaviBot | **Rule-based**, no language model |
| Payments | **Simulated**: sandbox; live mode only verifies Razorpay signatures |
| Deployment | **Live** on Cloudflare Workers |
| Automated tests | 38 API tests |

**Next steps (proposed):**

- [ ] Give each staff member their own account.
- [ ] Integrate Razorpay checkout end to end.
- [ ] Add a Resend key and a verified sender domain.
- [ ] A separate production database for real users.

<br />

<a name="the-people-behind-navigo"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/bands/09-team-dark.webp" />
  <img src="docs/readme/bands/09-team-light.webp" alt="09 · The team: the people behind Navigo." width="100%" />
</picture>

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
Designed and built Navigo: the booking flow, seat maps, both themes, face check-in, the admin console, the Cloudflare deployment and this documentation.
<br /><br />
</td>
</tr>
</table>

## Contributing

1. Fork the repository and branch from `main` (`feature/…`, `fix/…` or `docs/…`).
2. Follow the existing components and the [identity above](#the-identity-behind-navigo), and check UI changes in **both** themes.
3. Run `npm run typecheck`, `npm run lint`, `npm run build` and `npm test` before opening a pull request.
4. Explain the change and how you tested it, with night and day screenshots for UI changes.

Never commit `.env.local`, `.env.cloudflare`, keys or real passenger data.

## License

No license has been added yet, so all rights are reserved by the author. Please ask before reusing the code.

**Acknowledgements.** Interface and README icons from [Lucide](https://lucide.dev) (ISC). Typefaces [Manrope](https://fonts.google.com/specimen/Manrope), [Unbounded](https://fonts.google.com/specimen/Unbounded) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL Open Font License). Screenshots use fictional demo travellers.

<br />

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/branding/logo/navigo-logo-white.png" />
  <img src="docs/branding/logo/navigo-logo-ink.png" alt="Navigo" width="220" />
</picture>
<br />
<p><sub>Your journey, intelligently connected.</sub></p>
</div>
