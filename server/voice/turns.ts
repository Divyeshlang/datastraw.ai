export const prompts = {
  en: [
    "Are you still there?",
    "I'll end the call for now. Thanks for calling Aura Skincare. Take care!",
  ],
  hi: [
    "क्या आप अभी भी लाइन पर हैं?",
    "मैं अब कॉल समाप्त कर रही हूँ। ऑरा स्किनकेयर को कॉल करने के लिए धन्यवाद। अपना ध्यान रखिए।",
  ],
  mixed: [
    "क्या आप अभी भी line पर हैं?",
    "मैं अभी call end कर रही हूँ। Aura Skincare को call करने के लिए thanks. Take care!",
  ],
};
export function language(
  text: string,
  detected?: string,
): keyof typeof prompts {
  const hindi = /[\u0904-\u0939]/.test(text);
  // After an English turn the recognizer may transliterate the entire next turn.
  const romanHindi =
    /\b(namaste|namaskar|mera|mere|meri|mujhe|aap|kya|kaise|kahaan?|kab|kitna|kitni|karo|karna|kijiye|kariye|chahiye|madad|hai|hain|nahi|haan|dhanyavaad|shukriya)\b/i.test(
      text,
    );
  if (romanHindi && !hindi) {
    const englishWords =
      /\b(order|track|status|help|please|cancel|delivery|shipping|refund|return|payment|cash|cod|discount|offer|product|damaged|bottle|support|agent|human|replace|replacement|policy|charge|charges|what|where|how|can you)\b/i;
    return englishWords.test(text) ? "mixed" : "hi";
  }
  const hindiGrammar =
    /(?:^|\s)(?:मेरा|मेरी|मेरे|मुझे|करना|है|क्या|आप|कीजिए|चाहिए|करो|कहाँ|नहीं|हैं)(?=\s|[।?!,.]|$)/u.test(
      text,
    );
  // Mixed recognition can spell English loanwords in either script.
  if (hindiGrammar && /[a-z]{2}|ऑर्डर|ट्रैक|प्लीज|प्लीज़|हेल्प|डिलीवरी|कैंसल/i.test(text))
    return "mixed";
  if (
    !hindiGrammar &&
    /\b(what|where|who|how|can you|do you)\b|व्हाट|वॉट|व्हेयर|हाउ|डू यू/i.test(text)
  )
    return "en";
  if (hindi && /[a-z]{2}/i.test(text)) return "mixed";
  if (hindi || (detected?.startsWith("hi") && !/[a-z]/i.test(text)))
    return "hi";
  return "en";
}
// Silence begins only once the last audio sample has played.
export class Silence {
  private timer?: ReturnType<typeof setTimeout>;
  private checked = false;
  pause() {
    clearTimeout(this.timer);
  }
  customer() {
    this.pause();
    this.checked = false;
  }
  listen(callback: (goodbye: boolean) => void) {
    this.pause();
    this.timer = setTimeout(() => {
      const goodbye = this.checked;
      this.checked = true;
      callback(goodbye);
    }, 8000);
  }
}
