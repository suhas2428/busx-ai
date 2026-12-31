import * as fontkit from "fontkit";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadBooking } from "@/server/booking/view";
import { fontPath, runs, ticketPdf } from "@/server/ticket";
import { pay, ready } from "./helpers";

const NAMES = ["Asha Rao", "José Şen", "आशा राव", "ஆஷா ராவ்", "ఆశా రావు", "ಆಶಾ ರಾವ್", "ആശ റാവു", "আশা রাও", "આશા રાવ", "ਆਸ਼ਾ ਰਾਓ", "ଆଶା ରାଓ", "آشا راؤ", "क्षत्रिय"];

describe("PDF ticket", () => {
  it.each([...NAMES, "₹1,250"])("has a real letter shape for every character of %s", (name) => {
    for (const r of runs(`${name}, 34`)) for (const weight of [400, 700] as const) {
      const font = fontkit.create(readFileSync(fontPath(r.face, weight))) as fontkit.Font;
      expect(font.layout(r.text).glyphs.map((g) => g.id), `${r.text} in ${r.face.font}`).not.toContain(0);
    }
  });
  it("draws a ticket with names in every script", async () => {
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    const view = await loadBooking(a.bookingId, a.user.id);
    const pdf = await ticketPdf({ ...view, passengers: NAMES.map((name, i) => ({ ...view.passengers[0], name, seatNumber: `L${i + 1}` })) });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    if (process.env.TICKET_OUT) writeFileSync(process.env.TICKET_OUT, pdf);
  });
});
