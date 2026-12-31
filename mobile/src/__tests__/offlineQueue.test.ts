import AsyncStorage from '@react-native-async-storage/async-storage';
import { createMutationId, readOfflineMutations, writeOfflineMutations, type OfflineMutation } from '../offlineQueue';

describe('offline mutation queue', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });

  it('generates a UUID v4 idempotency key', () => {
    expect(createMutationId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('persists mutations with account ownership and lifecycle state', async () => {
    const mutation: OfflineMutation = {
      id: createMutationId(),
      userId: 'account-a',
      operation: 'PROFILE_PATCH',
      payload: { name: 'Offline User' },
      createdAt: new Date().toISOString(),
      state: 'PENDING',
      attempts: 0,
    };
    await writeOfflineMutations([mutation]);
    await expect(readOfflineMutations()).resolves.toEqual([mutation]);
  });

  it('ignores malformed or unsupported stored operations instead of syncing them', async () => {
    await AsyncStorage.setItem('railwayone.offlineMutations.v1', JSON.stringify([
      { id: createMutationId(), userId: 'account-a', operation: 'UNKNOWN', payload: {}, createdAt: new Date().toISOString(), state: 'PENDING', attempts: 0 },
      { id: createMutationId(), userId: 'account-a', operation: 'PROFILE_PATCH', payload: [], createdAt: new Date().toISOString(), state: 'PENDING', attempts: 0 },
    ]));
    await expect(readOfflineMutations()).resolves.toEqual([]);
  });
});
