import { expect, it, vi } from 'vitest';
import { profiles } from '../../profiles';
import type { Log } from '../../src/core/log';
import { applyPageSettings } from '../../src/core/page-settings';
import { findProfile } from '../../src/core/profile';

const setup = (saved?: string) => {
  const data = new Map(saved === undefined ? [] : [['k', saved]]);
  const log = { info: vi.fn(), error: vi.fn() };
  applyPageSettings({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } },
    [{ key: 'k', when: { preset: 'auto' }, set: { preset: 'custom', blur: 0 } }], log as unknown as Log);
  return { value: data.get('k'), log };
};

it("sets the page's settings until the player has chosen something", () => {
  expect(JSON.parse(setup().value!)).toEqual({ preset: 'custom', blur: 0 });
  expect(JSON.parse(setup('{"preset":"auto","sound":5}').value!)).toEqual({ preset: 'custom', blur: 0, sound: 5 });
  expect(setup('{"preset":"ultra","blur":1}').value).toBe('{"preset":"ultra","blur":1}');
});

it('leaves alone what it cannot read', () => {
  const { value, log } = setup('not json');
  expect(value).toBe('not json');
  expect(log.error).toHaveBeenCalled();
});

it('Voltane has a profile in the game, not on the pages around it', () => {
  expect(findProfile(profiles, 'https://playvoltane.com/play/?x=1')).toMatchObject({ id: 'voltane', eyePipeline: true, headCamera: true });
  expect(findProfile(profiles, 'https://playvoltane.com/garage')).toBeNull();
});

it('settings that are plain text', () => {
  const after = (saved: string | null) => {
    let value = saved;
    applyPageSettings({ getItem: () => value, setItem: (_, v) => { value = v; } }, [{ key: 'k', when: [''], set: '0' }], { info: vi.fn(), error: vi.fn() } as unknown as Log);
    return value;
  };
  expect([after(null), after(''), after('90')]).toEqual(['0', '0', '90']);
});
