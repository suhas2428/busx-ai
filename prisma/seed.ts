import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import { DEFAULT_TEMPLATE } from "../src/server/notifications";
import { cityName } from "../src/domain/cities";
import type { BusType } from "../src/domain/types";

// Invented operators. "Sample" in the name keeps them from being mistaken for real companies.
const OPERATORS = [["kaveri", "Kaveri Sample Lines"], ["coral", "Coral Sample Travels"], ["banyan", "Banyan Sample Coaches"], ["monsoon", "Monsoon Sample Express"], ["lotus", "Lotus Sample Roadways"]];

const ROUTES: [string, string, number, number][] = [
  ["chennai", "bengaluru", 350, 390], ["chennai", "coimbatore", 505, 540], ["chennai", "madurai", 460, 480], ["chennai", "hyderabad", 630, 720], ["chennai", "tirupati", 135, 210],
  ["chennai", "tiruchirappalli", 330, 360], ["chennai", "salem", 345, 360], ["chennai", "kochi", 690, 750], ["chennai", "vijayawada", 450, 510],
  ["bengaluru", "hyderabad", 570, 600], ["bengaluru", "mysuru", 145, 195], ["bengaluru", "coimbatore", 365, 420], ["bengaluru", "kochi", 550, 630], ["bengaluru", "mumbai", 980, 1020],
  ["bengaluru", "madurai", 435, 480], ["bengaluru", "thiruvananthapuram", 650, 780], ["hyderabad", "vijayawada", 275, 330], ["hyderabad", "visakhapatnam", 620, 750], ["hyderabad", "nagpur", 500, 600],
  ["mumbai", "pune", 150, 210], ["mumbai", "ahmedabad", 525, 600], ["mumbai", "surat", 285, 360], ["mumbai", "nagpur", 820, 900], ["mumbai", "aurangabad-mh", 335, 420], ["pune", "nagpur", 710, 840],
  ["delhi", "jaipur", 280, 330], ["delhi", "lucknow", 555, 540], ["delhi", "chandigarh", 245, 300], ["delhi", "amritsar", 450, 480], ["ahmedabad", "surat", 265, 300],
  ["kolkata", "bhubaneswar", 440, 510], ["kochi", "thiruvananthapuram", 205, 300], ["coimbatore", "kochi", 190, 270], ["coimbatore", "madurai", 215, 285],
];
const SERVICES: { dep: number; type: BusType; perKm: number; am: string[]; acc: string[]; ladies: boolean; slow: number }[] = [
  { dep: 345, type: "NON_AC_SEATER", perKm: 105, am: ["water"], acc: ["priority_seating"], ladies: false, slow: 1.12 },
  { dep: 510, type: "AC_SEATER", perKm: 160, am: ["charging", "water", "tracking"], acc: ["wheelchair_access", "boarding_assistance", "priority_seating"], ladies: true, slow: 1 },
  { dep: 855, type: "AC_SEMI_SLEEPER", perKm: 185, am: ["charging", "tracking"], acc: ["boarding_assistance"], ladies: false, slow: 1.05 },
  { dep: 1125, type: "NON_AC_SLEEPER", perKm: 175, am: ["charging"], acc: [], ladies: false, slow: 1.1 },
  { dep: 1290, type: "AC_SLEEPER", perKm: 240, am: ["charging", "tracking", "water", "blanket"], acc: ["boarding_assistance", "audio_announcements"], ladies: true, slow: 1 },
  { dep: 1365, type: "AC_SLEEPER", perKm: 270, am: ["toilet", "charging", "tracking", "wifi", "water", "blanket"], acc: ["wheelchair_access", "boarding_assistance"], ladies: false, slow: 0.96 },
  { dep: 1410, type: "NON_AC_SEMI_SLEEPER", perKm: 125, am: ["water"], acc: [], ladies: false, slow: 1.15 },
];
const CANCEL = [{ hoursBefore: 24, refundPercent: 90 }, { hoursBefore: 12, refundPercent: 50 }, { hoursBefore: 4, refundPercent: 25 }, { hoursBefore: 0, refundPercent: 0 }];

function seats(busId: string, type: BusType, ladies: boolean) {
  const out = [];
  if (type.endsWith("SLEEPER") && !type.includes("SEMI")) {
    // One berth, aisle, then a pair: columns 0 | 2 3
    for (const deck of ["LOWER", "UPPER"] as const) for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) {
      const n = r * 3 + i + 1;
      out.push({ busId, number: `${deck[0]}${n}`, deck, row: r + 1, col: [0, 2, 3][i], position: i === 1 ? ("AISLE" as const) : ("WINDOW" as const), ladiesOnly: ladies && deck === "LOWER" && r === 1 && i > 0 });
    }
  } else {
    for (let r = 0; r < 10; r++) for (let i = 0; i < 4; i++)
      out.push({ busId, number: `${r + 1}${"ABCD"[i]}`, deck: "SINGLE" as const, row: r + 1, col: [0, 1, 3, 4][i], position: i === 0 || i === 3 ? ("WINDOW" as const) : ("AISLE" as const), ladiesOnly: ladies && r === 1 && i < 2 });
  }
  return out;
}

async function main() {
  await db.notificationTemplate.upsert({ where: { key: "ticket" }, create: { key: "ticket", ...DEFAULT_TEMPLATE }, update: {} });
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: pw } = process.env;
  if (email && pw) {
    if (pw.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
    await db.user.upsert({ where: { email }, create: { email, name: "Administrator", role: "ADMIN", passwordHash: await hashPassword(pw) }, update: { role: "ADMIN" } });
    console.log("Admin account ready.");
  } else console.log("ADMIN_EMAIL and ADMIN_PASSWORD not set: no admin account created.");

  if (process.env.DEMO_MODE !== "true") return console.log("DEMO_MODE is off: no sample buses created.");
  if (await db.bus.count()) return console.log("Sample buses already exist.");

  await db.busOperator.createMany({ data: OPERATORS.map(([id, name]) => ({ id, name })) });
  const both = ROUTES.flatMap(([a, b, km, min]) => [[a, b, km, min], [b, a, km, min]] as typeof ROUTES);
  await db.route.createMany({ data: both.map(([s, d, distanceKm, durationMin]) => ({ id: `${s}-${d}`, sourceId: s, destinationId: d, distanceKm, durationMin })) });

  const buses = [], points = [], drops = [], allSeats = [];
  for (const [ri, [s, d, km, min]] of both.entries()) for (const [i, v] of SERVICES.entries()) {
    // Night services make no sense on short routes.
    if (km < 220 && v.type.includes("SLEEPER") && !v.type.includes("SEMI")) continue;
    const id = `${s}-${d}-${i + 1}`;
    buses.push({
      id, operatorId: OPERATORS[(ri + i) % OPERATORS.length][0], routeId: `${s}-${d}`, type: v.type, departureMin: v.dep + ((ri * 7) % 5) * 5 - 10,
      durationMin: Math.round((min * v.slow) / 5) * 5, farePaise: Math.max(15000, Math.round((km * v.perKm) / 1000) * 1000), amenities: v.am, accessibility: v.acc, requiresGender: v.ladies, cancellation: CANCEL,
    });
    const src = cityName(s), dst = cityName(d);
    points.push(
      { id: `${id}-b1`, busId: id, name: `${src} Central Bus Stand`, landmark: "Platform 4, main entrance", offsetMin: 0, stepFree: true },
      { id: `${id}-b2`, busId: id, name: `${src} Railway Station`, landmark: "Outside the east exit", offsetMin: 20, stepFree: true },
      { id: `${id}-b3`, busId: id, name: `${src} Highway Toll Plaza`, landmark: "Service road bus bay", offsetMin: 45, stepFree: false });
    drops.push(
      { id: `${id}-d1`, busId: id, name: `${dst} Outer Ring Road`, landmark: "Under the flyover", offsetMin: -30, stepFree: false },
      { id: `${id}-d2`, busId: id, name: `${dst} Railway Station`, landmark: "Main entrance", offsetMin: -15, stepFree: true },
      { id: `${id}-d3`, busId: id, name: `${dst} Central Bus Stand`, landmark: "Arrivals bay", offsetMin: 0, stepFree: true });
    allSeats.push(...seats(id, v.type, v.ladies));
  }
  await db.bus.createMany({ data: buses });
  await db.boardingPoint.createMany({ data: points });
  await db.droppingPoint.createMany({ data: drops });
  await db.seat.createMany({ data: allSeats });
  console.log(`Created ${both.length} sample routes, ${buses.length} sample buses, ${allSeats.length} seats.`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
