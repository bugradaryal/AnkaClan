/**
 * The data gives the squadron role as a number. Role 0 is the squadron leader (it matches the creator's id).
 * The rest follow War Thunder's rank order (Commander > Deputy > Officer > Sergeant > Private); the role counts in
 * the ANKA data (1, 1, 6, 10, 110) fit that, but StatShark does not document the codes. Fix them here if needed.
 */
const ROLE_LABELS: Record<number, string> = {
  0: 'Commander',
  1: 'Deputy',
  2: 'Officer',
  3: 'Sergeant',
  4: 'Er', // Private is the English name for this rank.
}

const ROLE_ORDER: Record<string, number> = {
  commander: 0,
  deputy: 1,
  'clan/deputy': 1,
  officer: 2,
  sergeant: 3,
  er: 4,
  private: 4,
}

export function roleLabel(role: number | string | null): string {
  if (role === null) return '-'
  if (typeof role === 'string') {
    const label = role.trim()
    if (!label) return '-'
    const normalized = label.toLowerCase()
    if (normalized === 'private') return 'Er'
    if (normalized === 'clan/deputy') return 'Deputy'
    return label
  }
  return ROLE_LABELS[role] ?? `Rank ${role}`
}

export function roleSortOrder(role: number | string | null): number | null {
  if (typeof role === 'number') return ROLE_LABELS[role] ? role : null
  if (typeof role !== 'string') return null
  return ROLE_ORDER[role.trim().toLowerCase()] ?? null
}
