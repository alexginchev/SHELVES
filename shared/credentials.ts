export const credentialCharacterMessage =
  "Use English letters (A-Z), numbers, and standard symbols for your email or username.";
export function credentialCharacterError(value: string) {
  return /[^\x20-\x7e]/.test(value) ? credentialCharacterMessage : "";
}
