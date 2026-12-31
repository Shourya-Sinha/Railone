import Keychain from 'react-native-keychain';
import { clearOfflineMpin, saveOfflineMpin, verifyOfflineMpin } from '../offlineAuth';

describe('device-only offline mPIN verifier', () => {
  beforeEach(async () => {
    await clearOfflineMpin();
    jest.clearAllMocks();
  });

  it('stores the verifier in the native keychain with device-only accessibility', async () => {
    await expect(saveOfflineMpin('9876543210', '246810')).resolves.toBe(true);
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith('9876543210', '246810', expect.objectContaining({
      service: 'com.railone.auth.offline-mpin.v1',
      accessible: 'AccessibleWhenUnlockedThisDeviceOnly',
    }));
    await expect(verifyOfflineMpin('9876543210', '246810')).resolves.toBe(true);
    await expect(verifyOfflineMpin('9876543210', '000000')).resolves.toBe(false);
    await expect(verifyOfflineMpin('9123456789', '246810')).resolves.toBe(false);
  });

  it('removes the offline verifier on request', async () => {
    await saveOfflineMpin('9876543210', '246810');
    await clearOfflineMpin();
    await expect(verifyOfflineMpin('9876543210', '246810')).resolves.toBe(false);
  });
});
