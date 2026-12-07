import { isNative } from './index';

describe('platform isNative', () => {
  afterEach(() => {
    delete globalThis.Capacitor;
  });

  it('is false in a browser, where there is no Capacitor', () => {
    delete globalThis.Capacitor;

    expect(isNative()).toBe(false);
  });

  it('is true inside the native shell', () => {
    globalThis.Capacitor = { isNativePlatform: () => true };

    expect(isNative()).toBe(true);
  });

  it('is false when Capacitor runs on the web platform', () => {
    globalThis.Capacitor = { isNativePlatform: () => false };

    expect(isNative()).toBe(false);
  });

  it('is false when Capacitor exists without isNativePlatform', () => {
    globalThis.Capacitor = {};

    expect(isNative()).toBe(false);
  });

  it('always answers a boolean', () => {
    globalThis.Capacitor = { isNativePlatform: () => 1 };

    expect(isNative()).toBe(true);
  });
});
