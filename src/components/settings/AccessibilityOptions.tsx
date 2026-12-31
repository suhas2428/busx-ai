"use client";
import { usePrefs } from "@/components/providers/prefs";
import { Choices, Switch } from "@/components/ui";

/** The same controls on the welcome screen and in settings. Each one applies at once. */
export function AccessibilityOptions() {
  const { prefs: p, set } = usePrefs();
  return (
    <div className="grid gap-6">
      <Choices legend="Text size" value={String(p.textScale)} onChange={(v) => set({ textScale: +v })} options={[{ value: "1", label: "Standard" }, { value: "1.25", label: "Large" }, { value: "1.5", label: "Larger" }, { value: "2", label: "Largest" }]} />
      <Choices legend="Colours" value={p.theme} onChange={(theme) => set({ theme })} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "contrast", label: "High contrast" }]} />
      <Choices legend="Voice speed" value={String(p.speechRate)} onChange={(v) => set({ speechRate: +v })} options={[{ value: "0.75", label: "Slow" }, { value: "1", label: "Normal" }, { value: "1.25", label: "Fast" }, { value: "1.6", label: "Very fast" }]} />
      <div className="divide-y divide-line">
        <Switch label="I use a screen reader" hint="The assistant stays quiet, and your screen reader reads its replies." checked={p.screenReader} onChange={(screenReader) => set({ screenReader })} />
        <Switch label="Text only" hint="No speaking or listening. Type or tap everything." checked={p.textOnly} onChange={(textOnly) => set({ textOnly })} />
        <Switch label="Reduce motion" hint="Stops animations." checked={p.reducedMotion} onChange={(reducedMotion) => set({ reducedMotion })} />
      </div>
    </div>
  );
}
