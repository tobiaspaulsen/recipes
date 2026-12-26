import type { RecipeSummary } from './useRecipes'

export type DinnerMatch = { recipe: RecipeSummary; used: string[]; missing: string[] }

const PANTRY = ['salt', 'pepper', 'olje', 'olivenolje', 'rapsolje', 'matolje', 'solsikkeolje', 'stekeolje', 'smør', 'meierismør', 'sukker', 'mel', 'hvetemel', 'vann', 'kokevann', 'pastavann']

// Words that don't change what you need to have.
const DESCRIPTIONS = ['fersk', 'frisk', 'hakket', 'hakkede', 'finhakket', 'revet', 'raspet', 'tørket', 'grillet', 'kokte', 'flytende', 'vellagret', 'virgin', 'grov', 'stor', 'liten', 'små', 'mindre', 'rød', 'grønn', 'gul', 'hvit', 'og', 'stilk', 'skiver', 'stykker', 'bunt', 'pose', 'kurv', 'blokk', 'rull', 'porsjoner']

// A fresh tomato can't stand in for these.
const PRESERVED = ['hermetisk', 'hermetiske', 'soltørket', 'soltørkede', 'sprøstekt', 'syltet', 'panert', 'crisp']

// Only names you could swap for each other or mean by the general word, so not hvitløk under løk or kokosmelk under melk.
const KINDS: Record<string, string[]> = {
  brokkoli: ['brokkolini', 'aspargesbrokkoli'],
  brød: ['grovbrød', 'landbrød', 'loff', 'surdeigsbrød'],
  bønner: ['borlottibønner', 'cannellinibønner', 'kidneybønner', 'pintobønner', 'smørbønner'],
  chili: ['chilipepper'],
  fisk: ['breiflabb', 'hyse', 'kveite', 'laks', 'lyr', 'makrell', 'rødspette', 'røye', 'sei', 'sild', 'steinbit', 'torsk', 'tunfisk', 'uer', 'ørret'],
  fløte: ['matfløte', 'kremfløte'],
  gresskar: ['butternut', 'butternutgresskar', 'flaskegresskar', 'hokkaidogresskar'],
  kjøttdeig: ['karbonadedeig', 'storfekjøttdeig', 'svinekjøttdeig', 'lammekjøttdeig'],
  kylling: ['kyllingkjøttdeig', 'kyllinglårfilet', 'kyllingstrimler', 'kyllingvinger'],
  kål: ['hodekål', 'kinakål', 'savoykål', 'spisskål'],
  lam: ['lammecarré', 'lammekotelett', 'lammestek'],
  linser: ['belugalinser', 'puylinser'],
  løk: ['rødløk'],
  melk: ['helmelk', 'lettmelk'],
  nudler: ['eggenudler', 'glassnudler', 'hvetenudler', 'risnudler', 'sobanudler', 'udon', 'udonnudler'],
  nøtter: ['cashewnøtter', 'hasselnøtter', 'mandler', 'peanøtter', 'pekannøtter', 'pistasjnøtter', 'valnøtter'],
  ost: ['hvitost', 'gulost', 'cheddar', 'gouda', 'jarlsberg', 'norvegia'],
  paprika: ['minipaprika', 'snackpaprika', 'spisspaprika'],
  pasta: ['penne', 'tagliatelle', 'spaghetti', 'fettuccine', 'fusilli', 'makaroni', 'bucatini', 'casarecce', 'conchiglie', 'farfalle', 'linguine', 'orecchiette', 'orzo', 'pappardelle', 'rigatoni', 'tortiglioni'],
  persille: ['bladpersille', 'kruspersille'],
  potet: ['bakepotet', 'mandelpotet', 'nypotet', 'småpotet'],
  pølse: ['chorizo', 'grillpølse', 'kjøttpølse', 'salsiccia', 'wienerpølse'],
  reker: ['kongereker', 'scampi', 'tigerreker'],
  ris: ['basmatiris', 'fullkornsris', 'jasminris'],
  rømme: ['lettrømme', 'seterrømme'],
  salat: ['hjertesalat', 'romano', 'babyleaf', 'babyleafmix', 'bladsalat', 'crispisalat', 'isbergsalat', 'romanosalat'],
  skinke: ['spekeskinke', 'parmaskinke', 'prosciutto', 'serranoskinke'],
  sopp: ['aromasopp', 'sjampinjong', 'kantarell', 'portobello', 'shiitake', 'shiitakesopp', 'skogsopp', 'steinsopp', 'traktkantarell', 'østerssopp'],
  spinat: ['babyspinat'],
  storfe: ['biff', 'entrecôte', 'entrecote', 'flatbiff', 'høyrygg', 'mørbrad', 'oksekjøtt'],
  svin: ['svinekam', 'svineknoke', 'svinekotelett', 'svinenakke', 'svineribbe'],
  tomat: ['cherrytomat', 'cocktailtomat', 'klasetomat', 'perletomat', 'plommetomat'],
  tortilla: ['tortillalefse', 'tortillas', 'hvetetortilla', 'maistortilla', 'tacolefse'],
}

// What is left when key() has taken the ending off, such as "mandl" from "mandler".
const IRREGULAR: Record<string, string> = { gulrøtt: 'gulrot', mandl: 'mandel', fetaost: 'feta' }

// Same key for "laks" and "laksefilet", or "eple" and "epler", but not for "tomat" and "tomatpuré".
function key(word: string) {
  const whole = word.replace(/(?<=.{3})(me|e|s)?(filet|filét|bryst|lår|kjøtt|skav|spyd|saft|juice)(er|en|ene)?$/, '')
  const stem = whole.length > 3 ? whole.replace(/(ene|er|en|e)$/, '') : whole
  return IRREGULAR[stem] ?? stem
}

const keys = (words: string[]) => new Set(words.map(key))
const pantry = keys(PANTRY)
const descriptions = keys(DESCRIPTIONS)
const preserved = keys(PRESERVED)
const kinds = Object.entries(KINDS).map(([kind, names]) => ({ kind: key(kind), names: keys(names) }))

const sameKind = (a: string, b: string) =>
  a === b || kinds.some(({ kind, names }) => (kind === a && names.has(b)) || (kind === b && names.has(a)))

type Food = { words: string[]; preserved: boolean }

function parse(name: string): Food {
  const all = (name.toLocaleLowerCase('nb').match(/\p{L}+/gu) ?? []).map(key)
  const words = all.filter((word) => !descriptions.has(word) && !preserved.has(word))
  return { words: words.length ? words : all, preserved: all.some((word) => preserved.has(word)) }
}

// "avokado i terninger" and "olje til steking" are about the part before the preposition.
const withoutDetails = (name: string) => name.replace(/\(.*?\)/g, ' ').replace(/\s(i|til|fra|med)\s.*$|\s-\s.*$/i, '').trim()

const alternatives = (name: string) => name.split(/\seller\s|\s?\/\s?/i).map(withoutDetails).filter(Boolean)

const covers = (have: Food, need: Food) =>
  have.words.length > 0 &&
  (have.preserved || !need.preserved) &&
  have.words.every((word) => need.words.some((other) => sameKind(word, other)))

const isPantry = (food: Food) => food.words.some((word) => pantry.has(word))

const NOT_DINNER = ['frokost', 'tilbehør']

const lower = (text: string) => text.toLocaleLowerCase('nb')

// Random, but fixed until the app restarts, so going back from a recipe shows the same order.
const ranks = new Map<string, number>()
function rank(id: string) {
  if (!ranks.has(id)) ranks.set(id, Math.random())
  return ranks.get(id)!
}

// "risotto" finds Blomkålrisotto, but shorter words must stand alone, or "ris" would too.
function inTitle(title: string, item: string) {
  return item.length > 3 ? title.includes(item) : title.split(/[^\p{L}]+/u).includes(item)
}

// Each item is something you have or feel like: an ingredient, a tag such as "asiatisk", or part of a title.
// Returns the dinners that match all of them, or the closest ones if none do.
export function pickDinners(recipes: RecipeSummary[], items: string[]): DinnerMatch[] {
  const wanted = items.map((item) => ({ item, food: parse(item) }))
  const matches = recipes
    .filter((recipe) => !recipe.tags.some((tag) => NOT_DINNER.includes(lower(tag))))
    .map((recipe) => {
      const tagWords = recipe.tags.flatMap((tag) => [lower(tag), ...lower(tag).split(/\s+/)])
      const title = lower(recipe.title)
      const used = new Set(items.filter((item) => tagWords.includes(lower(item)) || inTitle(title, lower(item))))
      const missing = new Map<string, string>()
      for (const name of recipe.ingredientNames) {
        const options = alternatives(name)
        const foods = options.map(parse)
        const matching = wanted.filter(({ food }) => foods.some((need) => covers(food, need)))
        matching.forEach(({ item }) => used.add(item))
        if (matching.length || !foods.length || foods.some(isPantry)) continue
        missing.set([...foods[0].words].sort().join(' '), lower(options[0]))
      }
      return { recipe, used: items.filter((item) => used.has(item)), missing: [...missing.values()] }
    })
    .filter((match) => items.length === 0 || match.used.length > 0)
    .sort(
      (a, b) =>
        b.used.length - a.used.length ||
        // One item is a wish, where the shortest recipe would otherwise always win.
        (items.length > 1 ? a.missing.length - b.missing.length : 0) ||
        rank(a.recipe.id) - rank(b.recipe.id),
    )
  // An item no dinner has is left out here, or it would stop the others from having to match together.
  const known = items.filter((item) => matches.some((match) => match.used.includes(item)))
  const complete = matches.filter((match) => match.used.length === known.length)
  return complete.length > 0 ? complete : matches
}
