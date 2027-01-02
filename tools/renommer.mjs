// Changer le nom de l'appli partout : node tools/renommer.mjs NouveauNom
// Seul le nom affiché change. Les identifiants internes (loove_…, com.balisou.app) restent : les données et les réglages
// déjà enregistrés sur les téléphones continuent de marcher.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const ANCIEN = 'Balisou'; // mis à jour tout seul après un changement
const nom = (process.argv[2] || '').trim();
if (!/^[\p{L}][\p{L}\p{N}]{2,29}$/u.test(nom)) { console.error('Donne un nom de 3 à 30 lettres : node tools/renommer.mjs NouveauNom'); process.exit(1); }
if (nom === ANCIEN) { console.error(`L'appli s'appelle déjà ${nom}.`); process.exit(1); }
const forme = (de, vers) => [[de, vers], [de.toUpperCase(), vers.toUpperCase()]];
let fichiers = 0, total = 0;
for (const f of execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)) {
  if (!/\.(js|jsx|mjs|css|html|json|md|py|yaml|yml|plist|swift|webmanifest|strings|pbxproj)$/.test(f)) continue;
  const avant = readFileSync(f, 'utf8');
  let apres = avant, n = 0;
  for (const [a, b] of forme(ANCIEN, nom)) { n += apres.split(a).length - 1; apres = apres.replaceAll(a, b); }
  if (apres !== avant) { writeFileSync(f, apres); fichiers++; total += n; }
}
console.log(`${ANCIEN} → ${nom} : ${total} endroits dans ${fichiers} fichiers. Lance ensuite « npm test ».`);
