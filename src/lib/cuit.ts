/** Helpers de CUIT / CUIL (puros: se pueden usar en cliente y servidor) */

export function cuitDigits(v: string): string {
  return (v ?? "").replace(/\D/g, "");
}

export function cuitCheckDigit(first10: string): number {
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let s = 0;
  for (let i = 0; i < 10; i++) s += Number(first10[i]) * w[i];
  const r = 11 - (s % 11);
  return r === 11 ? 0 : r === 10 ? 9 : r;
}

export function isValidCuit(digits: string): boolean {
  if (!/^\d{11}$/.test(digits)) return false;
  return cuitCheckDigit(digits.slice(0, 10)) === Number(digits[10]);
}

export function formatCuit(digits: string): string {
  const d = cuitDigits(digits);
  if (d.length !== 11) return digits;
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}
