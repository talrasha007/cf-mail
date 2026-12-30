export function imagePreferenceKey(email: string, domain: string) {
  return 'cfmail:images:' + email.toLowerCase() + ':' + domain;
}

export function readPreferences(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}
