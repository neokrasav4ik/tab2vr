import { describe, expect, it } from 'vitest';
import { NO_HEADSET, READY, refusal, startAdvice, VR_BUSY, VR_REFUSED, withoutPrivate } from '../../src/core/start-advice';

const fine = { secure: true, webxr: true, headset: true, views: 1, ready: true, flat: false, other: null, gpu: null };

describe('what to do before VR', () => {
  it('names the first thing to fix', () => {
    expect(startAdvice(fine)).toBe(READY);
    expect(startAdvice({ ...fine, headset: null })).toBe(READY);
    expect(startAdvice({ ...fine, headset: false })).toBe(NO_HEADSET);
    expect(startAdvice({ ...fine, ready: false })).toContain('start the game');
    expect(startAdvice({ ...fine, ready: false, flat: true })).toContain('without depth');
    expect(startAdvice({ ...fine, views: 0, ready: false })).toContain('No 3D scene');
    expect(startAdvice({ ...fine, webxr: false })).toContain('Chrome or Edge');
    expect(startAdvice({ ...fine, webxr: false, secure: false })).toContain('https');
    expect(startAdvice({ ...fine, ready: false, gpu: 'turn on the flag' })).toBe('Turn on the flag');
  });
  it('says what the page is made with', () => {
    const none = { ...fine, views: 0, ready: false };
    expect(startAdvice({ ...none, other: { name: 'Unity', how: 'other' } })).toContain('made with Unity');
    expect(startAdvice({ ...none, other: { name: null, how: 'other' } })).toContain('other than three.js');
    expect(startAdvice({ ...none, other: { name: null, how: 'worker' } })).toContain('background');
    expect(startAdvice({ ...none, other: { name: 'three.js', how: 'late' } })).toContain('reload');
  });
  it('explains a refusal of the browser', () => {
    expect(refusal(new DOMException('There is already an active, immersive XRSession.', 'InvalidStateError'), true)).toBe(VR_BUSY);
    expect(refusal(new DOMException('', 'NotAllowedError'), true)).toBe(VR_REFUSED);
    expect(refusal(new DOMException('', 'NotSupportedError'), false)).toBe(NO_HEADSET);
    expect(refusal(new DOMException('', 'NotSupportedError'), true)).toBeNull();
    expect(refusal(new Error('no answer in 40 s'), true)).toBeNull();
  });
});

describe('diagnostics', () => {
  it('say nothing about the player', () => {
    const text = JSON.stringify({ url: 'https://a.example/play', log: [
      'page error: fetch https://api.example/me?token=abcdefghijklmnop&u=den failed @ app.js:12',
      'unhandled rejection: {"mail":"den.k@mail.example.com"}', 'at file:///C:/Users/Den/game/index.html', 'C:\\Users\\Den\\x',
      'bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-def', 'wss://live.example/room/7#den', 'session visibility: visible-blurred', 'three r188',
    ] });
    const out = withoutPrivate(text), { log, url } = JSON.parse(out) as { log: string[]; url: string };
    expect(out).not.toMatch(/den|abcdefghijklmnop|eyJ/i);
    expect(url).toBe('https://a.example/play');
    expect(log[0]).toBe('page error: fetch https://api.example/me failed @ app.js:12');
    expect(log[5]).toBe('wss://live.example/room/7');
    expect(log.slice(6)).toEqual(['session visibility: visible-blurred', 'three r188']);
  });
});
