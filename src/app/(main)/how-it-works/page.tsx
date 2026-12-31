import type { Metadata } from "next";
import { Onboarding } from "@/components/welcome/Onboarding";
export const metadata: Metadata = { title: "How it works" };
export default function Page() { return <Onboarding />; }
