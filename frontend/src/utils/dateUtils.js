// Restituisce la chiave YYYY-MM-DD in ora locale per un oggetto Date o stringa data.
export function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Restituisce una nuova Date impostata alle 00:00:00 locali del giorno indicato.
export function startOfDay(value) {
  const result = value instanceof Date ? new Date(value) : new Date(value)
  result.setHours(0, 0, 0, 0)
  return result
}

// Restituisce il lunedì alle 00:00:00 della settimana contenente la data indicata.
export function beginningOfWeek(value) {
  const result = startOfDay(value)
  const day = (result.getDay() + 6) % 7
  result.setDate(result.getDate() - day)
  return result
}

// Restituisce il primo giorno del mese alle 00:00:00 locali.
export function beginningOfMonth(value) {
  const result = startOfDay(value)
  result.setDate(1)
  return result
}

// Restituisce il 1° gennaio alle 00:00:00 locali dell'anno indicato.
export function beginningOfYear(value) {
  const result = startOfDay(value)
  result.setMonth(0, 1)
  return result
}
