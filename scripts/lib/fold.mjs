// fold.mjs — the display fold and the emoji rule (SPEC 13.2, 16.5). No imports and no I/O, so the runtime's client
// bundle can run the same fold at render (layer 3) that the wire guard runs on the server (layer 2). text.mjs re-exports
// both functions; every other engine module keeps importing them from there.
//
//   displayFold(text, folds)  the language's style folds, then whitespace collapse and no space before , . ? ; :
//                             A no-break space (U+00A0) or narrow no-break space (U+202F) is kept as written: French
//                             puts one before ? ! : ; and inside guillemets and numbers (SPEC 13.6). Only ordinary
//                             spaces are collapsed and removed before punctuation.
//   stripEmoji(text)          removes emoji (the `emoji: strip` rule)

export function displayFold(text, folds = []) {
  let s = String(text);
  for (const f of folds) for (const find of f.find) s = s.split(find).join(f.replace);
  return s.replace(/[^\S\r\n\u00A0\u202F]+/g, ' ').replace(/ +([,.?;:])/g, '$1');
}

export function stripEmoji(text) {
  return String(text).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '');
}
