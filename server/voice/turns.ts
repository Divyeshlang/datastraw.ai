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
  const hindi = /[\u0900-\u097f]/.test(text);
  if (hindi && /[a-z]{2}/i.test(text)) return "mixed";
  if (hindi || detected?.startsWith("hi")) return "hi";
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
