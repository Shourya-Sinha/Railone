module.exports = {
  preset: '@react-native/jest-preset',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native|@react-navigation|@preeternal|lucide-react-native|react-native-svg|react-native-screens|react-native-safe-area-context|react-native-qrcode-svg)/)',
  ],
  moduleNameMapper: {
    '^@react-native-async-storage/async-storage$': '<rootDir>/__mocks__/asyncStorage.ts',
    '^@react-native-community/netinfo$': '<rootDir>/node_modules/@react-native-community/netinfo/jest/netinfo-mock.js',
    '^@preeternal/react-native-cookie-manager$': '<rootDir>/__mocks__/cookieManager.ts',
    '^react-native-keychain$': '<rootDir>/__mocks__/keychain.ts',
    '^lucide-react-native$': '<rootDir>/__mocks__/lucide.tsx',
  },
};
