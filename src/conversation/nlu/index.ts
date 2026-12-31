import { log } from "@/lib/logger";
import { translate, translationAvailable } from "@/server/voice";
import { lexicon } from "./lexicon";
import { llmConfigured, parseLlm } from "./llm";
import { parseRules } from "./rules";
import type { Nlu, NluInput } from "./types";

/** Steps whose answers are personal details. These are never sent to a language model. */
const PRIVATE_STEPS = new Set(["PASSENGER", "CONFIRM_PASSENGER", "ASSISTANCE"]);

export async function understand(i: NluInput): Promise<Nlu> {
  let input = i;
  const builtIn = i.lang === "en" || lexicon(i.lang) !== null;
  if (!builtIn && translationAvailable()) {
    try { input = { ...i, lang: "en", text: await translate(i.text, i.lang, "en") }; }
    catch (e) { log.warn("nlu.translate_failed", { lang: i.lang, error: e }); }
  }
  const rules = parseRules(input);
  // Short, certain answers do not need a model: it would only add delay.
  const simple = i.text.trim().split(/\s+/).length <= 2 && Object.values(rules).filter((v) => v !== undefined).length > 0 && !rules.guess;
  if (simple || PRIVATE_STEPS.has(i.step) || !llmConfigured()) return rules;
  try {
    const m = await parseLlm(i);
    if (!m) return rules;
    return { ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)), language: rules.language, gender: rules.gender, assistance: rules.assistance, field: rules.field, seat: m.seat ?? rules.seat } as Nlu;
  } catch (e) {
    log.warn("nlu.model_unavailable", { error: e });
    return rules;
  }
}
