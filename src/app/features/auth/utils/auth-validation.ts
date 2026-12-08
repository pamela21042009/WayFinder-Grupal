export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email.length > 254) return false;
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain || localPart.length > 64 || localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) return false;
  return /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(localPart)
    && domain.split('.').every((label) => label.length > 0 && label.length <= 63 && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label))
    && domain.includes('.')
    && (domain.split('.').at(-1)?.length ?? 0) >= 2;
}

export function isValidDisplayName(value: string): boolean {
  const normalized = value.trim();
  return normalized.length >= 2 && normalized.length <= 80;
}

export function isValidUsername(value: string): boolean {
  return /^[a-zA-Z0-9._]{3,24}$/.test(value.trim());
}

export function isValidPassword(value: string): boolean {
  return value.length >= 8 && value.length <= 128
    && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && !/\s/.test(value);
}
