import { z } from "zod";
import { ASSISTANCE } from "@/domain/types";

/** Indian mobile numbers: ten digits starting 6 to 9, with or without +91 or a leading zero. */
export function normalisePhone(v: string): string | null {
  const d = v.replace(/[^\d]/g, "").replace(/^(?:0091|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
const phone = (msg: string) => z.string().transform((v, c) => { const n = normalisePhone(v); if (!n) { c.addIssue({ code: "custom", message: msg }); return z.NEVER; } return n; });
const blank = <T extends z.ZodType>(s: T) => z.preprocess((v) => (v === "" || v === null ? undefined : v), s.optional());

export const PassengerSchema = (o: { lead: boolean; gender: boolean; idProof: boolean; ladiesSeat: boolean }) => z.object({
  name: z.string({ error: "Enter the full name." }).trim().min(2, "Enter the full name.").max(80, "That name is too long.").regex(/^[\p{L}\p{M}\s.'’\u200c\u200d-]+$/u, "Use letters only in the name."),
  age: z.coerce.number({ error: "Enter the age in years." }).int("Enter the age in whole years.").min(1, "Enter an age from 1 to 120.").max(120, "Enter an age from 1 to 120."),
  gender: o.gender || o.ladiesSeat ? z.enum(["male", "female", "other"], { error: "The operator needs a gender for this seat." }) : blank(z.enum(["male", "female", "other"])),
  phone: o.lead ? phone("Enter a 10-digit Indian mobile number.") : blank(phone("Enter a 10-digit Indian mobile number.")),
  email: blank(z.email("Enter an email address like name@example.com.")),
  idProof: o.idProof ? z.string({ error: "The operator needs an ID number." }).trim().min(4, "Enter the ID number.").max(40) : blank(z.string().max(40)),
  emergencyContact: blank(phone("Enter a 10-digit emergency contact number.")),
  assistance: z.array(z.enum(ASSISTANCE)).optional(),
}).refine((p) => !o.ladiesSeat || p.gender === "female", { path: ["gender"], message: "This seat is reserved for women. Choose another seat, or check the passenger's gender." });
