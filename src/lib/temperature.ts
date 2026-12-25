const degrees = (scale: string) =>
  String.raw`(\d{2,3})(?:\s*(?:-|–|to)\s*(\d{2,3}))?\s*(?:[°º˚]|[Dd]egrees?)?\s*${scale}(?![\p{L}\d])`
const F = degrees('(?:F|[Ff]ahrenheit)')
const C = degrees('(?:C|[Cc]elsius)').replaceAll(/\((?=\\d)/g, '(?:')

const BOTH_F_FIRST = new RegExp(String.raw`${F}\s*(?:\(\s*(${C})\s*\)|\/\s*(${C}))`, 'gu')
const BOTH_C_FIRST = new RegExp(String.raw`(${C})\s*(?:\(\s*${F}\s*\)|\/\s*${F})`, 'gu')
const F_AFTER_SLASH = new RegExp(String.raw`\s*\/\s*${F}`, 'gu')
const ANY_C = new RegExp(C, 'u')
const ANY_F = new RegExp(F, 'gu')

function toCelsius(fahrenheit: string) {
  const celsius = ((Number(fahrenheit) - 32) * 5) / 9
  // Oven temperatures are round numbers; lower ones, like the inside of a roast, need to stay exact.
  return Number(fahrenheit) >= 250 ? Math.round(celsius / 5) * 5 : Math.round(celsius)
}

// Rewrites °F as °C, and drops the °F where the text already gives both.
export function fahrenheitToCelsius(text: string) {
  const single = text
    .replace(BOTH_F_FIRST, (_, _from, _to, inParentheses, afterSlash) => inParentheses ?? afterSlash)
    .replace(BOTH_C_FIRST, '$1')
  return (ANY_C.test(single) ? single.replace(F_AFTER_SLASH, '') : single).replace(
    ANY_F,
    (_, from: string, to?: string) => `${toCelsius(from)}${to ? `–${toCelsius(to)}` : ''} °C`,
  )
}
