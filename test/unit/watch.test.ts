import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InstalledPackageData } from '@agenteca/cli/client';
import { Watch } from '../../src/watch';

const pdf = { identity: 'github.com/a/pdf', name: 'pdf', commit: 'c1' } as InstalledPackageData;

describe('looking at what is installed without being asked', () => {
  afterEach(() => vi.useRealTimers());

  it('looks once, again when something changes or after a while, and says only a danger', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const look = vi.fn(async (): Promise<string | undefined> => undefined);
    const say = vi.fn();
    const watch = new Watch(look, say);
    await watch.follow(undefined, []);
    expect(look).not.toHaveBeenCalled();
    await watch.follow(undefined, [pdf]);
    await watch.follow(undefined, [pdf]);
    expect(look).toHaveBeenCalledTimes(1);
    await watch.follow(undefined, [{ ...pdf, commit: 'c2' }]);
    await watch.follow('/other', [{ ...pdf, commit: 'c2' }]);
    expect(look).toHaveBeenCalledTimes(3);
    expect(say).not.toHaveBeenCalled();

    look.mockResolvedValue('Remove it.');
    vi.setSystemTime(Date.now() + 7 * 60 * 60 * 1000);
    await watch.follow('/other', [{ ...pdf, commit: 'c2' }]);
    await watch.follow('/other', [{ ...pdf, commit: 'c2' }]);
    expect(say.mock.calls).toEqual([['Remove it.']]);
    await watch.follow('/other', []);
    expect(say).toHaveBeenLastCalledWith(undefined);
  });

  it('tries again when it could not look', async () => {
    const look = vi.fn(async (): Promise<string | undefined> => undefined).mockRejectedValueOnce(new Error());
    const watch = new Watch(look, vi.fn());
    await watch.follow(undefined, [pdf]);
    await watch.follow(undefined, [pdf]);
    expect(look).toHaveBeenCalledTimes(2);
  });
});
