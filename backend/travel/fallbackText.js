// Plain, non-LLM fallback strings — used only when the LLM call itself fails,
// so the assistant can still degrade gracefully instead of showing a stack trace.
const TEXT = {
  empty_input: {
    en: 'I didn\'t catch that. Could you say or type your travel question again?',
    hi: 'मुझे समझ नहीं आया। कृपया अपना सवाल फिर से बताएं।',
    bn: 'বুঝতে পারিনি। আপনার প্রশ্নটি আবার বলুন বা লিখুন।',
    ne: 'मैले बुझिन। कृपया आफ्नो प्रश्न फेरि भन्नुहोस्।',
  },
  generic_error: {
    en: 'Something went wrong. Please try again.',
    hi: 'कुछ गड़बड़ हो गई। कृपया फिर से प्रयास करें।',
    bn: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    ne: 'केही समस्या भयो। कृपया फेरि प्रयास गर्नुहोस्।',
  },
  weather_failed: {
    en: 'I couldn\'t retrieve the weather information right now. Please try again.',
    hi: 'मैं अभी मौसम की जानकारी प्राप्त नहीं कर सका। कृपया फिर से प्रयास करें।',
    bn: 'আমি এখন আবহাওয়ার তথ্য আনতে পারিনি। আবার চেষ্টা করুন।',
    ne: 'म अहिले मौसमको जानकारी ल्याउन सकिन। कृपया फेरि प्रयास गर्नुहोस्।',
  },
  route_failed: {
    en: 'I couldn\'t calculate the route right now. Please try again.',
    hi: 'मैं अभी रास्ता नहीं निकाल सका। कृपया फिर से प्रयास करें।',
    bn: 'আমি এখন রুট হিসাব করতে পারিনি। আবার চেষ্টা করুন।',
    ne: 'म अहिले मार्ग गणना गर्न सकिन। कृपया फेरि प्रयास गर्नुहोस्।',
  },
  location_not_found: {
    en: 'I couldn\'t find that place. Could you check the spelling or try a nearby city?',
    hi: 'मुझे वह जगह नहीं मिली। कृपया वर्तनी जांचें या पास के किसी शहर का नाम बताएं।',
    bn: 'আমি জায়গাটি খুঁজে পাইনি। বানান দেখুন বা কাছের কোনো শহরের নাম বলুন।',
    ne: 'मैले त्यो ठाउँ फेला पारिन। हिज्जे जाँच गर्नुहोस् वा नजिकैको सहर भन्नुहोस्।',
  },
  weather_unavailable_date: {
    en: 'A reliable day-specific forecast is not available yet for that date.',
    hi: 'उस तारीख के लिए अभी भरोसेमंद मौसम पूर्वानुमान उपलब्ध नहीं है।',
    bn: 'ওই তারিখের জন্য এখনও নির্ভরযোগ্য আবহাওয়ার পূর্বাভাস পাওয়া যাচ্ছে না।',
    ne: 'त्यो मितिको लागि भरपर्दो मौसम पूर्वानुमान अहिले उपलब्ध छैन।',
  },
  ask_origin: {
    en: 'Where are you travelling from?',
    hi: 'आप कहाँ से यात्रा शुरू कर रहे हैं?',
    bn: 'আপনি কোথা থেকে যাত্রা শুরু করছেন?',
    ne: 'तपाईं कहाँबाट यात्रा सुरु गर्दै हुनुहुन्छ?',
  },
  ask_destination: {
    en: 'Which destination are you travelling to?',
    hi: 'आप किस जगह जाना चाहते हैं?',
    bn: 'আপনি কোথায় যেতে চান?',
    ne: 'तपाईं कहाँ जान चाहनुहुन्छ?',
  },
  ask_date: {
    en: 'What date are you travelling?',
    hi: 'आप किस तारीख को यात्रा कर रहे हैं?',
    bn: 'আপনি কোন তারিখে যাত্রা করছেন?',
    ne: 'तपाईं कुन मितिमा यात्रा गर्दै हुनुहुन्छ?',
  },
  service_unavailable: {
    en: 'The travel assistant is temporarily unavailable. Please try again shortly.',
    hi: 'ट्रैवल असिस्टेंट अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद प्रयास करें।',
    bn: 'ট্রাভেল অ্যাসিস্ট্যান্ট এই মুহূর্তে উপলব্ধ নেই। একটু পরে চেষ্টা করুন।',
    ne: 'ट्राभल सहायक अहिले उपलब्ध छैन। कृपया केही बेरमा प्रयास गर्नुहोस्।',
  },
}

function fallbackText(key, language = 'en') {
  const entry = TEXT[key] || TEXT.generic_error
  return entry[language] || entry.en
}

module.exports = { fallbackText }
