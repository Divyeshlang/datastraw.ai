const digits = new Map<string, string>();
[
  "zero oh शून्य जीरो ज़ीरो",
  "one एक वन",
  "two दो टू",
  "three तीन थ्री",
  "four चार फोर",
  "five पाँच पांच फाइव",
  "six छह छः सिक्स",
  "seven सात सेवन",
  "eight आठ एट",
  "nine नौ नाइन",
].forEach((words, index) =>
  words.split(" ").forEach((word) => digits.set(word, String(index))),
);

// Never infer a missing digit or use a partial match against the order list.
export function credentials(raw: string) {
  if (typeof raw !== "string") return { invalid: true };
  const text = raw
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/\bo\s*\.?\s*r\s*\.?\s*d\b|ओ\s*आर\s*डी/gi, "ord")
    .replace(
      /\b(?:one hundred(?: and)?|a hundred)\s+(one|two|three|four|five|six)\b|एक सौ (एक|दो|तीन|चार|पाँच|छह)/g,
      (_, a, b) => "10" + digits.get(a || b),
    )
    .replace(/(?:last|आखिरी|अंतिम|पिछले)\s*(?:four|4|चार)/g, " ")
    .replace(/[\p{L}\p{M}]+/gu, (w) => digits.get(w) ?? w)
    .replace(/(?:double|डबल)\s*(\d)/g, "$1$1");
  if (
    /\b(?!ord\b|order\b)[a-z]{2,}\s*-\s*\d|\b(?!ord\d|order\d)[a-z]{2,}\d|\d[a-z]|\bord\b\s*-?\s*[a-z]{2,}\s*\d/.test(
      text,
    )
  )
    return { invalid: true };
  const groups = text.match(/\d+/g) ?? [];
  const joined = groups.join("");
  const phoneLabel = text.search(/phone|mobile|digits|फ़ोन|फोन|मोबाइल|अंक/);
  const orderLabel = text.search(/\bord|ऑर्डर/);
  const phoneOnly = phoneLabel >= 0 && orderLabel < 0;
  const explicit = /\bord\s*[-:]?\s*\d/.test(text);
  if (joined.length === 7 && !phoneOnly) {
    if (phoneLabel >= 0 && phoneLabel < orderLabel) {
      const phone = text.slice(0, orderLabel).replace(/\D/g, "");
      return phone.length === 4
        ? { phone, id: "ORD-" + joined.slice(4) }
        : { invalid: true };
    }
    if (
      phoneLabel >= 0 &&
      text.slice(0, phoneLabel).replace(/\D/g, "").length !== 3
    )
      return { invalid: true };
    let position = 0;
    const boundary = groups.some((g) => (position += g.length) === 3);
    if (boundary)
      return { id: "ORD-" + joined.slice(0, 3), phone: joined.slice(3) };
  }
  if (joined.length === 3 && !phoneOnly) return { id: "ORD-" + joined };
  if (joined.length === 4 && !explicit && (orderLabel < 0 || phoneLabel >= 0))
    return { phone: joined };
  return {
    invalid:
      Boolean(joined) ||
      explicit ||
      /\bord\b|order (id|number) (is )?[a-z]{2,}/.test(text),
  };
}
