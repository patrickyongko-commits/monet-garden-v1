// One money format for the whole portal: "RM 1,234.50" (Malaysian grouping, always 2 decimals).
export const amount2 = (n: number | string | null | undefined) =>
  Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatRM = (n: number | string | null | undefined) => 'RM ' + amount2(n)
