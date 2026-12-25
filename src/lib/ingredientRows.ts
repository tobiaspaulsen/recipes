export type HeadingRow = { key: string; heading: string }

export const newHeading = (heading = ''): HeadingRow => ({ key: crypto.randomUUID(), heading })

export const isHeading = <T extends object>(row: T | HeadingRow): row is HeadingRow => 'heading' in row

// The editor shows headings as rows of their own; the database stores the heading on each ingredient.
export function withHeadingRows<T extends object>(ingredients: (T & { section: string | null })[]) {
  return ingredients.flatMap(({ section, ...ingredient }, index): (Omit<T, 'section'> | HeadingRow)[] => {
    const previous = index > 0 ? ingredients[index - 1].section : null
    // An empty heading ends the group above, for ingredients that follow it without one.
    return section === previous ? [ingredient] : [newHeading(section ?? ''), ingredient]
  })
}

export function withSections<T extends object>(rows: (T | HeadingRow)[]) {
  let section: string | null = null
  const ingredients: (T & { section: string | null })[] = []
  for (const row of rows) {
    if (isHeading(row)) section = row.heading.trim() || null
    else ingredients.push({ ...row, section })
  }
  return ingredients
}
