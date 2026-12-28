import { guidance, type Settings } from "../../shared/settings";
import type { SupportEvent } from "../../shared/support";
import { phrase, say, type Locale } from "./policies";

export function selectedLanguage(s: Settings, detected: Locale): Locale {
  return (
    {
      "Auto-detect": detected,
      English: "en",
      Hindi: "hi",
      Hinglish: "mixed",
    } as const
  )[s.language];
}
export function greeting(l: Locale, s: Settings) {
  const hello = {
    Friendly: phrase(
      l,
      "Hi, I'm Aria from Aura Skincare.",
      "नमस्ते, मैं ऑरा स्किनकेयर से आरिया हूँ।",
      "Hi, मैं Aura Skincare से Aria हूँ।",
    ),
    Formal: phrase(
      l,
      "Welcome to Aura Skincare. My name is Aria.",
      "ऑरा स्किनकेयर में आपका स्वागत है। मेरा नाम आरिया है।",
      "Aura Skincare में आपका स्वागत है। मेरा नाम Aria है।",
    ),
    Empathetic: phrase(
      l,
      "Hi, I'm Aria from Aura Skincare. I'm here to listen.",
      "नमस्ते, मैं ऑरा स्किनकेयर से आरिया हूँ। मैं आपकी बात सुनने के लिए यहाँ हूँ।",
      "Hi, मैं Aura Skincare से Aria हूँ। मैं आपकी बात सुनने के लिए यहाँ हूँ।",
    ),
  }[s.tone];
  return (
    hello +
    " " +
    (s.length === "Detailed"
      ? phrase(
          l,
          "How can I help with an order, delivery or return today?",
          "आपके ऑर्डर, डिलीवरी या वापसी में कैसे मदद करूँ?",
          "आपके order, delivery या return में कैसे help करूँ?",
        )
      : phrase(
          l,
          "How can I help you today?",
          "मैं आपकी क्या मदद करूँ?",
          "मैं आपकी कैसे help करूँ?",
        ))
  );
}
export function styleReply(
  text: string,
  event: SupportEvent | undefined,
  l: Locale,
  s: Settings,
) {
  const p = (en: string, hi: string, mixed: string) => phrase(l, en, hi, mixed);
  const is = (key: Parameters<typeof say>[1]) => text === say(l, key);
  const guide = guidance(s.instructions);
  const order = event?.type === "order" ? event.order : undefined;
  const question =
    !!order && order.status === "Processing" && text.includes("?");
  const sensitive =
    event?.type === "handoff" ||
    question ||
    is("unknown") ||
    is("medical") ||
    is("opened") ||
    is("declined") ||
    event?.type === "clearOrder";
  const deal = guide.offer;
  const shipping = is("shipping"),
    cod = is("cod");
  const offer = deal
    ? p(
        `There's ${deal.percent}% off orders ${deal.inclusive ? "of at least" : "above"} ₹${deal.amount}.`,
        `₹${deal.amount} ${deal.inclusive ? "या अधिक" : "से अधिक"} के ऑर्डर पर ${deal.percent} प्रतिशत छूट है।`,
        `₹${deal.amount} ${deal.inclusive ? "या ज़्यादा" : "से ज़्यादा"} के orders पर ${deal.percent}% off है।`,
      )
    : "";
  if (offer && is("discount")) text = offer;
  else if (
    offer &&
    !sensitive &&
    (is("shipping") || is("greeting") || is("cod"))
  )
    text += " " + offer;
  let extra = "";
  if (s.length === "Detailed") {
    if (order && !question)
      extra = p(
        `The item is ${order.item}, valued at ₹${order.value}. Payment method: ${order.payment}.`,
        `उत्पाद ${order.item} का मूल्य ₹${order.value} है। भुगतान का तरीका ${order.payment} है।`,
        `आपका item ${order.item}, ₹${order.value} का है। Payment method ${order.payment} है।`,
      );
    else if (shipping)
      extra = p(
        "For example, an order of ₹499 qualifies for free shipping.",
        "उदाहरण के लिए, ₹499 के ऑर्डर पर डिलीवरी मुफ्त है।",
        "Example के लिए ₹499 के order पर shipping free है।",
      );
    else if (cod)
      extra = p(
        "Above ₹2,500, cash on delivery is unavailable.",
        "₹2,500 से ज़्यादा पर यह सुविधा नहीं है।",
        "₹2,500 से ऊपर COD available नहीं है।",
      );
    else if (is("returns"))
      extra = p(
        "Please check that the packaging is still sealed.",
        "कृपया जाँच लें कि पैकिंग अभी बंद है।",
        "Please check करें कि packaging अभी sealed है।",
      );
    else if (is("opened")) extra = say(l, "returns");
    else if (is("verify") || is("phone") || is("id") || is("retry"))
      extra = p(
        "I need both to protect your order details.",
        "आपकी जानकारी सुरक्षित रखने के लिए दोनों ज़रूरी हैं।",
        "Order details की सुरक्षा के लिए दोनों ज़रूरी हैं।",
      );
    else if (!sensitive && !text.includes("?"))
      extra = p(
        "Would you like help with anything else?",
        "क्या मैं कुछ और मदद करूँ?",
        "क्या मैं और help करूँ?",
      );
  }
  const first = guide.name && order ? order.customer.split(" ")[0] + "," : "";
  const thanks = p("Thank you.", "धन्यवाद।", "Thank you.");
  let prefix =
    s.tone === "Formal"
      ? p(
          "Thank you for your enquiry.",
          "आपके प्रश्न के लिए धन्यवाद।",
          "आपकी enquiry के लिए धन्यवाद।",
        )
      : s.tone === "Empathetic"
        ? p(
            "I understand. I'm here to help.",
            "मैं समझती हूँ। मैं आपकी मदद के लिए यहाँ हूँ।",
            "मैं समझती हूँ। मैं आपकी help के लिए यहाँ हूँ।",
          )
        : guide.thank
          ? thanks
          : "";
  // Use the question to choose the wording, without editing any policy facts.
  if (s.tone !== "Friendly") {
    const formal = s.tone === "Formal";
    if (shipping || cod)
      prefix = formal
        ? shipping
          ? p(
              "Our shipping terms are as follows.",
              "हमारी डिलीवरी की शर्तें इस प्रकार हैं।",
              "हमारी shipping terms इस प्रकार हैं।",
            )
          : p(
              "Regarding payment on delivery,",
              "डिलीवरी पर भुगतान के संबंध में,",
              "Delivery पर payment के बारे में,",
            )
        : p(
            "I know it helps to plan ahead.",
            "मैं समझती हूँ कि पहले से जानकारी होना ज़रूरी है।",
            "मैं समझती हूँ, पहले से plan करना ज़रूरी है।",
          );
    else if (event?.type === "clearOrder")
      prefix = formal
        ? p("For verification,", "सत्यापन के लिए,", "Verification के लिए,")
        : p(
            "Let's check that together.",
            "चलिए, मिलकर जाँचते हैं।",
            "चलिए, साथ में check करते हैं।",
          );
    else if (order)
      prefix = formal
        ? p(
            "I've verified your order.",
            "आपके ऑर्डर की पुष्टि हो गई है।",
            "आपका order verify हो गया है।",
          )
        : p(
            "Thanks for your patience.",
            "इंतज़ार के लिए धन्यवाद।",
            "Wait करने के लिए धन्यवाद।",
          );
  }
  const more =
    guide.help && !sensitive && !extra && !text.includes("?")
      ? p(
          "Can I help with anything else?",
          "क्या मैं और मदद करूँ?",
          "क्या मैं और help करूँ?",
        )
      : "";
  return [
    first,
    prefix,
    guide.thank && !/thank|धन्यवाद/i.test(prefix) ? thanks : "",
    text,
    extra,
    more,
  ]
    .filter(Boolean)
    .join(" ");
}
