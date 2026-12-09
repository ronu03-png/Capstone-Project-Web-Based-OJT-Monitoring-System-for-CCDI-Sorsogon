export function passwordChangeError(current: string, password: string, confirmation: string): string | null {
  if (!current) return "Enter your current password.";
  if (password.length < 8) return "Use at least 8 characters for your new password.";
  if (new TextEncoder().encode(password).length > 72) return "Your new password is too long (maximum 72 UTF-8 bytes).";
  if (password !== confirmation) return "The new passwords do not match.";
  if (password === current) return "Choose a password different from your current password.";
  return null;
}
