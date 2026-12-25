import { amountText, parseAmount, type Amount } from './scale'

type ParsedIngredient = { quantity: string; unit: string; name: string }
type Measure = { amount: Amount; word: string }

const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg',
  ml: 'ml', cl: 'cl', dl: 'dl', l: 'l', liter: 'l', litre: 'l', litres: 'l',
  ss: 'ss', spiseskje: 'ss', spiseskjeer: 'ss', tbsp: 'ss', tablespoon: 'ss', tablespoons: 'ss',
  ts: 'ts', teskje: 'ts', teskjeer: 'ts', tsp: 'ts', teaspoon: 'ts', teaspoons: 'ts',
  krm: 'krm',
  stk: 'stk', stykk: 'stk', stykker: 'stk', pc: 'stk', pcs: 'stk',
  fedd: 'fedd',
  boks: 'boks', bokser: 'boks',
  pakke: 'pakke', pakker: 'pakke', pk: 'pakke', pkt: 'pakke',
  beger: 'beger', begre: 'beger', begere: 'beger',
  klype: 'klype', klyper: 'klype',
  neve: 'neve', never: 'neve',
  cup: 'cup', cups: 'cup',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  floz: 'floz',
  // UK and US pints and quarts differ too much to guess, so these are only recognised, not converted.
  pint: 'pint', pints: 'pint', quart: 'quart', quarts: 'quart',
}
const METRIC = new Set(['g', 'kg', 'ml', 'cl', 'dl', 'l'])
const IMPERIAL = new Set(['cup', 'oz', 'lb', 'floz', 'pint', 'quart'])
const MEASURES = new Set([...METRIC, ...IMPERIAL, 'ss', 'ts'])

// The number isn't a plain amount here: "2 x 400g", "1 cup plus 2 tbsp".
const JOINING = /^(x|til|to|eller|or|og|and|plus|pluss|minus)(?!\p{L})/iu

const FRACTION = String.raw`(?:\d+\/\d+|[⅛½¼¾⅓⅔])`
const NUMBER = String.raw`(?:\d+(?:[.,]\d+)?(?:\s*${FRACTION})?|${FRACTION})`
const AMOUNT = String.raw`${NUMBER}(?:\s*(?:[-–—]|(?:to|til|or|eller)(?=\s))\s*${NUMBER})?`
const UNIT = String.raw`fl(?:uid)?\.?\s*(?:oz|ounces?)(?!\p{L})|\p{L}+`
const LINE = new RegExp(String.raw`^(${AMOUNT})\s*(\p{L}.*)$`, 'u')
const UNIT_FIRST = new RegExp(String.raw`^(${UNIT})\.?\s*(.*)$`, 'iu')
const MEASURE = new RegExp(String.raw`^(?:about\s|approx\.?\s|ca\.?\s|~)?\s*(${AMOUNT})\s*(${UNIT})\.?$`, 'iu')
const IN_PARENTHESES = /^\(([^)]*\d[^)]*)\)\s*(.*)$/
const AFTER_SLASH = new RegExp(String.raw`^\/\s*(${AMOUNT}\s*(?:${UNIT}))\.?(?:\s+(.*))?$`, 'iu')

function readMeasure(written: string, unitText: string): Measure | null {
  // "1.000 g" is a thousand in Norwegian, but would be read as one.
  if (/[1-9]\d*[.,]\d{3}(?!\d)/.test(written)) return null
  const amount = parseAmount(written)
  if (!amount) return null
  const word = /^fl/i.test(unitText) && /(oz|ounces?)$/i.test(unitText) ? 'floz' : unitText.toLowerCase()
  return { amount, word }
}

const unitOf = (measure: Measure) =>
  Object.hasOwn(UNIT_ALIASES, measure.word) ? UNIT_ALIASES[measure.word] : undefined

const ends = ({ quantity, quantityMax }: Amount) => (quantityMax === null ? [quantity] : [quantity, quantityMax])

function converted(amount: Amount, factor: number, step: number, unit: string) {
  const convert = (value: number) => Math.round((value * factor) / step) * step
  const { quantity, quantityMax } = amount
  return {
    quantity: amountText({ quantity: convert(quantity), quantityMax: quantityMax === null ? null : convert(quantityMax) }),
    unit,
  }
}

function toAppUnit(measure: Measure): { quantity: string; unit: string } | null {
  const { amount } = measure
  const unit = unitOf(measure)
  switch (unit) {
    case undefined:
    case 'pint':
    case 'quart':
      return null
    case 'ml':
    case 'cl': {
      const perDl = unit === 'cl' ? 10 : 100
      // dl is shown rounded to quarters, so other amounts would come out wrong.
      return ends(amount).every((value) => Number.isInteger((value / perDl) * 4)) ? converted(amount, 1 / perDl, 0.01, 'dl') : null
    }
    case 'cup':
      return fromUsVolume(amount, 16)
    case 'floz':
      return fromUsVolume(amount, 2)
    case 'oz':
      return converted(amount, 28, 1, 'g')
    case 'lb':
      return converted(amount, 454, 1, 'g')
    default:
      return { quantity: amountText(amount), unit }
  }
}

// Under a third of a cup, rounding to quarter dl is too coarse. 16 tablespoons make a cup of 2.4 dl.
const fromUsVolume = (amount: Amount, tablespoons: number) =>
  Math.max(...ends(amount)) * tablespoons < 5
    ? converted(amount, tablespoons, 0.25, 'ss')
    : converted(amount, tablespoons * 0.15, 0.01, 'dl')

// Reads the second measure in "1 cup (240 ml) milk" and "100g/4oz butter".
function takeOtherMeasures(text: string): { measures: Measure[]; name: string } | null {
  const match = text.match(IN_PARENTHESES) ?? text.match(AFTER_SLASH)
  if (!match) return { measures: [], name: text }
  const parts = text.startsWith('(') ? match[1].split(/\s*(?:;|,\s|\/(?!\d)|\bor\b)\s*/) : [match[1]]
  const measures: Measure[] = []
  for (const part of parts) {
    const found = part.match(MEASURE)
    const measure = found && readMeasure(found[1], found[2])
    if (!measure || !MEASURES.has(unitOf(measure) ?? '')) return null
    measures.push(measure)
  }
  return { measures, name: match[2] ?? '' }
}

// Splits "3 dl hvetemel" into amount, unit and name, and converts cups, ounces and pounds.
// Lines it isn't sure about stay whole in the name.
export function parseIngredient(line: string): ParsedIngredient {
  const whole = { quantity: '', unit: '', name: line }

  const [, leading, rest] = line.match(LINE) ?? []
  if (!leading || JOINING.test(rest)) return whole
  const [, unitText, afterUnit] = rest.match(UNIT_FIRST)!
  const main = readMeasure(leading, unitText)
  if (!main) return whole

  const unit = unitOf(main)
  if (!unit) {
    // Amounts without a unit are shown rounded to halves, which would turn ¼ into ½.
    const showsExactly = ends(main.amount).every((value) => Number.isInteger(value * 2))
    return showsExactly ? { quantity: amountText(main.amount), unit: '', name: rest } : whole
  }

  const others = MEASURES.has(unit) ? takeOtherMeasures(afterUnit) : { measures: [], name: afterUnit }
  if (!others) return whole
  const name = others.name.replace(/^of\s+/i, '')
  if (!/^(\p{L}|\([^\d)]*\)\s*\p{L})/u.test(name) || JOINING.test(name)) return whole

  // A metric amount given by the site beats our own conversion, and is handier than many spoons.
  const preferMetric = IMPERIAL.has(unit) || (unit === 'ss' && main.amount.quantity > 3)
  const metric = preferMetric ? others.measures.filter((m) => METRIC.has(unitOf(m) ?? '')) : []
  for (const measure of [...metric, main]) {
    const amount = toAppUnit(measure)
    if (amount) return { ...amount, name }
  }
  return whole
}
