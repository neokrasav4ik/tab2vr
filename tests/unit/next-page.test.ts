import { describe, expect, it } from 'vitest';
import { opensPage, type Navigate } from '../../src/core/next-page';

const at = 'https://game.test/menu';
const to = (url: string, more: Partial<Navigate> = {}, sameDocument = false) => opensPage({ cancelable: true, navigationType: 'push', hashChange: false, downloadRequest: null, formData: null, destination: { url, sameDocument }, ...more }, at);

describe('the next page opens inside this one', () => {
  it('another page of the site, and this one again', () => {
    expect(to('https://game.test/race')).toBe(true);
    expect(to(at, { navigationType: 'reload' })).toBe(true);
  });
  it('not what is no page of the site, or no new page at all', () => {
    expect(to('https://shop.test/')).toBe(false);
    expect(to('mailto:a@b.test')).toBe(false);
    expect(to(at + '#x', { hashChange: true })).toBe(false);
    expect(to('https://game.test/race', {}, true)).toBe(false);
    expect(to('https://game.test/a.zip', { downloadRequest: '' })).toBe(false);
    expect(to('https://game.test/race', { cancelable: false })).toBe(false);
    expect(to('https://game.test/race', { navigationType: 'traverse' })).toBe(false);
  });
});
