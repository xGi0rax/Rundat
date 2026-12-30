// Restituisce la chiave YYYY-MM-DD in ora locale per un oggetto Date o stringa data.
export function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Restituisce il lunedì alle 00:00:00 della settimana contenente la data indicata.
export function beginningOfWeek(value) {
  const result = value instanceof Date ? new Date(value) : new Date(value)
  const day = (result.getDay() + 6) % 7
  result.setDate(result.getDate() - day)
  result.setHours(0, 0, 0, 0)
  return result
}
