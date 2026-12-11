// foreign.mjs — D-314: a deterministic check that a message is written in a language the lock does not have.
//   foreignLanguage(text, lockLanguages) -> a language code ('fr', 'de', 'es', 'it', 'pt', 'nl') or null
// It counts distinct common function words of each language the lock does not list. A message counts as written in one
// when at least two of that language's words occur and the message has at least three words. The lists leave out words
// that are also ordinary Romanian or English words (for example "la", "de", "el", "una", "come", "pour", "met", "die",
// "was", "non", "las", "hay", "dove"), so a Romanian or English sentence does not trip it. A lock with `language.unsupported` answers such a
// message with that line (recognise.mjs); without it nothing changes.
const WORDS = Object.freeze({
  fr: ['je', 'vous', 'nous', 'est', 'une', 'dans', 'avec', 'qui', 'sont', 'être', 'mais', 'où', 'comment', 'combien', 'pourquoi', 'quand', 'cette', 'votre', 'notre', 'très', 'merci', 'bonjour', 'peut', 'quel', 'quelle', "c'est", "j'ai", "qu'est", 'suis', 'veux', 'puis'],
  de: ['ich', 'ist', 'nicht', 'und', 'der', 'das', 'ein', 'eine', 'mit', 'für', 'auf', 'wie', 'wer', 'wann', 'warum', 'kann', 'sind', 'mein', 'wir', 'auch', 'oder', 'aber', 'bitte', 'danke', 'dem', 'möchte', 'gibt', 'werden'],
  es: ['está', 'estoy', 'por', 'para', 'con', 'pero', 'muy', 'qué', 'cómo', 'cuánto', 'cuándo', 'dónde', 'quién', 'hola', 'gracias', 'también', 'puedo', 'los', 'soy', 'quiero', 'del'],
  it: ['che', 'è', 'sono', 'quanto', 'quando', 'perché', 'ciao', 'grazie', 'anche', 'molto', 'posso', 'della', 'nel', 'gli', 'voglio', 'questo', 'questa'],
  pt: ['não', 'você', 'olá', 'obrigado', 'obrigada', 'também', 'muito', 'posso', 'com', 'uma', 'onde', 'quero', 'isso', 'esta', 'qual'],
  nl: ['het', 'een', 'ik', 'niet', 'wat', 'wanneer', 'waarom', 'zijn', 'mijn', 'jij', 'voor', 'ook', 'maar', 'dank', 'graag', 'kunnen', 'wil'],
});

const SETS = Object.freeze(Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new Set(v)])));

export function foreignLanguage(text, lockLanguages = []) {
  const words = String(text ?? '').toLowerCase().normalize('NFC').match(/[\p{L}']+/gu) ?? [];
  if (words.length < 3) return null;
  const seen = new Set(words);
  let best = null;
  let bestHits = 1;
  for (const [code, set] of Object.entries(SETS)) {
    if (lockLanguages.includes(code)) continue;
    let hits = 0;
    for (const w of seen) if (set.has(w)) hits++;
    if (hits > bestHits) { best = code; bestHits = hits; }
  }
  return best;
}

export const UNSUPPORTED_KEY = 'language.unsupported';
