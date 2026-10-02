import { afterEach, expect, it, vi } from 'vitest';
import { seedDatabase } from './api';

afterEach(() => vi.unstubAllGlobals());

it('seeds demo data through the company-pack endpoint', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Loaded' }), { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  await seedDatabase();
  expect(fetch).toHaveBeenCalledWith('/api/packs', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ packId: 'template', reset: true }),
  }));
});
