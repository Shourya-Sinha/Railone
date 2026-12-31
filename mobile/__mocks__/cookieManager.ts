const CookieManager = {
  flush: jest.fn(async () => undefined),
  clearByName: jest.fn(async () => true),
  get: jest.fn(async () => ({})),
  set: jest.fn(async () => true),
};

export default CookieManager;
