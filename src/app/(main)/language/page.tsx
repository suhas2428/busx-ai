import type { Metadata } from "next";
import { LanguagePicker } from "@/components/settings/LanguagePicker";
export const metadata: Metadata = { title: "Language" };
export default function Page() { return <LanguagePicker />; }
