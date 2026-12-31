import Keychain from 'react-native-keychain';
import { clearBiometricMpin, hasBiometricMpin, saveBiometricMpin, unlockBiometricMpin } from '../biometricAuth';

describe('biometric mPIN storage adapter', () => {
  beforeEach(async () => {
    await clearBiometricMpin();
    jest.clearAllMocks();
  });

  it('stores the mPIN behind platform biometric access control and unlocks it only through keychain', async () => {
    expect(await saveBiometricMpin('9876543210', '246810')).toBe(true);
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith('9876543210', '246810', expect.objectContaining({
      accessControl: 'BiometryCurrentSet',
      accessible: 'AccessibleWhenUnlockedThisDeviceOnly',
    }));
    expect(await hasBiometricMpin()).toBe(true);
    expect(await unlockBiometricMpin()).toEqual({ phone: '9876543210', mpin: '246810' });
    expect(Keychain.getGenericPassword).toHaveBeenCalledWith(expect.objectContaining({ authenticationPrompt: expect.any(Object) }));
  });

  it('clears the stored biometric credential when requested', async () => {
    await saveBiometricMpin('9876543210', '246810');
    await clearBiometricMpin();
    expect(await hasBiometricMpin()).toBe(false);
  });
});
