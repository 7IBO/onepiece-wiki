import { expect, test } from 'bun:test';
import { handleApiRequest } from '../server.ts';
import { buildCookie, newAnonymousSession } from '../session.ts';

const presign = async (nickname: string, ip: string): Promise<number> => {
  const res = await handleApiRequest(
    new Request('http://localhost/api/uploads/presign', {
      method: 'POST',
      headers: {
        cookie: buildCookie(newAnonymousSession(nickname)).split(';')[0]!,
        'x-forwarded-for': ip,
      },
      body: '{}',
    }),
  );
  return res.status;
};

test('an anonymous limit follows the address, not the nickname', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) statuses.push(await presign(`nick-${i}`, '203.0.113.7'));
  expect(statuses.slice(0, 20)).not.toContain(429);
  expect(statuses[20]).toBe(429);
  // The same nickname elsewhere has its own count.
  expect(await presign('nick-20', '203.0.113.8')).not.toBe(429);
});
