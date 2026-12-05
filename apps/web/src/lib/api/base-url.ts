const DEFAULT_API_URL = 'http://localhost:3000';

export function normalizeBaseUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return DEFAULT_API_URL;
  }
  const normalized = trimmed.replace(/\/+$/, '');
  return normalized || DEFAULT_API_URL;
}