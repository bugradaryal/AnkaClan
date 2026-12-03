export function chartDomain(values: Array<number | null | undefined>): [number, number] {
  const numbers = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  if (numbers.length === 0) return [0, 1]

  const max = Math.max(...numbers)
  const padding = Math.max(max * 0.05, 0.01)

  return [0, max + padding]
}
