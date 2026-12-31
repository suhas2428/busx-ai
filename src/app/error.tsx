"use client";
import { Button, Heading, LinkButton } from "@/components/ui";
export default function ErrorPage({ reset }: { error: Error; reset(): void }) {
  return <main id="main" className="mx-auto max-w-xl px-4 py-16"><Heading sub="Nothing was charged because of this. Your journey is saved.">This page could not load</Heading><div className="flex flex-wrap gap-3"><Button onClick={reset}>Try again</Button><LinkButton look="secondary" href="/">Go home</LinkButton></div></main>;
}
