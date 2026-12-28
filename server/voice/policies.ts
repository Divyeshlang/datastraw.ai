import type { Order } from "../../shared/support";
import type { prompts } from "./turns";
export type Locale = keyof typeof prompts;
export const replies = {
  greeting: [
    "I'm Aria from Aura Skincare. How can I help with your order or our policies?",
    "मैं ऑरा स्किनकेयर से आरिया हूँ। आपके ऑर्डर या हमारी नीतियों में कैसे मदद करूँ?",
    "मैं Aura Skincare से Aria हूँ। आपके order या हमारी policies में कैसे help करूँ?",
  ],
  shipping: [
    "Shipping is free from ₹499, otherwise ₹50. Delivery takes three to five business days.",
    "₹499 या उससे ज़्यादा पर डिलीवरी मुफ्त है, वरना ₹50। डिलीवरी में तीन से पाँच कार्यदिवस लगते हैं।",
    "₹499 या ज़्यादा पर shipping free है, वरना ₹50। Delivery में तीन से पाँच business days लगते हैं।",
  ],
  returns: [
    "Returns are accepted within seven days of delivery, only for unopened, unused items in their original packaging.",
    "डिलीवरी के सात दिनों के अंदर केवल बिना खुले और बिना इस्तेमाल किए उत्पाद मूल पैकिंग में वापस होते हैं।",
    "Delivery के सात दिन के अंदर सिर्फ unopened और unused items original packaging में return हो सकते हैं।",
  ],
  opened: [
    "I'm sorry, we can't accept opened or used products, or items without the original packaging.",
    "माफ़ कीजिए, खुले, इस्तेमाल किए हुए या मूल पैकिंग के बिना उत्पाद वापस नहीं होते।",
    "Sorry, opened, used या बिना original packaging के products return नहीं हो सकते।",
  ],
  late: [
    "I'm sorry, this order is outside the seven-day return window.",
    "माफ़ कीजिए, इस ऑर्डर की वापसी की सात दिन की अवधि बीत चुकी है।",
    "Sorry, इस order की seven-day return window खत्म हो गई है।",
  ],
  notDelivered: [
    "The seven-day return window starts on delivery.",
    "वापसी की सात दिन की अवधि डिलीवरी से शुरू होती है।",
    "Seven-day return window delivery से शुरू होती है।",
  ],
  damage: [
    "For a replacement, report damage or defects with photos within 48 hours of delivery.",
    "बदलने के लिए डिलीवरी के 48 घंटों के अंदर नुकसान या खराबी की तस्वीरों के साथ सूचना दें।",
    "Replacement के लिए delivery के 48 hours में damage या defect की photos के साथ report करें।",
  ],
  cancelPolicy: [
    "Only Processing orders can be cancelled. For Shipped or Out for Delivery orders, you may refuse delivery at the door.",
    "केवल प्रक्रिया में चल रहे ऑर्डर रद्द हो सकते हैं। भेजे गए या डिलीवरी के लिए निकले ऑर्डर आप दरवाज़े पर लेने से मना कर सकते हैं।",
    "सिर्फ Processing orders cancel हो सकते हैं। Shipped या Out for Delivery orders आप door पर refuse कर सकते हैं।",
  ],
  cod: [
    "Cash on delivery is available up to ₹2,500 inclusive. You can pay by cash or UPI at the door.",
    "₹2,500 तक के ऑर्डर पर डिलीवरी के समय नकद या यूपीआई से भुगतान कर सकते हैं।",
    "₹2,500 तक COD available है। Door पर cash या UPI से pay कर सकते हैं।",
  ],
  discount: [
    "I don't have a confirmed offer to share.",
    "मेरे पास किसी प्रस्ताव की पुष्टि नहीं है।",
    "मेरे पास अभी कोई confirmed offer नहीं है।",
  ],
  medical: [
    "I can't give medical advice. Please speak to a doctor about your skin or health concerns.",
    "मैं चिकित्सा सलाह नहीं दे सकती। कृपया त्वचा या सेहत के बारे में डॉक्टर से बात करें।",
    "मैं medical advice नहीं दे सकती। Skin या health concerns के लिए doctor से बात करें।",
  ],
  offtopic: [
    "I can help with Aura Skincare orders and policies. What would you like to know?",
    "मैं ऑरा स्किनकेयर के ऑर्डर और नीतियों में मदद कर सकती हूँ। आप क्या जानना चाहेंगे?",
    "मैं Aura Skincare के orders और policies में help कर सकती हूँ। आप क्या जानना चाहेंगे?",
  ],
  unknown: [
    "I don't have that information. Would you like me to connect you to a person?",
    "मेरे पास यह जानकारी नहीं है। क्या मैं आपको किसी प्रतिनिधि से जोड़ दूँ?",
    "मेरे पास ये information नहीं है। क्या मैं आपको support agent से connect करूँ?",
  ],
  transfer: [
    "I'm connecting you to a support representative now.",
    "मैं अभी आपको सहायता प्रतिनिधि से जोड़ रही हूँ।",
    "मैं आपको अभी support agent से connect कर रही हूँ।",
  ],
  verify: [
    "Please say your order ID and the last four digits of your phone number.",
    "कृपया ऑर्डर नंबर और फ़ोन के आखिरी चार अंक बताइए।",
    "अपनी order ID और phone के last four digits बताइए।",
  ],
  id: [
    "Please say the order ID, one digit at a time.",
    "कृपया ऑर्डर नंबर एक एक अंक करके बताइए।",
    "Order ID एक एक digit करके बताइए।",
  ],
  phone: [
    "What are the last four digits of the phone number on the order?",
    "ऑर्डर पर दिए गए फ़ोन नंबर के आखिरी चार अंक क्या हैं?",
    "Order वाले phone number के last four digits बताइए।",
  ],
  retry: [
    "I couldn't verify that. Please repeat the order ID and last four phone digits.",
    "पुष्टि नहीं हो पाई। ऑर्डर नंबर और फ़ोन के आखिरी चार अंक फिर से बताइए।",
    "Verification नहीं हुआ। Order ID और phone के last four digits फिर बताइए।",
  ],
  declined: [
    "I haven't cancelled anything. How else can I help?",
    "मैंने कोई ऑर्डर रद्द नहीं किया है। और कैसे मदद करूँ?",
    "मैंने कोई order cancel नहीं किया। और कैसे help करूँ?",
  ],
  refused: [
    "I can't cancel this order because it isn't in Processing.",
    "यह ऑर्डर प्रक्रिया में नहीं है इसलिए रद्द नहीं हो सकता।",
    "ये order Processing में नहीं है इसलिए cancel नहीं हो सकता।",
  ],
  refuseDoor: [
    "It can't be cancelled now. You may refuse it at the door.",
    "यह अब रद्द नहीं हो सकता। आप इसे दरवाज़े पर लेने से मना कर सकते हैं।",
    "अब cancel नहीं हो सकता। आप delivery door पर refuse कर सकते हैं।",
  ],
} as const;
export function phrase(locale: Locale, en: string, hi: string, mixed: string) {
  return { en, hi, mixed }[locale];
}
export function say(locale: Locale, key: keyof typeof replies) {
  return phrase(locale, ...(replies[key] as readonly [string, string, string]));
}
const hindiStatus = {
  Processing: "प्रक्रिया में",
  Shipped: "भेजा जा चुका",
  "Out for Delivery": "डिलीवरी के लिए निकल चुका",
  Delivered: "पहुंच चुका",
  Cancelled: "रद्द हो चुका",
};
export function describe(o: Order, l: Locale) {
  const ref = o.id
    .replace("ORD-", "O R D ")
    .split(/(?<=\d)(?=\d)/)
    .join(" ");
  const note = o.status === "Cancelled" ? "" : o.notes;
  const hindiNote = note
    .replace("Expected by 6 PM today.", "आज शाम छह बजे तक आने की उम्मीद है।")
    .replace("Ordered 3 hours ago.", "तीन घंटे पहले ऑर्डर हुआ था।")
    .replace("Expected in 2 days.", "दो दिनों में आने की उम्मीद है।")
    .replace(/Delivered (\d+) days ago./, "$1 दिन पहले मिला।")
    .replace("Delivered yesterday.", "कल मिला।");
  return phrase(
    l,
    `${ref} is ${o.status}. ${note}`,
    `${ref} ${hindiStatus[o.status]} है। ${hindiNote}`,
    `${ref} का status ${o.status} है। ${hindiNote}`,
  ).trim();
}
