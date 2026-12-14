/**
 * Foldhook - [placeholder] finder
 * Spots unfilled [brackets] left over from a template so the linter and editor can flag them.
 */

/**
 * Brackets people write on purpose are not template slots: a lone ALL-CAPS tag ("[HIRING]", "[UPDATE]")
 * or an editorial mark ("[sic]"). "[name]", "[Your result]" and "[YOUR NAME]" still count.
 */
export function isRealPlaceholder(bracketed = '') {
  const inner = bracketed.replace(/^\[|\]$/g, '').trim();
  if (/^sic$/i.test(inner)) return false;
  if (/^[\p{Lu}\d]{2,}$/u.test(inner) && /\p{Lu}/u.test(inner)) return false;
  return true;
}

/** Returns the [placeholder] ranges in a text. */
export function findPlaceholders(text = '') {
  const out = [];
  const re = /\[[^\]\n]{1,80}\]/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (isRealPlaceholder(m[0])) out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  return out;
}
