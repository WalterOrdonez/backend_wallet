/**
 * Enmascara el titular de un tercero: primer nombre e inicial del último apellido
 * (ej. "Walter Ordóñez" -> "Walter O."). Un nombre de una sola palabra se muestra tal cual.
 */
export function maskHolderName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0];
  const lastInitial = Array.from(words[words.length - 1])[0];
  return `${words[0]} ${lastInitial}.`;
}
