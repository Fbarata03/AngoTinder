/** First letter for avatar placeholders. Safe for empty or missing names (some accounts have none). */
export function initialOf(name?: string | null): string {
  const first = (name || "").trim().charAt(0);
  return first ? first.toUpperCase() : "?";
}

/** Stable small index from a name, for picking a placeholder colour. */
export function nameIndex(name: string | null | undefined, modulo: number): number {
  return ((name || "").charCodeAt(0) || 0) % modulo;
}
