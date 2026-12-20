// Banques gratuites vérifiées (liens officiels ; aucun fichier audio n’est embarqué dans Pupitre).
export const FREE_CATEGORIES=Object.freeze([
 {id:'all',label:'Tout'},
 {id:'cordes',label:'Cinéma · Cordes'},
 {id:'voix',label:'Voix & Chœurs'},
 {id:'pianos',label:'Pianos cinéma'},
 {id:'cuivres-percu',label:'Cuivres & Percu'},
 {id:'experimental',label:'Expérimental'}
]);

export const FREE_INSTRUMENTS=Object.freeze([
 // --- Cinéma · Cordes & Violoncelles ---
 {
  id:'solo-cello-spurs',
  name:'DK Solo Cello Spurs',
  maker:'Dan Keen · Pianobook',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/solo-cello-spurs/',
  help:'Violoncelle solo cinéma en boucles organiques évolutives, multi-dynamiques et prises alternées. Télécharge la version Decent Sampler : commandes auteur (CC1 Dynamics, CC11 Expression, enveloppe, réverbération) et interface conservées.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'soft-string-spurs',
  name:'Soft String Spurs',
  maker:'Dan Keen · Pianobook',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/soft-string-spurs/',
  help:'Cordes intimes à l’alto avec sourdine, harmoniques naturelles étirées et gonflements progressifs à la molette. Télécharge la version Decent Sampler : couches, CC1 et effets compatibles conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'cello-ensemble',
  name:'Cello Ensemble',
  maker:'Jim Sanger · Pianobook',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/cello-ensemble/',
  help:'Ensemble de violoncelles chaleureux capté au micro à ruban SE (3 niveaux de dynamique), taillé pour le jeu expressif à deux mains. Choisis la version Decent Sampler ; enveloppes et réglages auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'nfo-orchestral-swells',
  name:'NFO : Orchestral Swells',
  maker:'Dan Keen · Northern Film Orchestra',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/nfo-orchestral-swells/',
  help:'Gonflements orchestraux enregistrés par plus de 40 musiciens (cordes, bois, cuivres) sur 5 couches de dynamique. Choisis impérativement la version Decent Sampler : commandes et effets auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'nfo-chamber-strings',
  name:'NFO : Alternative Chamber Strings',
  maker:'Northern Film Orchestra · Pianobook',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/nfo-alternative-chamber-strings-longs/',
  help:'Cordes de chambre cinéma enregistrées à Manchester avec plusieurs positions de micro et réponses impulsionnelles dédiées. Choisis la version Decent Sampler : micros, filtres et salles IR auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'alt-strings-free',
  name:'alt.strings (Édition gratuite)',
  maker:'Venus Theory & Dave Hilowitz',
  category:'cordes',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.decentsamples.com/product/alt-strings-by-venus-theory-dave-hilowitz-free-edition/',
  help:'Trois presets cinéma gratuits mêlant cordes acoustiques à l’archet et textures hybrides analogiques. Format Decent Sampler natif : filtres, enveloppes, réverbération et interface auteur conservés.',
  verifiedOn:'2026-12-20'
 },

 // --- Voix, Chœurs & Nappes ---
 {
  id:'the-spellsinger',
  name:'The Spellsinger',
  maker:'Hunter Rogerson · Pianobook',
  category:'voix',
  fam:'voix',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/the-spellsinger/',
  help:'Chœur et textures vocales sombres captés dans une église ancienne : boucles évolutives, bourdons et transformation à la molette. Version Decent Sampler : commandes auteur (CC1, Attack, filtres, réverbération) et interface conservées.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'winter-voices',
  name:'Winter Voices',
  maker:'Communauté Pianobook',
  category:'voix',
  fam:'voix',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/winter-voices/',
  help:'Fresque vocale collaborative issue de plus de 1 000 prises pour nappes glacées, chœurs éthérés et atmosphères cinéma. Choisis la version Decent Sampler : couches et réglages auteur compatibles conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'the-quiet-choir',
  name:'The Quiet Choir',
  maker:'Joshua Meltzer · Pianobook',
  category:'voix',
  fam:'voix',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/the-quiet-choir/',
  help:'Chœur intime et aérien bâti par empilement d’une voix captée de près, incluant des gonflements doux et le patch GRAND. Choisis la version Decent Sampler : commandes et réverbération auteur conservées.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'cello-choir-pad',
  name:'Cello Choir & Cello Pad',
  maker:'Mark Allnutt · Pianobook',
  category:'voix',
  fam:'voix',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/cello-choir-cello-pad/',
  help:'Double instrument cinéma tiré d’un violoncelle de studio : nappes vocales chantantes et tapis atmosphériques. Choisis la version Decent Sampler : Attack, Release, filtre passe-bas et réverbération conservés.',
  verifiedOn:'2026-12-20'
 },

 // --- Pianos feutrés & Cinéma ---
 {
  id:'felt-and-fog',
  name:'Felt & Fog',
  maker:'Renger Koning · Pianobook',
  category:'pianos',
  fam:'claviers',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/felt-fog/',
  help:'Piano néoclassique et textures évolutives à six couches indépendantes avec bus d’envoi salle et écho. Couches allumables, filtres passe-bas/passe-haut, menu de salles IR et interface auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'winter-piano',
  name:'Winter Piano',
  maker:'Christian Henson · Pianobook',
  category:'pianos',
  fam:'claviers',
  route:'preset',
  price:'free',
  formats:['Decent Sampler','SFZ'],
  url:'https://www.pianobook.co.uk/packs/winter-piano/',
  help:'Piano droit cinéma léger, cristallin et délicat, conçu pour se poser sous les cordes et les dialogues. Choisis la version Decent Sampler ou SFZ : réglages et enveloppes auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'claustrophobic-piano',
  name:'Claustrophobic Piano',
  maker:'Christian Henson · Pianobook',
  category:'pianos',
  fam:'claviers',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/claustrophobic-piano/',
  help:'Piano droit Schimmel ultra-proche et intime (micros Neumann et tête binaurale dans la caisse). Choisis la version Decent Sampler : commandes et bus auteur compatibles conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'piano-in-162',
  name:'Piano in 162',
  maker:'Ivy Audio',
  category:'pianos',
  fam:'claviers',
  route:'preset',
  price:'free',
  formats:['SFZ'],
  url:'https://sfzinstruments.github.io/pianos/piano_in_162/',
  help:'Grand piano Steinway Model B multi-dynamique (5 couches de vélocité, micros Close et Ambient) au format SFZ ouvert. Contrôleurs CC, résonances et cartographie complète conservés.',
  verifiedOn:'2026-12-20'
 },

 // --- Cuivres & Percussions épiques ---
 {
  id:'distant-brass',
  name:'Distant Brass',
  maker:'Tom Parry · Pianobook',
  category:'cuivres-percu',
  fam:'cuivres',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/distant-brass/',
  help:'Cuivre feutré et lointain au grain soufflé, idéal pour les nappes graves et thèmes mélancoliques. Choisis la version Decent Sampler : filtres, enveloppe et réverbération auteur conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'hunters-percussion-orchestral',
  name:'Hunter’s Percussion · Orchestral',
  maker:'Hunter Rogerson · Pianobook',
  category:'cuivres-percu',
  fam:'percu',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/hunters-percussion-orchestral/',
  help:'Percussions d’orchestre de conservatoire (caisses claires, toms de concert, grosse caisse, cloches tubulaires) sur 3 micros. Choisis la version Decent Sampler : mixage des micros et prises alternées conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'hunters-percussion-world',
  name:'Hunter’s Percussion · World & Taikos',
  maker:'Hunter Rogerson · Pianobook',
  category:'cuivres-percu',
  fam:'percu',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/hunters-percussion-world/',
  help:'Famille complète de Taikos (O-Daiko, Taiko, Shime-Daiko), djembé, congas et udu avec mains gauche/droite et multi-micros. Choisis la version Decent Sampler : bus de micros et dynamique conservés.',
  verifiedOn:'2026-12-20'
 },
 {
  id:'hunters-percussion-fx',
  name:'Hunter’s Percussion · FX',
  maker:'Hunter Rogerson · Pianobook',
  category:'cuivres-percu',
  fam:'percu',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.pianobook.co.uk/packs/hunters-percussion-fx/',
  help:'Effets percussifs cinéma : waterphone, cymbales frottées à l’archet et gong grave (micros proche et salle). Choisis la version Decent Sampler : balance des micros et commandes auteur conservées.',
  verifiedOn:'2026-12-20'
 },

 // --- Expérimental & Rares (sélection historique) ---
 {
  id:'slinky-violin',
  name:'Slinky Violin',
  maker:'Decent Samples',
  category:'experimental',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler','SFZ'],
  url:'https://www.decentsamples.com/product/slinky-violin-free/',
  help:'Violon relié à un ressort, avec résonances métalliques. Télécharge la version Decent Sampler ou SFZ et ses sons : les commandes compatibles (enveloppe, filtres, réverbération, CC) sont conservées et détaillées avant l’installation.',
  verifiedOn:'2026-11-05'
 },
 {
  id:'violin-experiments',
  name:'Violin Experiments',
  maker:'Mark (Nowa) Taylor',
  category:'experimental',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['Decent Sampler'],
  url:'https://www.decentsamples.com/product/violin-experiments-by-mark-nowa-taylor/',
  help:'Archets agressifs, glissandos, tremolos et micro-intervalles. Télécharge les fichiers Decent Sampler. Pour Violin Experiments 1.0.1 : huit articulations progressives Naturel ↔ Expérimental, boucles en fondu, convolution avec l’IR et commandes CC1/CC11. Les seize variantes statiques restent disponibles.',
  verifiedOn:'2026-11-05'
 },
 {
  id:'marxophone',
  name:'Marxophone',
  maker:'Decent Samples',
  category:'experimental',
  fam:'pincees',
  route:'preset',
  price:'free',
  formats:['Decent Sampler','SFZ'],
  url:'https://www.decentsamples.com/product/mandolin-guitarophone-marxophone/',
  help:'Cithare à marteaux métalliques, sons pincés et textures. Télécharge la version Decent Sampler ou SFZ. Choisis un preset à la fois : commandes auteur compatibles conservées, aucun échantillon retiré automatiquement.',
  verifiedOn:'2026-11-05'
 },
 {
  id:'box-violin-harmonics',
  name:'Box Violin Harmonics',
  maker:'Decent Samples',
  category:'experimental',
  fam:'cordes',
  route:'preset',
  price:'free',
  formats:['SFZ'],
  url:'https://www.decentsamples.com/product/box-violin-harmonics-kontakt-ableton-sfz-free/',
  help:'Harmoniques d’un violon artisanal. Choisis impérativement la version SFZ avec ses WAV : aucune version Decent Sampler n’est annoncée pour cette banque. Le fichier Kontakt seul ne peut pas être importé.',
  verifiedOn:'2026-11-05'
 }
].map(p=>Object.freeze({...p})));

// Discovery only. Their actual archives have not been downloaded or validated.
export const FREE_DISCOVERIES=Object.freeze([
 ...FREE_INSTRUMENTS.map(p=>({name:p.name,url:p.url,formats:p.formats.join(' / '),sound:p.help.split('. ')[0],prepared:true})),
 {name:'Resonator Glockenspiel',url:'https://www.decentsamples.com/product/resonator-glockenspiel-free/',formats:'Decent Sampler / SFZ',sound:'Glockenspiel ancien avec tubes résonateurs'},
 {name:'Box Harp',url:'https://www.decentsamples.com/product/box-harp-free/',formats:'Decent Sampler / SFZ',sound:'Harpe artisanale construite dans une boîte en bois'},
 {name:'Sonic Toothbrush',url:'https://www.decentsamples.com/product/sonic-toothbrush-free/',formats:'Decent Sampler',sound:'Brosse à dents électrique transformée en sons de synthèse'},
 {name:'Metal Desk Lamp',url:'https://www.decentsamples.com/product/metal-desk-lamp/',formats:'Decent Sampler',sound:'Percussions issues d’une lampe métallique'},
 {name:'Santa Monica Waves & Bells',url:'https://www.decentsamples.com/product/santa-monica-waves-bells-free/',formats:'Decent Sampler',sound:'Vagues et clochettes transformées en nappes'},
 {name:'The Ektara',url:'https://www.decentsamples.com/product/the-ektara-by-rajobrata-das/',formats:'Decent Sampler',sound:'Instrument à corde indien pour lignes mélodiques et bourdons'},
 {name:'Gourd Kalimba',url:'https://www.decentsamples.com/product/gourd-kalimba-mbira-thumb-piano-kontakt/',formats:'Decent Sampler',sound:'Kalimba à caisse de résonance en calebasse'},
 {name:'Electron Echo Mini Piano',url:'https://www.decentsamples.com/product/electron-echo-mini-piano/',formats:'Decent Sampler / SFZ',sound:'Petit clavier électronique vintage au caractère instable'},
 {name:'Dave Choir',url:'https://www.decentsamples.com/product/dave-choir-kontakt/',formats:'Decent Sampler / SFZ',sound:'Chœur assemblé à partir de prises multiples d’une même voix'},
 {name:'Tiger Xylophone',url:'https://www.decentsamples.com/product/tiger-xylophone-kontakt-sfz/',formats:'SFZ',sound:'Petit xylophone jouet'},
 {name:'Balloon Drum',url:'https://www.decentsamples.com/product/balloon-drum-kontakt-sfz/',formats:'SFZ',sound:'Percussion artisanale utilisant un ballon'},
 {name:'London Overground Train',url:'https://www.decentsamples.com/product/london-overground-train-proof-of-concept-kontakt-sfz/',formats:'SFZ',sound:'Instrument expérimental fondé sur un enregistrement de train'},
 {name:'Box Violin Sustains & Swells',url:'https://www.decentsamples.com/product/box-violin-sustains-swells-kontakt-sfz-free/',formats:'Decent Sampler / SFZ',sound:'Notes tenues et gonflements d’un violon fabriqué dans une boîte'},
 {name:'Stella Mandolin & Warps',url:'https://www.decentsamples.com/product/stella-mandolin/',formats:'Decent Sampler',sound:'Mandoline ancienne et nappes issues de pédales d’effets'},
 {name:'Dave’s Modular Synth Vol. 1',url:'https://www.decentsamples.com/product/daves-modular-synth-vol-1-free/',formats:'Decent Sampler',sound:'Sons échantillonnés d’un synthétiseur modulaire'},
 {name:'Banjo Ukulele',url:'https://www.decentsamples.com/product/banjo-ukulele-banjolele-kontakt-sfz-free/',formats:'Decent Sampler / SFZ',sound:'Petit instrument hybride entre banjo et ukulélé'}
].map(p=>Object.freeze({...p,price:'free',verifiedOn:p.verifiedOn||'2026-11-05'})));
