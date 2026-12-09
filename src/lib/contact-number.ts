export function contactNumberError(value: string): string | null {
  if (!value) return null; // Company contact details remain optional.
  if (!/^[0-9]+$/.test(value)) return "Use numbers only (0–9), without spaces or special characters.";
  if (value.length !== 11) return "Enter exactly 11 digits.";
  return null;
}
