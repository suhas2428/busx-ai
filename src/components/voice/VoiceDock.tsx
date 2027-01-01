"use client";
import { ChevronDown, ChevronUp } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { HeardText, ReplyText, SpeechControls, Suggestions, Transcript, TypeBox, VoiceNotice } from "./Conversation";
import { MicButton, PhaseText } from "./MicButton";
import { VoiceLine } from "./VoiceLine";

/**
 * The assistant stays within reach: along the bottom on phones, at the side on wide booking screens.
 * On the home page it floats, above the navigation bar on phones and in the corner on wide screens.
 */
export function VoiceDock({ float }: { float?: boolean }) {
  const wide = (c: string) => (float ? "" : c);
  const { phase, level, notice } = useJourney();
  const path = usePathname();
  // Folds away on each new screen, and when the passenger moves to the page itself, so it never hides their work.
  const [openOn, setOpenOn] = useState<string | null>(null), open = openOn === path, setOpen = (v: boolean) => setOpenOn(v ? path : null);
  useEffect(() => {
    const main = document.getElementById("main"),
      // A tapped button keeps the layout still, or the tap would miss. The next screen folds the panel.
      fold = (e: FocusEvent) => { if ((e.target as HTMLElement).matches(":focus-visible")) setOpenOn(null); };
    main?.addEventListener("focusin", fold);
    return () => main?.removeEventListener("focusin", fold);
  }, []);
  return (
    <>
    {open && <div aria-hidden className={`h-[45dvh] ${float ? "md:hidden" : "lg:hidden"}`} />}
    <aside aria-label="Voice assistant" className={`no-print fixed inset-x-0 z-30 border-line bg-panel ${float ? "bottom-[calc(4rem+env(safe-area-inset-bottom))] border-t md:inset-x-auto md:right-6 md:bottom-6 md:w-[26rem] md:rounded-3xl md:border md:shadow-float" : "bottom-0 border-t lg:static lg:w-96 lg:shrink-0 lg:border-t-0 lg:border-l"}`}>
      <div className={`mx-auto flex max-w-2xl flex-col gap-3 overflow-y-auto px-4 ${float ? "max-h-[60dvh] py-2.5 md:p-4" : "max-h-[72dvh] pt-2.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] lg:sticky lg:top-18 lg:max-h-[calc(100dvh-4.5rem)] lg:p-6"}`}>
        <div className={`hidden ${wide("lg:block")}`}><VoiceLine phase={phase} level={level} height={64} /></div>
        <div className="flex items-center gap-4">
          <MicButton size={60} />
          <div className="min-w-0 flex-1"><PhaseText className={`max-lg:text-[0.92rem] ${float ? "line-clamp-1" : ""}`} />{!open && (float && notice ? <p role="alert" className="line-clamp-3 text-[0.95rem] leading-snug">{notice}</p> : <div className={wide("lg:hidden")}><ReplyText clamp className="line-clamp-2 text-[0.95rem] leading-snug" /></div>)}</div>
          <button type="button" aria-expanded={open} aria-controls="dock-more" onClick={() => setOpen(!open)} className={`link inline-flex min-h-12 items-center gap-1 px-1 ${wide("lg:hidden")}`}>{open ? "Less" : "More"}{open ? <ChevronDown className="size-5" aria-hidden /> : <ChevronUp className="size-5" aria-hidden />}</button>
        </div>
        {(open || !float) && <VoiceNotice />}
        <div className={open ? "" : float ? "hidden" : "max-lg:hidden"}><ReplyText clamp /></div>
        <div id="dock-more" className={`flex-col gap-3 ${wide("lg:flex")} ${open ? "flex" : "hidden"}`}>
          <HeardText />
          <Suggestions />
          <TypeBox />
          <SpeechControls />
          <details><summary className="link inline-flex min-h-11 items-center">Full conversation</summary><div className="mt-2 max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label="Full conversation"><Transcript /></div></details>
        </div>
      </div>
    </aside>
    </>
  );
}
