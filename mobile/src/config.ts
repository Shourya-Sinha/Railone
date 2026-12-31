import AsyncStorage from '@react-native-async-storage/async-storage';

/** Android emulator -> host machine API; configure another HTTPS host in Sign in → API server. */
// export const DEFAULT_API_BASE_URL = 'http://10.0.2.2:4000/api';
export const DEFAULT_API_BASE_URL = 'https://andale-ideal-fisheries-philips.trycloudflare.com/api'
const STORAGE_KEY = 'railwayone.apiBaseUrl';
let apiBaseUrl = DEFAULT_API_BASE_URL;

function normalizeAndValidate(input: string): string {
  let value = input.trim().replace(/\/+$/, '');
  if (!value) throw new Error('Enter an API base URL.');
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Use an HTTP or HTTPS URL.');
    if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('The API URL cannot include credentials, a query, or a fragment.');
    if (parsed.protocol !== 'https:') {
      const host = parsed.hostname.toLowerCase();
      const octets = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)?.slice(1).map(Number);
      const validIpv4 = !!octets && octets.every((octet) => octet >= 0 && octet <= 255);
      const privateIpv4 = validIpv4 && (
        octets[0] === 10 ||
        octets[0] === 127 ||
        (octets[0] === 169 && octets[1] === 254) ||
        (octets[0] === 192 && octets[1] === 168) ||
        (octets[0] === 172 && octets[1]! >= 16 && octets[1]! <= 31)
      );
      const localOrPrivate = host === 'localhost' || host === '127.0.0.1' || host === '10.0.2.2' || privateIpv4;
      if (!localOrPrivate) throw new Error('Use HTTPS for non-local API servers.');
    }
    let pathname = parsed.pathname.replace(/\/+$/, '');
    if (!pathname || pathname === '/') pathname = '/api';
    else if (!pathname.endsWith('/api')) pathname = `${pathname}/api`;
    return `${parsed.protocol}//${parsed.host}${pathname}`;
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith('Use ') || error.message.startsWith('The API URL'))) throw error;
    throw new Error('Enter a valid API URL, for example https://your-server.example/api.');
  }
}

export async function initializeApiConfig(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved) apiBaseUrl = normalizeAndValidate(saved);
  } catch {
    apiBaseUrl = DEFAULT_API_BASE_URL;
  }
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export async function saveApiBaseUrl(input: string): Promise<string> {
  const normalized = normalizeAndValidate(input);
  await AsyncStorage.setItem(STORAGE_KEY, normalized);
  apiBaseUrl = normalized;
  return normalized;
}
