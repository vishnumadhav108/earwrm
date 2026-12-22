/**
 * The calendar date where the listener is, as yyyy-mm-dd. `toISOString()` would give the
 * UTC date, which is already tomorrow on an evening in the Americas.
 */
export function localDate(at: Date = new Date()): string {
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(at.getFullYear(), 4)}-${pad(at.getMonth() + 1, 2)}-${pad(at.getDate(), 2)}`;
}
