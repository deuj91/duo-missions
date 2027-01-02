/* The filter for shocking words (asked by the App Store, rule 1.2). Hate, sexual insults and threats, in the five languages
   of the app; everyday swearing is left alone. Names shown to others (first name, circle, handle) are refused with them;
   in chats with friends and circles the message is only covered: one tap shows it. The couple's chat is never filtered. */
const WORDS = [
  // French
  'pute', 'putes', 'salope', 'salopes', 'pouffiasse', 'fdp', 'ntm', 'encule', 'encules', 'enculer', 'negre', 'negres', 'bougnoule', 'bougnoules', 'bicot', 'youpin', 'youpins', 'feuj de merde', 'pede', 'pedes', 'tarlouze', 'gouine', 'travelo', 'mongolien', 'suceuse', 'va te faire violer', 'suicide toi', 'va te suicider', 'va crever', 'je vais te tuer', 'nique ta mere', 'nique ta race', 'sale arabe', 'sale noir', 'sale juif',
  // English
  'nigger', 'niggers', 'nigga', 'faggot', 'faggots', 'fag', 'kike', 'chink', 'spic', 'paki', 'tranny', 'whore', 'slut', 'cunt', 'motherfucker', 'kys', 'kill yourself', 'rape you', 'i will kill you',
  // Spanish
  'puta', 'putas', 'hijo de puta', 'maricon', 'maricones', 'zorra', 'sudaca', 'negro de mierda', 'matate', 'te voy a matar', 'violarte',
  // Greek
  'πουτανα', 'μουνι', 'καριολα', 'πουστης', 'πουστη', 'γαμω τη μανα', 'θα σε σκοτωσω', 'αυτοκτονα',
  // Arabic
  'شرموطة', 'شرموطه', 'قحبة', 'قحبه', 'منيوك', 'كس امك', 'ساقتلك',
];
// Hitler and the like: only refused in names
const NAMES_ONLY = ['hitler', 'nazi', 'daesh', 'balisou officiel', 'moderateur balisou'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', '@': 'a', $: 's' };
const plain = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').normalize('NFC');
const words = t => ` ${t.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const short = t => t.replace(/(\p{L})\1{2,}/gu, '$1');
const LIST = WORDS.map(w => ` ${plain(w)} `), NAMES = [...LIST, ...NAMES_ONLY.map(w => ` ${w} `)];
const hit = (t, list) => {
  const a = plain(t);
  const forms = [words(a), words(short(a)), words(short(a.replace(/[01345@$]/g, c => LEET[c] || c)))];
  return list.some(w => forms.some(f => f.includes(w)));
};
export const isShocking = t => !!t && hit(t, LIST);
export const isBadName = t => !!t && (hit(t, NAMES) || hit(String(t).replace(/[._-]/g, ''), NAMES));
