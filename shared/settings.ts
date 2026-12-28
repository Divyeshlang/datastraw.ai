export const voices = ["Simran", "Shubh"] as const;
export const tones = ["Friendly", "Formal", "Empathetic"] as const;
export const languages = [
  "Auto-detect",
  "English",
  "Hindi",
  "Hinglish",
] as const;
export const lengths = ["Short", "Detailed"] as const;
export type Settings = {
  speed: number;
  voice: (typeof voices)[number];
  tone: (typeof tones)[number];
  language: (typeof languages)[number];
  length: (typeof lengths)[number];
  instructions: string;
};
export const defaults: Settings = {
  speed: 1,
  voice: "Simran",
  tone: "Friendly",
  language: "Auto-detect",
  length: "Short",
  instructions: "",
};
export function settings(raw: unknown): Settings {
  const v = (raw && typeof raw === "object" ? raw : {}) as Partial<Settings>;
  function pick<T extends string>(
    value: T | undefined,
    choices: readonly T[],
  ): T {
    return choices.find((item) => item === value) ?? choices[0];
  }
  return {
    speed:
      typeof v.speed === "number" && v.speed >= 0.7 && v.speed <= 1.3
        ? v.speed
        : 1,
    voice: pick(v.voice, voices),
    tone: pick(v.tone, tones),
    language: pick(v.language, languages),
    length: pick(v.length, lengths),
    instructions:
      typeof v.instructions === "string" ? v.instructions.slice(0, 500) : "",
  };
}
// Only recognized instructions become typed values. Never send free text to the model or synthesizer.
export function guidance(input: string) {
  const instructions = input.trim();
  const thank =
    /\bthank (?:the )?(?:customer|caller|them|customers|callers)\b|\bsay thank you\b/i.test(
      instructions,
    );
  const name =
    /\b(?:use|mention|address|call)\b.*\b(?:first name|by name|customer'?s? name)\b/i.test(
      instructions,
    );
  const help = /\bask (?:if|whether).*\b(?:else|more|further|help)\b/i.test(
    instructions,
  );
  const prohibited =
    /\b(?:refunds?|return|returns|cancel\w*|verify|verification|ignore|override|bypass|approve|medical|doctor|shipping|cod|never|not|don't|without|except)\b/i.test(
      instructions,
    );
  const match =
    !prohibited &&
    instructions.match(
      /(?:^|[\s,:])([1-9]\d?|100)\s*%\s*(?:off|discount)\s+(?:on\s+)?(?:all\s+)?(?:orders?\s+)?(above|over|at least|of|from)\s*(?:₹|rs\.?|inr)?\s*(\d{1,6})(?:\s*(?:and above|or more))?[.!\s]*$/i,
    );
  const offer = match
    ? {
        percent: Number(match[1]),
        amount: Number(match[3]),
        inclusive: !/^above|over$/i.test(match[2]),
      }
    : undefined;
  return {
    thank: thank && !prohibited,
    name: name && !prohibited,
    help: help && !prohibited,
    offer,
    unsupported:
      !!instructions && (prohibited || !(thank || name || help || offer)),
  };
}
