// True when the web app runs inside the Teufit Coach native shell (Capacitor), where store rules forbid purchase controls.
export const isNative = () => Boolean(globalThis.Capacitor?.isNativePlatform?.());
