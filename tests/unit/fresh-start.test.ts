import { expect, it } from 'vitest';
import { againAt, calledBy } from '../../src/core/fresh-start';

it('againAt: only the page itself is started again, with the parts of its address that must stay', () => {
  const race = 'https://game.example/rally/?grade=off&stage=forest';
  expect(againAt(race, 'https://game.example/rally/', ['grade'])).toBe('https://game.example/rally/?grade=off');
  expect(againAt(race, 'https://game.example/rally/?grade=on', ['grade'])).toBe('https://game.example/rally/?grade=on');
  expect(againAt(race, 'https://game.example/rally/')).toBe('https://game.example/rally/');
  expect(againAt(race, 'https://game.example/')).toBeNull();
  expect(againAt(race, 'https://other.example/rally/')).toBeNull();
});

it('calledBy: the caller counts, not whoever called it', () => {
  const stack = ['Error', '    at FreshStart.fromGame (ext/inject.js:1:1)', '    at win.setTimeout (ext/inject.js:2:1)', '    at Ui.start (ext/inject.js:3:1)', '    at x (https://game.example/static/js/a.js:1:1)'].join('\n');
  expect(calledBy(stack, '/static/js/', 2)).toBe(false);
  expect(calledBy(stack, '/static/js/', 3)).toBe(true);
  expect(calledBy(undefined, '/static/js/', 0)).toBe(false);
});
