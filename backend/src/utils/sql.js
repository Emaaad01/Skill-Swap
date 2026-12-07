// Small SQL helpers.

/** Escapes %, _ and \ so user text is matched literally inside LIKE '%...%'. */
function escapeLike(text) {
  return String(text).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

module.exports = { escapeLike };
