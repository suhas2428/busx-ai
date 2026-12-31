import { z } from "zod";
import type { LanguageCode } from "@/domain/languages";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { fetchJson, tracked } from "@/lib/health";
import type { VoiceProvider } from "./index";

/**
 * BHASHINI (ULCA) pipeline client.
 * Step 1 asks which models the pipeline has for a language; step 2 runs one. Step 1 is what
 * tells us a language is unsupported, so nothing about coverage is assumed.
 */
type Task = "asr" | "tts" | "translation";
const CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";

const ConfigDto = z.object({
  pipelineResponseConfig: z.array(z.object({
    taskType: z.string(),
    config: z.array(z.object({ serviceId: z.string(), language: z.object({ sourceLanguage: z.string(), targetLanguage: z.string().optional() }), supportedVoices: z.array(z.string()).optional() })),
  })).default([]),
  pipelineInferenceAPIEndPoint: z.object({ callbackUrl: z.url(), inferenceApiKey: z.object({ name: z.string(), value: z.string() }) }),
});
const ComputeDto = z.object({
  pipelineResponse: z.array(z.object({
    taskType: z.string(), config: z.object({ audioFormat: z.string().optional() }).nullish(),
    output: z.array(z.object({ source: z.string().nullish(), target: z.string().nullish() })).nullish(),
    audio: z.array(z.object({ audioContent: z.string().nullish(), audioUri: z.string().nullish() })).nullish(),
  })),
});
interface Route { url: string; header: { name: string; value: string }; serviceId: string; voices: string[] }

// ULCA uses a longer code for Konkani; the rest are the codes we already use.
const ULCA: Partial<Record<LanguageCode, string>> = { kok: "gom" };
const code = (l: LanguageCode) => ULCA[l] ?? l;
const cache = new Map<string, { at: number; route: Route | null }>();

async function find(task: Task, from: LanguageCode, to?: LanguageCode): Promise<Route | null> {
  const key = `${task}:${from}:${to ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * 36e5) return hit.route;
  const e = env();
  let route: Route | null = null;
  const lang = { sourceLanguage: code(from), ...(to && { targetLanguage: code(to) }) };
  const res = await fetch(CONFIG_URL, {
    method: "POST", signal: AbortSignal.timeout(8_000), headers: { "content-type": "application/json", userID: e.BHASHINI_USER_ID!, ulcaApiKey: e.BHASHINI_API_KEY! },
    body: JSON.stringify({ pipelineTasks: [{ taskType: task, config: { language: lang } }], pipelineRequestConfig: { pipelineId: e.BHASHINI_PIPELINE_ID } }),
  });
  if (res.status >= 500 || res.status === 401 || res.status === 403) throw new Error(`BHASHINI configuration returned ${res.status}`);
  // Other errors mean the pipeline has no model for this pair.
  const parsed = res.ok ? ConfigDto.safeParse(await res.json()) : null;
  if (parsed?.success) {
    const c = parsed.data.pipelineResponseConfig.find((x) => x.taskType === task)?.config[0];
    const ep = parsed.data.pipelineInferenceAPIEndPoint;
    if (c) route = { url: ep.callbackUrl, header: ep.inferenceApiKey, serviceId: c.serviceId, voices: c.supportedVoices ?? [] };
  }
  cache.set(key, { at: Date.now(), route });
  return route;
}

async function run(task: Task, from: LanguageCode, to: LanguageCode | undefined, config: object, inputData: object) {
  const r = await find(task, from, to);
  if (!r) throw new AppError("LANGUAGE_UNSUPPORTED", "The voice service does not support this language yet.", 422);
  const body = { pipelineTasks: [{ taskType: task, config: { language: { sourceLanguage: code(from), ...(to && { targetLanguage: code(to) }) }, serviceId: r.serviceId, ...config } }], inputData };
  const raw = await tracked(`bhashini-${task}`, () => fetchJson(r.url, { method: "POST", timeoutMs: 15_000, headers: { "content-type": "application/json", [r.header.name]: r.header.value }, body: JSON.stringify(body) }));
  const out = ComputeDto.parse(raw).pipelineResponse[0];
  if (!out) throw new Error("BHASHINI returned an empty response");
  return out;
}

export const bhashini: VoiceProvider = {
  name: "BHASHINI",
  async supports(task, from, to) { return (await find(task, from, to)) !== null; },
  async transcribe(wav, lang) {
    const r = await run("asr", lang, undefined, { audioFormat: "wav", samplingRate: 16000 }, { audio: [{ audioContent: wav }] });
    const text = r.output?.[0]?.source?.trim();
    return text ? [text] : [];
  },
  async synthesize(text, lang, gender) {
    const voices = (await find("tts", lang))?.voices ?? [];
    const pick = voices.length && !voices.includes(gender) ? voices[0] : gender;
    const r = await run("tts", lang, undefined, { gender: pick, samplingRate: 22050 }, { input: [{ source: text }] });
    const audio = r.audio?.[0]?.audioContent;
    if (!audio) throw new Error("BHASHINI returned no audio");
    return { audioBase64: audio, mime: `audio/${r.config?.audioFormat ?? "wav"}` };
  },
  async translate(text, from, to) {
    const r = await run("translation", from, to, {}, { input: [{ source: text }] });
    const out = r.output?.[0]?.target;
    if (!out) throw new Error("BHASHINI returned no translation");
    return out;
  },
};
