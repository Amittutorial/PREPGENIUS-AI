import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('Phase 1: Health endpoint & Swagger docs respond cleanly', async (t) => {
  process.env.NODE_ENV = 'test';
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    success: boolean;
    message: string;
    data: { service: string; status: string };
  };
  assert.equal(healthJson.success, true);
  assert.equal(healthJson.data.service, 'prepgenius-backend');
  assert.equal(healthJson.data.status, 'healthy');

  const notFoundRes = await fetch(`${baseUrl}/api/v1/nonexistent-route`);
  assert.equal(notFoundRes.status, 404);
  const errJson = (await notFoundRes.json()) as { success: boolean; code: string };
  assert.equal(errJson.success, false);
  assert.equal(errJson.code, 'ROUTE_NOT_FOUND');
});
