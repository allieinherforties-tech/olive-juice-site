/**
 * QA and staging accounts are test fixtures, not participants. The
 * prefix markers live in the local part of the email, so a prefix match
 * on the full address catches them. One list, one matcher — the nightly
 * engine and the manual rescue script both filter through here.
 */
const QA_EMAIL_PREFIXES = [
  "mae-qa2@",
  "staging-qa+burn48@",
  "qa-e2e-",
  "qa-coldload+",
] as const;

export function isQaEmail(email: string): boolean {
  const normalized = email.toLowerCase();
  return QA_EMAIL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}
