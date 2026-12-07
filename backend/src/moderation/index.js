// The one entry point services use: blocklist first, then Gemini.
// To switch AI provider later (e.g. Groq), only gemini.js changes; this interface stays.
const { normalize } = require('./normalize');
const { findBlockedTerm } = require('./blocklist');
const gemini = require('./gemini');

const FALLBACK_BLOCK_REASON = 'هذا المحتوى غير مسموح على المنصة';

/**
 * @param {string} text
 * @param {'skill'|'bio'} kind
 * @returns {Promise<{ verdict: 'allow'|'block'|'review', reason: string|null, source: 'blocklist'|'ai'|null }>}
 *   source is null when nobody decided (Gemini missing or failed) → verdict 'review'.
 *   reason is shown to the user (Arabic first), only set for 'block'.
 */
async function moderate(text, kind) {
  const blocked = findBlockedTerm(text);
  if (blocked) return { verdict: 'block', reason: blocked.reason, source: 'blocklist' };

  const result = await gemini.classify(text, kind);
  if (!result) return { verdict: 'review', reason: null, source: null };

  return {
    verdict: result.verdict,
    reason: result.verdict === 'block' ? result.reasonAr || result.reason || FALLBACK_BLOCK_REASON : null,
    source: 'ai',
  };
}

module.exports = { moderate, normalize };
