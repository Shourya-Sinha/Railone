const credentials = new Map<string, { username: string; password: string }>();
const serviceOf = (options?: { service?: string }) => options?.service ?? 'default';

const Keychain = {
  ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: 'BiometryCurrentSet' },
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' },
  getSupportedBiometryType: jest.fn(async () => null),
  hasGenericPassword: jest.fn(async (options?: { service?: string }) => credentials.has(serviceOf(options))),
  setGenericPassword: jest.fn(async (username: string, password: string, options?: { service?: string }) => {
    credentials.set(serviceOf(options), { username, password });
    return { service: serviceOf(options), storage: 'mock' };
  }),
  getGenericPassword: jest.fn(async (options?: { service?: string }) => credentials.get(serviceOf(options)) ?? false),
  resetGenericPassword: jest.fn(async (options?: { service?: string }) => credentials.delete(serviceOf(options))),
};

export default Keychain;
