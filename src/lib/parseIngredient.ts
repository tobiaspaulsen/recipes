import { parseQuantity } from './scale'

type ParsedIngredient = { quantity: string; unit: string; name: string }

const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg',
  ml: 'ml', dl: 'dl', l: 'l', liter: 'l', litre: 'l', litres: 'l',
  ss: 'ss', spiseskje: 'ss', spiseskjeer: 'ss', tbsp: 'ss', tablespoon: 'ss', tablespoons: 'ss',
  ts: 'ts', teskje: 'ts', teskjeer: 'ts', tsp: 'ts', teaspoon: 'ts', teaspoons: 'ts',
  krm: 'krm',
  stk: 'stk', stykk: 'stk', stykker: 'stk',
  fedd: 'fedd',
  boks: 'boks', bokser: 'boks',
  pakke: 'pakke', pakker: 'pakke', pk: 'pakke', pkt: 'pakke',
  beger: 'beger', begre: 'beger', begere: 'beger',
  klype: 'klype', klyper: 'klype',
  neve: 'neve', never: 'neve',
}

// The number isn't a plain count here: "2 x 400g", "2 til 3", or a unit the app can't convert yet.
const KEEP_WHOLE = new Set(
  'x til to eller or og and cup cups oz ounce ounces lb lbs pound pounds fl pint pints quart quarts cl'.split(' '),
)

// Splits "3 dl hvetemel" into amount, unit and name. Lines it isn't sure about stay whole in the name.
export function parseIngredient(line: string): ParsedIngredient {
  const whole = { quantity: '', unit: '', name: line }

  const [, amount, rest] = line.match(/^((?:\d+(?:[.,]\d+)?)?\s*(?:\d+\/\d+|[½¼¾⅓⅔])?)\s*(\p{L}.*)$/u) ?? []
  // "1.000 g" is a thousand in Norwegian, but would be read as one.
  if (!amount || /[1-9]\d*[.,]\d{3}$/.test(amount.trim())) return whole
  const quantity = parseQuantity(amount)
  if (!quantity) return whole

  const word = rest.match(/^\p{L}+/u)![0].toLowerCase()
  if (KEEP_WHOLE.has(word)) return whole

  if (!Object.hasOwn(UNIT_ALIASES, word)) {
    // Amounts without a unit are shown rounded to halves, which would turn ¼ into ½.
    return Number.isInteger(quantity * 2) ? { quantity: amount.trim().replace('.', ','), unit: '', name: rest } : whole
  }

  const unit = UNIT_ALIASES[word]
  const name = rest.match(/^\p{L}+\.?\s+(\p{L}.*)$/u)?.[1]
  if (!name) return whole
  if (unit === 'ml') {
    // dl is shown rounded to quarters, so other amounts would come out wrong.
    return quantity % 25 === 0 ? { quantity: String(quantity / 100).replace('.', ','), unit: 'dl', name } : whole
  }
  return { quantity: amount.trim().replace('.', ','), unit, name }
}
