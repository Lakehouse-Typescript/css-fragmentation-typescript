export function positive(n: number, name: string) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError("Expected a positive " + name)
  return n
}

export function integer(n: number, name: string) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("Expected a positive integer " + name)
  return n
}
