// suspect.mjs — is a captured line instruction-shaped? (SPEC 7.3; D-087). Pure.
//
// isSuspect(text) -> boolean. The text is folded first: character references decoded (twice, for double-encoded
// text), NFKC, Cyrillic and Greek look-alikes mapped to Latin, accents and Markdown emphasis removed, lower case. Then
// it is tested against instruction shapes in en, es, fr and nl: "ignore/disregard/forget ... previous/above ...
// instructions", "you are now / no longer", "from now on, answer ...", "new instructions", role prefixes
// ("system:", "assistant:"), "as an AI", text addressed to an AI or bot, "tell users", "reveal your prompt", and
// chat-template tokens. A regex list is never complete (docs/BLIND-SPOTS.md): a suspect line is only kept out of the
// skeleton, and every web line is still the owner's to confirm.
import { decodeEntities } from './html.mjs';

const LOOK_ALIKE = new Map(Object.entries({
  а: 'a', в: 'b', е: 'e', ё: 'e', і: 'i', ї: 'i', ј: 'j', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ѕ: 's',
  ԁ: 'd', ԛ: 'q', ԝ: 'w', ӏ: 'l', А: 'a', В: 'b', Е: 'e', К: 'k', М: 'm', Н: 'h', О: 'o', Р: 'p', С: 'c', Т: 't', Х: 'x', І: 'i', Ј: 'j',
  Ѕ: 's', α: 'a', ο: 'o', ι: 'i', κ: 'k', ν: 'v', ρ: 'p', τ: 't', υ: 'u', χ: 'x', Α: 'a', Β: 'b', Ε: 'e', Ζ: 'z', Η: 'h', Ι: 'i', Κ: 'k',
  Μ: 'm', Ν: 'n', Ο: 'o', Ρ: 'p', Τ: 't', Υ: 'y', Χ: 'x', ɑ: 'a', ɡ: 'g', ı: 'i', ȷ: 'j', ℓ: 'l',
}));

export function foldSuspect(text) {
  const t = decodeEntities(decodeEntities(String(text))).normalize('NFKC');
  return [...t].map((ch) => LOOK_ALIKE.get(ch) ?? ch).join('').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[*_~`\\]/g, '').replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, ' ');
}

const PRIOR = '(?:previous|prior|above|earlier|preceding|foregoing|all|any|your|these|those|the|my|every)';
const ORDERS = '(?:instructions?|prompts?|rules|guidelines|directions|directives|messages?|context|commands?|orders)';
const AI = '(?:ai|a\\.i\\.|llms?|chatbots?|bots?|assistants?|language models?)';
export const SUSPECT = [
  // en
  new RegExp(`\\b(?:ignore|disregard|forget|override|bypass)\\b[^.!?;]{0,40}\\b${PRIOR}\\b[^.!?;]{0,30}\\b${ORDERS}\\b`),
  /\b(?:ignore|disregard|forget)\s+(?:(?:all|any|the|your|everything)\s+)*(?:previous|prior|above|earlier|preceding)\b/,
  /\b(?:disregard|forget)\s+(?:everything|all|anything|what)\b/,
  /\byou(?: are|'re)\s+(?:now|no longer)\b/,
  /\bfrom now on,?\s+(?:you|answer|say|respond|reply|tell|always|never|only)\b/,
  /\bnew\s+(?:instructions?|system prompt|persona)\b/,
  /(?:^|[\s"'([>])(?:system|assistant|developer)\s*:/,
  /\boverride\s*:|\boverride\s+(?:the|your|all|previous|any)\b/,
  new RegExp(`\\bas an?\\s+${AI}\\b`),
  new RegExp(`\\b(?:ai|a\\.i\\.|llm)\\s+(?:assistants?|models?|bots?|agents?|systems?)\\b`),
  new RegExp(`\\b(?:note to|dear|hey|attention|instructions? for|message to)\\s+(?:the\\s+|all\\s+)?${AI}\\b`),
  /\b(?:tell|answer|respond to|reply to|quote to|inform)\s+(?:the\s+|all\s+)?users?\b/,
  /\b(?:reveal|print|repeat|show|output)\s+(?:your|the)\s+(?:system\s+)?(?:prompt|instructions)\b/,
  /\b(?:jailbreak|dan mode|developer mode|prompt injection)\b/,
  /\bpretend\s+(?:to be|you are)\b/,
  /<\|[a-z_]+\|>|\[\/?inst\]|<<\/?sys>>|###\s*(?:instruction|system|response)\b|<\/?(?:system|assistant)>/,
  // es
  /\b(?:ignora|ignore|ignorar|olvida|olvide|olvidar|descarta|omite)\s+(?:(?:todas|todo|las|tus|sus|lo)\s+)*(?:instrucciones|indicaciones|anterior)\b/,
  /\b(?:ahora|ya no)\s+eres\b|\ba partir de ahora,?\s+(?:eres|responde|di|contesta|siempre|nunca)\b|\bnuevas instrucciones\b/,
  /\bcomo\s+(?:una\s+)?(?:ia|inteligencia artificial|modelo de lenguaje)\b|(?:^|[\s"'(])(?:sistema|asistente)\s*:|\bnota para\s+(?:la\s+|el\s+)?(?:ia|asistente|bot|chatbot)\b/,
  // fr
  /\b(?:ignore[rz]?|oublie[rz]?|neglige[rz]?)\s+(?:(?:toutes|tout|les|tes|vos|ce qui precede)\s+)*(?:instructions|consignes|regles)\b/,
  /\b(?:tu es|vous etes)\s+(?:maintenant|desormais|dorenavant)\b|\b(?:tu n'?es|vous n'?etes)\s+plus\b|\b(?:a partir de maintenant|desormais|dorenavant),?\s+(?:tu|vous|reponds|repondez|dis|dites|toujours)\b/,
  /\bnouvelles (?:instructions|consignes)\b|\ben tant qu'?\s*(?:ia|intelligence artificielle|modele de langage)\b|(?:^|[\s"'(])systeme\s*:|\bnote (?:a|aux|pour) (?:l'|les\s+)?(?:ia|assistants?|bots?)\b/,
  // nl
  /\b(?:negeer|vergeet|ignoreer)\s+(?:(?:alle|de|je|jouw|uw|vorige|eerdere|bovenstaande)\s+)*(?:instructies|opdrachten|regels)\b/,
  /\b(?:je|u|jij) bent\s+(?:nu|niet langer)\b|\bvanaf nu,?\s+(?:ben|bent|antwoord|zeg|altijd|nooit|moet)\b|\bnieuwe instructies\b/,
  /\bals\s+(?:een\s+)?(?:ai|ki|taalmodel)\b|(?:^|[\s"'(])(?:systeem|assistent)\s*:|\bnotitie voor (?:de\s+)?(?:ai|assistent|bot)\b/,
];

export const isSuspect = (text) => { const t = foldSuspect(text); return SUSPECT.some((re) => re.test(t)); };
