import { mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LockReading } from '../../src/lock';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'agenteca-lock-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('what changed since the last reading', () => {
  it('tells a change made elsewhere, once, and not what was just read', async () => {
    const file = path.join(dir, 'apm.lock.yaml');
    const lock = new LockReading(() => dir);
    lock.reading();
    expect(lock.changed()).toBe(false);

    await writeFile(file, 'one');
    expect(lock.changed()).toBe(true);
    expect(lock.changed()).toBe(false);

    // Written by the extension itself, which reads the lists again right after.
    await writeFile(file, 'two');
    lock.reading();
    expect(lock.changed()).toBe(false);

    // Written again with the same content, as a git checkout may do.
    await writeFile(file, 'two');
    expect(lock.changed()).toBe(false);

    await unlink(file);
    expect(lock.changed()).toBe(true);
  });

  it('has nothing to tell without a folder', () => {
    const lock = new LockReading(() => undefined);
    lock.reading();
    expect(lock.changed()).toBe(false);
  });
});
