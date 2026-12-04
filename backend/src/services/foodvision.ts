import { buddyConfig } from "../config";

export interface FoodGuess { name: string; kcal: number; proteinG: number | null; carbsG: number | null; fatG: number | null }
export type FoodVision = (dataUrl: string) => Promise<FoodGuess | null>;

/** Uses the same OpenAI-compatible endpoint as the study buddy; it must be a model that can look at pictures. */
export const foodVisionConfigured = () => !!buddyConfig().url && process.env.FOOD_SCAN !== "off";

const PROMPT = `You estimate the nutrition of the meal in the photo for a family health diary.
Reply with ONLY a JSON object: {"name": short dish name, "kcal": whole number for the portion shown, "proteinG": number, "carbsG": number, "fatG": number}.
If the photo does not show food or drink, reply {"notFood": true}. These are rough estimates, so do not add any other text.`;

const num = (v: unknown, max: number): number | null => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
};

/** Pulls the guess out of the model's reply, ignoring anything around the JSON. Exported for tests. */
export function parseGuess(text: string): FoodGuess | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(m[0]); } catch { return null; }
  if (o.notFood) return null;
  const name = typeof o.name === "string" ? o.name.trim().slice(0, 60) : "";
  const kcal = num(o.kcal, 5000);
  if (!name || kcal === null || kcal <= 0) return null;
  return { name, kcal, proteinG: num(o.proteinG, 500), carbsG: num(o.carbsG, 800), fatG: num(o.fatG, 500) };
}

let vision: FoodVision = async dataUrl => {
  const { url, key, model } = buddyConfig();
  if (!url) throw new Error("no model configured");
  const endpoint = /\/chat\/completions\/?$/.test(url) ? url : `${url.replace(/\/$/, "")}/chat/completions`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model: process.env.FOOD_MODEL ?? model, max_tokens: 200, temperature: 0.2,
      messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url: dataUrl } }] }],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`model returned ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return parseGuess(data.choices?.[0]?.message?.content ?? "");
};
export const estimateFood: FoodVision = d => vision(d);
export const setFoodVisionForTests = (fn: FoodVision) => { vision = fn; };
