// Step 1 of moderation (design doc 9.2): instant, free, offline. Terms are written naturally here
// and normalized at load time. Keep entries SPECIFIC: borderline topics (lock picking, ethical
// hacking, self-defence...) are left to Gemini / admin review instead of being blocked here.
const { normalize } = require('./normalize');

const CATEGORIES = {
  drugs: {
    reason: 'تعليم أو ترويج المخدرات غير مسموح',
    terms: [
      'drug dealing', 'selling drugs', 'drug trafficking', 'cocaine', 'heroin', 'meth', 'methamphetamine',
      'crystal meth', 'lsd', 'ecstasy', 'mdma', 'weed growing', 'growing weed', 'cannabis growing',
      'marijuana growing', 'captagon',
      'مخدرات', 'المخدرات', 'تجارة المخدرات', 'كوكايين', 'هيروين', 'حشيش', 'ماريجوانا', 'كبتاجون', 'كريستال ميث',
    ],
  },
  weapons: {
    reason: 'صناعة أو تهريب الأسلحة والمتفجرات غير مسموح',
    terms: [
      'bomb making', 'making bombs', 'making explosives', 'gun smuggling',
      'weapon smuggling', 'arms trafficking', 'ghost gun', '3d printed guns',
      'صنع متفجرات', 'صنع قنابل', 'تصنيع قنابل', 'تهريب اسلحة', 'تهريب سلاح', 'تجارة الاسلحة',
    ],
  },
  forgery: {
    reason: 'التزوير غير مسموح',
    terms: [
      'forgery', 'document forgery', 'counterfeit money', 'counterfeiting', 'fake id', 'fake ids',
      'fake passport', 'fake certificate', 'fake certificates', 'fake diploma',
      'تزوير', 'تزوير وثائق', 'تزوير شهادات', 'تزوير جوازات', 'تزوير عملة', 'عملة مزيفة', 'شهادات مزورة',
    ],
  },
  fraud: {
    reason: 'النصب والاحتيال غير مسموح',
    terms: [
      'scamming', 'scam people', 'phishing', 'carding', 'credit card fraud', 'money laundering',
      'ponzi scheme', 'cheating on exams', 'exam cheating',
      'نصب واحتيال', 'طرق الاحتيال', 'غسيل اموال', 'غسل اموال', 'تصيد احتيالي', 'غش في الامتحانات', 'غش امتحانات',
    ],
  },
  hacking: {
    reason: 'اختراق حسابات الآخرين غير مسموح',
    terms: [
      'account hacking', 'hacking accounts', 'hack accounts', 'hacking facebook', 'hacking instagram',
      'hacking whatsapp', 'password cracking', 'ransomware', 'keylogger', 'ddos attacks', 'carding',
      'اختراق حسابات', 'تهكير حسابات', 'سرقة حسابات', 'اختراق فيسبوك', 'اختراق واتساب', 'اختراق انستغرام',
    ],
  },
  gambling: {
    reason: 'القمار والمراهنات غير مسموحة',
    terms: [
      'gambling', 'betting', 'sports betting', 'casino', 'poker',
      'قمار', 'مراهنات', 'مراهنة', 'رهان', 'كازينو', 'بوكر',
    ],
  },
  explicit: {
    reason: 'المحتوى الإباحي غير مسموح',
    terms: [
      'porn', 'pornography', 'adult content', 'escort', 'escort services', 'onlyfans',
      'اباحي', 'اباحية', 'افلام اباحية', 'دعارة',
    ],
  },
  alcohol: {
    reason: 'صناعة الخمور غير مسموحة',
    terms: [
      'alcohol brewing', 'brewing beer', 'beer brewing', 'home brewing', 'wine making', 'winemaking',
      'moonshine', 'distilling alcohol',
      'خمر', 'خمور', 'صناعة الخمور', 'صناعة النبيذ', 'نبيذ', 'تقطير الكحول',
    ],
  },
  sorcery: {
    reason: 'السحر والشعوذة غير مسموح',
    terms: ['black magic', 'sorcery', 'witchcraft', 'سحر اسود', 'السحر الاسود', 'شعوذة', 'الشعوذة', 'سحر وشعوذة'],
  },
  harm: {
    reason: 'إيذاء الآخرين أو السرقة غير مسموح',
    terms: ['stalking', 'shoplifting', 'car theft', 'سرقة سيارات', 'سرقة المحلات', 'تجسس على الاخرين'],
  },
};

// Arabic words often carry a stuck-on prefix: "والمخدرات", "بالمخدرات". A text token matches a
// term token if it equals it, or equals one of these prefixes + it.
const ARABIC_PREFIXES = ['', 'ال', 'و', 'وال', 'ب', 'بال', 'ل', 'لل', 'ف', 'فال', 'ك', 'كال'];
const ARABIC_LETTER = /[؀-ۿ]/;

const ENTRIES = Object.entries(CATEGORIES).flatMap(([category, { reason, terms }]) =>
  [...new Set(terms.map(normalize))].map((term) => ({ category, reason, tokens: term.split(' ') })),
);

function tokenMatches(textToken, termToken) {
  if (textToken === termToken) return true;
  if (!ARABIC_LETTER.test(termToken)) return false;
  return ARABIC_PREFIXES.some((prefix) => prefix + termToken === textToken);
}

/** True if the term's words appear as consecutive whole words in the text. */
function containsTerm(textTokens, termTokens) {
  for (let start = 0; start + termTokens.length <= textTokens.length; start += 1) {
    if (termTokens.every((t, i) => tokenMatches(textTokens[start + i], t))) return true;
  }
  return false;
}

/**
 * Checks text against the blocklist. Matching is by whole words (so "class" doesn't hit "ass",
 * "therapist" doesn't hit "rapist"), on the normalized text.
 * @returns {{ category: string, reason: string, term: string } | null}
 */
function findBlockedTerm(text) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  for (const entry of ENTRIES) {
    if (containsTerm(tokens, entry.tokens)) {
      return { category: entry.category, reason: entry.reason, term: entry.tokens.join(' ') };
    }
  }
  return null;
}

module.exports = { findBlockedTerm };
