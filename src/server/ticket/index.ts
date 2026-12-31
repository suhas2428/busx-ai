import path from "node:path";
import PDFDocument from "pdfkit";
import { ASSISTANCE_LABEL, BUS_TYPE_LABEL, cancellationText, formatDate, formatTime, rupees } from "@/domain/format";
import { cityName } from "@/domain/cities";
import type { BookingView } from "../booking/view";

type Face = { font: string; subset: string; covers: RegExp };
/** Each file holds one script only, so text is split and every part drawn with the file that has its letters. */
const FACES: Face[] = [
  { font: "anek-devanagari", subset: "devanagari", covers: /\p{Script=Devanagari}/u }, { font: "anek-tamil", subset: "tamil", covers: /\p{Script=Tamil}/u },
  { font: "anek-telugu", subset: "telugu", covers: /\p{Script=Telugu}/u }, { font: "anek-kannada", subset: "kannada", covers: /\p{Script=Kannada}/u },
  { font: "anek-malayalam", subset: "malayalam", covers: /\p{Script=Malayalam}/u }, { font: "anek-bangla", subset: "bengali", covers: /\p{Script=Bengali}/u },
  { font: "anek-gujarati", subset: "gujarati", covers: /\p{Script=Gujarati}/u }, { font: "anek-gurmukhi", subset: "gurmukhi", covers: /\p{Script=Gurmukhi}/u },
  { font: "anek-odia", subset: "oriya", covers: /\p{Script=Oriya}/u }, { font: "noto-nastaliq-urdu", subset: "arabic", covers: /\p{Script=Arabic}/u },
  { font: "anek-latin", subset: "latin-ext", covers: /[\u20b9\u0100-\u024f\u1e00-\u1eff]/u },
];
const LATIN: Face = { font: "anek-latin", subset: "latin", covers: /./u };
export const fontPath = (f: Face, weight: 400 | 700) => path.join(process.cwd(), "src/server/ticket/fonts", `${f.font}-${f.subset}-${weight}.ttf`);

export function runs(text: string): { face: Face; text: string }[] {
  const out: { face: Face; text: string }[] = [];
  for (const ch of text) {
    const last = out.at(-1);
    // Joiners shape the letters around them, so they stay with their script. Right-to-left words
    // share one run, spaces included, so that they read in the right order.
    const face = FACES.find((f) => f.covers.test(ch)) ?? (last && (/[\u200c\u200d]/u.test(ch) || (ch === " " && last.face.subset === "arabic")) ? last.face : LATIN);
    if (last?.face === face) last.text += ch; else out.push({ face, text: ch });
  }
  return out;
}

/** A tagged PDF: headings and label/value pairs are readable by screen readers. */
export function ticketPdf(b: BookingView): Promise<Buffer> {
  const route = `${cityName(b.sourceId)} to ${cityName(b.destinationId)}`;
  const doc = new PDFDocument({ size: "A4", margin: 48, pdfVersion: "1.7", tagged: true, lang: "en-IN", displayTitle: true, info: { Title: `BUSX AI ticket ${b.reference}: ${route}`, Author: "BUSX AI" } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((res, rej) => { doc.on("data", (c) => chunks.push(c)); doc.on("end", () => res(Buffer.concat(chunks))); doc.on("error", rej); });

  const write = (text: string, x: number, y: number, size: number, bold: boolean, color: string) => {
    const parts = runs(text);
    doc.fillColor(color).fontSize(size);
    let cx = x;
    for (const p of parts) {
      doc.font(fontPath(p.face, bold ? 700 : 400));
      // Fonts differ in height; the shared baseline keeps mixed scripts level.
      // pdfkit shapes each word but places words left to right, so right-to-left text is given last word first.
      const text = p.face.subset === "arabic" ? p.text.split(" ").reverse().join(" ") : p.text;
      doc.text(text, cx, y + size * 0.95, { lineBreak: false, baseline: "alphabetic" });
      cx += doc.widthOfString(text);
    }
  };
  const root = doc.struct("Document");
  doc.addStructure(root);
  const tag = (type: string, draw: () => void) => root.add(doc.struct(type, {}, draw));
  const decoration = (draw: () => void) => { doc.markContent("Artifact", { type: "Layout" }); draw(); doc.endMarkedContent(); };

  const NAVY = "#0B1220", SLATE = "#475569", W = doc.page.width;
  decoration(() => { doc.rect(0, 0, W, 132).fill(NAVY); });
  tag("H1", () => { write("BUSX AI ticket", 48, 36, 13, false, "#27C7F5"); write(route, 48, 56, 26, true, "#FFFFFF"); });
  tag("P", () => write(`${formatDate(b.travelDate)}. Boarding at ${formatTime(b.boardingPoint!.time)}.`, 48, 94, 13, false, "#FFFFFF"));

  let y = 156;
  if (b.isDemo) {
    decoration(() => { doc.roundedRect(48, y, W - 96, 34, 6).fill("#FEF3C7"); });
    tag("P", () => write("Demonstration ticket. No real seat was booked and it is not valid for travel.", 62, y + 10, 11.5, true, "#78350F"));
    y += 52;
  }
  const heading = (t: string) => { if (y > doc.page.height - 130) { doc.addPage(); y = 48; } tag("H2", () => write(t, 48, y, 15, true, NAVY)); y += 26; };
  const row = (label: string, value: string) => {
    if (y > doc.page.height - 70) { doc.addPage(); y = 48; }
    tag("P", () => { write(label, 48, y, 11, false, SLATE); write(value, 190, y, 11.5, true, NAVY); });
    y += 20;
  };
  heading("Booking");
  row("Booking ID", b.reference); row("PNR", b.pnr ?? "Not issued by operator"); row("Status", b.status === "CONFIRMED" ? "Confirmed" : b.status.toLowerCase().replaceAll("_", " "));
  y += 8; heading("Journey");
  row("Operator", b.trip.operator.name); row("Bus type", BUS_TYPE_LABEL[b.trip.type]);
  row("Boarding point", b.boardingPoint!.name); row("", b.boardingPoint!.landmark); row("Boarding time", formatTime(b.boardingPoint!.time));
  row("Dropping point", b.droppingPoint!.name); row("Arrival time", formatTime(b.droppingPoint!.time)); row("Seats", b.seats.join(", "));
  y += 8; heading(b.passengers.length > 1 ? "Passengers" : "Passenger");
  for (const p of b.passengers) {
    row(`Seat ${p.seatNumber}`, `${p.name}, ${p.age}`);
    if (p.assistance.length) row("Assistance asked", p.assistance.map((a) => ASSISTANCE_LABEL[a]).join(", "));
  }
  y += 8; heading("Payment");
  row("Ticket fare", rupees(b.farePaise)); row("Service fee", rupees(b.feePaise)); row("Total paid", rupees(b.totalPaise));
  y += 8; heading("Cancellation");
  for (const line of cancellationText(b.trip.cancellation)) { tag("P", () => write(line, 48, y, 10.5, false, SLATE)); y += 16; }
  root.end();
  doc.end();
  return done;
}
