export type HeadingRow = { key: string; heading: string }

export const newHeading = (heading = ''): HeadingRow => ({ key: crypto.randomUUID(), heading })

export const isHeading = <T extends object>(row: T | HeadingRow): row is HeadingRow => 'heading' in row

// The editor shows headings as rows of their own; the database stores the heading on each ingredient and step.
export function withHeadingRows<T extends object>(items: (T & { section: string | null })[]) {
  return items.flatMap(({ section, ...item }, index): (Omit<T, 'section'> | HeadingRow)[] => {
    const previous = index > 0 ? items[index - 1].section : null
    // An empty heading ends the group above, for items that follow it without one.
    return section === previous ? [item] : [newHeading(section ?? ''), item]
  })
}

export function withSections<T extends object>(rows: (T | HeadingRow)[]) {
  let section: string | null = null
  const items: (T & { section: string | null })[] = []
  for (const row of rows) {
    if (isHeading(row)) section = row.heading.trim() || null
    else items.push({ ...row, section })
  }
  return items
}

export function bySection<T extends { section: string | null }>(items: T[]) {
  const groups: { section: string | null; items: T[] }[] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.section === item.section) last.items.push(item)
    else groups.push({ section: item.section, items: [item] })
  }
  return groups
}
