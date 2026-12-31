import Keychain from 'react-native-keychain';

const SERVICE = 'com.railone.auth.offline-mpin.v1';

/**
 * The mPIN is kept only in the device's native credential store, never in
 * AsyncStorage. Device-only accessibility is requested where supported. It is
 * written only after the API verifies mPIN sign-in and /auth/me confirms the session.
 */
export async function saveOfflineMpin(phone: string, mpin: string): Promise<boolean> {
  try {
    const result = await Keychain.setGenericPassword(phone, mpin, {
      service: SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return result !== false;
  } catch {
    return false;
  }
}

export async function readOfflineMpin(phone: string): Promise<string | null> {
  try {
    const credentials = await Keychain.getGenericPassword({ service: SERVICE });
    if (!credentials || credentials.username !== phone) return null;
    return credentials.password;
  } catch {
    return null;
  }
}

export async function verifyOfflineMpin(phone: string, mpin: string): Promise<boolean> {
  return (await readOfflineMpin(phone)) === mpin;
}

export async function clearOfflineMpin(): Promise<void> {
  await Keychain.resetGenericPassword({ service: SERVICE }).catch(() => false);
}
