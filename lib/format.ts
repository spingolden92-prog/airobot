export const money = (n: number, locale = 'it-IT') =>
  n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const STATUS_LABEL: Record<string, string> = {
  pending: 'In attesa',
  approved: 'Approvato',
  rejected: 'Rifiutato',
  cancelled: 'Annullato',
}

export const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-600',
}
