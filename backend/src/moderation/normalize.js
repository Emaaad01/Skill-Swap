// Text normalization (design doc 9.1). Used for skills.name_normalized (the UNIQUE key that makes
// "Node.js", "node js " and "NODE.JS" the same skill) and for blocklist matching.
//
// IMPORTANT for seed.sql: name_normalized must be exactly normalize(name). Check a value with:
//   node -e "console.log(require('./src/moderation/normalize').normalize('Node.js'))"

const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g; // Arabic diacritics
const TATWEEL = /ـ/g; // ـ  (stretching character)

function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(TASHKEEL, '')
    .replace(TATWEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    // Remove punctuation and symbols, but keep + and # so "C", "C++" and "C#" stay different skills.
    .replace(/[^\p{L}\p{N}\s+#]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { normalize };
