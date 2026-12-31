import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_API_BASE_URL, getApiBaseUrl, saveApiBaseUrl } from '../config';

describe('API URL configuration', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await saveApiBaseUrl(DEFAULT_API_BASE_URL);
  });

  it('normalizes the API path and persists only the server address', async () => {
    const saved = await saveApiBaseUrl('https://api.example.test');
    expect(saved).toBe('https://api.example.test/api');
    expect(getApiBaseUrl()).toBe(saved);
    expect(AsyncStorage.setItem).toHaveBeenLastCalledWith('railwayone.apiBaseUrl', saved);
  });

  it('allows local HTTP development endpoints', async () => {
    await expect(saveApiBaseUrl('http://10.0.2.2:4000/api')).resolves.toBe('http://10.0.2.2:4000/api');
    await expect(saveApiBaseUrl('http://192.168.1.20:4000')).resolves.toBe('http://192.168.1.20:4000/api');
    await expect(saveApiBaseUrl('http://172.31.1.20:4000')).resolves.toBe('http://172.31.1.20:4000/api');
    await expect(saveApiBaseUrl('http://127.0.0.2:4000')).resolves.toBe('http://127.0.0.2:4000/api');
  });

  it('requires HTTPS outside local development and rejects embedded credentials', async () => {
    await expect(saveApiBaseUrl('http://api.example.test')).rejects.toThrow('Use HTTPS');
    await expect(saveApiBaseUrl('http://172.32.1.20:4000')).rejects.toThrow('Use HTTPS');
    await expect(saveApiBaseUrl('https://user:secret@api.example.test')).rejects.toThrow('cannot include credentials');
  });
});
