import { scaleQuantity } from './scale'
import type { PlannedDinner } from './useDinnerPlan'
import type { Ingredient, ShoppableRecipe } from './useRecipes'

export type CombinedIngredient = Pick<Ingredient, 'name' | 'quantity' | 'quantityMax' | 'unit'> & {
  key: string
  dinners: PlannedDinner[]
}

// Units that measure the same thing. All others are only added to themselves.
const SAME_AS = new Map<string | null, { unit: string | null; factor: number }>([
  ['kg', { unit: 'g', factor: 1000 }],
  ['l', { unit: 'dl', factor: 10 }],
  ['stk', { unit: null, factor: 1 }],
])

// Adds up ingredients with the same name. Amounts that can't be added, such as "1 boks" and "400 g", stay as rows next to each other.
export function combineIngredients(dinners: PlannedDinner[], recipes: Map<string, ShoppableRecipe>) {
  const byName = new Map<string, Map<string, CombinedIngredient>>()
  for (const dinner of dinners) {
    const recipe = recipes.get(dinner.recipeId)
    if (!recipe) continue
    for (const { name, quantity, quantityMax, unit } of recipe.ingredients) {
      const { unit: sumUnit, factor } = SAME_AS.get(unit) ?? { unit, factor: 1 }
      const amount = (value: number) => scaleQuantity(value, recipe.servings, dinner.servings) * factor
      const low = quantity === null ? null : amount(quantity)
      const high = quantityMax === null ? null : amount(quantityMax)

      const nameKey = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb')
      const rows = byName.get(nameKey) ?? new Map<string, CombinedIngredient>()
      byName.set(nameKey, rows)
      const key = `${nameKey}|${low === null ? 'uten mengde' : (sumUnit ?? '')}`
      const row = rows.get(key)
      if (!row) {
        rows.set(key, { key, name: name.trim(), quantity: low, quantityMax: high, unit: sumUnit, dinners: [dinner] })
        continue
      }
      if (low !== null && row.quantity !== null) {
        if (high !== null || row.quantityMax !== null) row.quantityMax = (row.quantityMax ?? row.quantity) + (high ?? low)
        row.quantity += low
      }
      if (!row.dinners.includes(dinner)) row.dinners.push(dinner)
    }
  }
  return [...byName.values()].flatMap((rows) => [...rows.values()])
}
