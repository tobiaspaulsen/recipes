// Carries the count from Handle to Middag, since going back in history can't pass state along.
let count: number | null = null

export const justAdded = () => count

export function setJustAdded(next: number | null) {
  count = next
}
