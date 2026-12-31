const values = new Map<string, string>();
const AsyncStorage = {
  getItem: jest.fn(async (key: string) => values.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { values.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { values.delete(key); }),
  clear: jest.fn(async () => { values.clear(); }),
};
export default AsyncStorage;
