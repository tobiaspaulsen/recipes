import type { RecipeSummary } from '../lib/useRecipes'

export function RecipeMeta({ minutes, tags }: Pick<RecipeSummary, 'minutes' | 'tags'>) {
  if (minutes === null && tags.length === 0) return null
  return (
    <span className="recipe-meta">
      {minutes !== null && <strong>{minutes} min</strong>} {tags.join(', ').toLocaleLowerCase('nb')}
    </span>
  )
}
