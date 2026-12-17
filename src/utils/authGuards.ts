/** Frontend UX guard only. Backend verifies Firebase ID tokens and domain independently. */
export function isUniversityEmail(email?: string | null): boolean {
  return Boolean(email && /^[^@\s]+@bu\.ac\.th$/i.test(email.trim()));
}
