import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isAllowedHost, resolveSafeFilePath } from '../server.js';

describe('server.js Security Boundaries', () => {
  let tmpRoot: string;
  let distDir: string;

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'stp-server-test-'));
    distDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(distDir, '.git'), { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html></html>');
    fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("ok");');
    fs.writeFileSync(path.join(distDir, '.git', 'HEAD'), 'ref: refs/heads/main');
    fs.writeFileSync(path.join(tmpRoot, 'secret.txt'), 'secret');
  });

  afterAll(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('enforces loopback-only Host header allowlist (DNS Rebinding protection)', () => {
    expect(isAllowedHost('localhost:3000', 3000)).toBe(true);
    expect(isAllowedHost('127.0.0.1:3000', 3000)).toBe(true);
    expect(isAllowedHost('[::1]:3000', 3000)).toBe(true);
    expect(isAllowedHost('evil.example.com:3000', 3000)).toBe(false);
    expect(isAllowedHost('', 3000)).toBe(false);
  });

  it('serves root index.html and valid dist assets while returning 404 for missing static assets', async () => {
    const rootRes = await resolveSafeFilePath('/', distDir);
    expect(rootRes.status).toBe(200);
    expect(rootRes.filePath?.endsWith('index.html')).toBe(true);

    const jsRes = await resolveSafeFilePath('/assets/app.js', distDir);
    expect(jsRes.status).toBe(200);

    // Missing file with extension must return true 404 (not 200 HTML)
    const missingAsset = await resolveSafeFilePath('/assets/missing.js', distDir);
    expect(missingAsset.status).toBe(404);
  });

  it('blocks traversal, dot-segments, backslashes, null bytes, and NTFS colons', async () => {
    expect((await resolveSafeFilePath('/.git/HEAD', distDir)).status).toBe(403);
    expect((await resolveSafeFilePath('/%2e%2e/secret.txt', distDir)).status).toBe(403);
    expect((await resolveSafeFilePath('/../secret.txt', distDir)).status).toBe(403);
    expect((await resolveSafeFilePath('/index.html::$DATA', distDir)).status).toBe(400);
    expect((await resolveSafeFilePath('/index.html%00.png', distDir)).status).toBe(400);
    expect((await resolveSafeFilePath('/..\\secret.txt', distDir)).status).toBe(400);
    expect((await resolveSafeFilePath('/%5csecret.txt', distDir)).status).toBe(400);
  });
});
