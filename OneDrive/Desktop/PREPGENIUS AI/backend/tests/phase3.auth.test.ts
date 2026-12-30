import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('Phase 3: Auth middleware protection, validation, OAuth URL & Supabase Auth registration/login', async (t) => {
  process.env.NODE_ENV = 'test';
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  // 1. Protected route rejects missing Bearer token
  const noAuthRes = await fetch(`${baseUrl}/auth/me`);
  assert.equal(noAuthRes.status, 401);
  const noAuthJson = (await noAuthRes.json()) as { success: boolean; code: string };
  assert.equal(noAuthJson.success, false);
  assert.equal(noAuthJson.code, 'UNAUTHORIZED');

  // 2. Protected route rejects forged token
  const badAuthRes = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: 'Bearer forged.jwt.token' },
  });
  assert.equal(badAuthRes.status, 401);
  const badAuthJson = (await badAuthRes.json()) as { success: boolean; code: string };
  assert.equal(badAuthJson.code, 'TOKEN_INVALID');

  // 3. Zod validation rejects weak password
  const weakPassRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Student',
      email: 'bad@example.com',
      password: '123',
    }),
  });
  assert.equal(weakPassRes.status, 400);
  const weakPassJson = (await weakPassRes.json()) as { code: string };
  assert.equal(weakPassJson.code, 'VALIDATION_ERROR');

  // 4. Google OAuth URL generation works
  const googleRes = await fetch(`${baseUrl}/auth/google`);
  assert.equal(googleRes.status, 200);
  const googleJson = (await googleRes.json()) as { success: boolean; data: { url: string } };
  assert.equal(googleJson.success, true);
  assert.ok(googleJson.data.url.includes('provider=google'));

  // 5. Real Supabase Auth invalid-credentials round-trip
  const badLoginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'nonexistent.qa.user@prepgenius.local',
      password: 'WrongPassword123!',
    }),
  });
  assert.equal(badLoginRes.status, 401);
  const badLoginJson = (await badLoginRes.json()) as { code: string };
  assert.equal(badLoginJson.code, 'INVALID_CREDENTIALS');

  // 6. Real Supabase Auth registration test (using unique throwaway email)
  const testEmail = `prepgenius.qa.${Date.now()}@gmail.com`;
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'QA Auth Student',
      email: testEmail,
      password: 'StrongPassword123!',
      targetExam: 'GATE CS',
    }),
  });
  if (regRes.status !== 201 && regRes.status !== 429 && regRes.status !== 503) {
    const errText = await regRes.text();
    assert.fail(`Unexpected status ${regRes.status}: ${errText}`);
  }
  if (regRes.status === 429 || regRes.status === 503) {
    const errJson = (await regRes.json().catch(() => ({}))) as { message?: string };
    t.diagnostic(`Supabase signup mailer deferred (${regRes.status}): ${errJson.message || 'SMTP rate limit'}`);
  }
  if (regRes.status === 201) {
    const regJson = (await regRes.json()) as {
      success: boolean;
      data: {
        user: { id: string };
        session: { accessToken: string; refreshToken: string } | null;
        requiresEmailConfirmation: boolean;
      };
    };
    assert.equal(regJson.success, true);
    assert.ok(regJson.data.user.id);

    if (regJson.data.session?.accessToken) {
      const token = regJson.data.session.accessToken;

      // Test /auth/me with verified JWT
      const meRes = await fetch(`${baseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as {
        success: boolean;
        data: { profile: { name: string; target_exam: string } };
      };
      assert.equal(meJson.data.profile.name, 'QA Auth Student');

      // Test PATCH /auth/profile
      const updRes = await fetch(`${baseUrl}/auth/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetExam: 'Updated Exam Goal' }),
      });
      assert.equal(updRes.status, 200);
      const updJson = (await updRes.json()) as {
        data: { profile: { target_exam: string } };
      };
      assert.equal(updJson.data.profile.target_exam, 'Updated Exam Goal');

      // Test refresh session
      const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: regJson.data.session.refreshToken }),
      });
      assert.equal(refreshRes.status, 200);

      // Test logout
      const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(logoutRes.status, 200);
    }
  }
});
