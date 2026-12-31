import Keychain from 'react-native-keychain';

const SERVICE = 'com.railone.auth.mpin';

export async function getDeviceBiometry() {
  try { return await Keychain.getSupportedBiometryType(); }
  catch { return null; }
}

export async function hasBiometricMpin(): Promise<boolean> {
  try { return await Keychain.hasGenericPassword({ service: SERVICE }); }
  catch { return false; }
}

export async function saveBiometricMpin(phone: string, mpin: string): Promise<boolean> {
  const result = await Keychain.setGenericPassword(phone, mpin, {
    service: SERVICE,
    accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    authenticationPrompt: { title: 'Enable biometric sign-in', cancel: 'Cancel' },
  });
  return result !== false;
}

/**
 * The OS biometric prompt protects this read. The returned mPIN stays in memory only
 * long enough to submit it to the server, which still verifies the credential and session.
 */
export async function unlockBiometricMpin(): Promise<{ phone: string; mpin: string } | null> {
  const credentials = await Keychain.getGenericPassword({
    service: SERVICE,
    authenticationPrompt: { title: 'Unlock mPIN', subtitle: 'Use your device biometrics to continue', cancel: 'Cancel' },
  });
  if (!credentials) return null;
  return { phone: credentials.username, mpin: credentials.password };
}

export async function clearBiometricMpin(): Promise<void> {
  await Keychain.resetGenericPassword({ service: SERVICE }).catch(() => false);
}
