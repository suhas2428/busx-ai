import type { Metadata } from "next";
import { Assistant } from "@/components/assistant/Assistant";
export const metadata: Metadata = { title: "Assistant" };
export default function Page() { return <Assistant />; }
