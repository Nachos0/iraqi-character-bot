import { getSetting, setSetting } from '../storage/database';

export type DirectRoastSettings = {
  directRoastMode: boolean;
  directRoastLevel: 0 | 1 | 2 | 3;
};

export async function getDirectRoastSettings(): Promise<DirectRoastSettings> {
  const [mode, level] = await Promise.all([
    getSetting('directRoastMode', 'false'),
    getSetting('directRoastLevel', '2'),
  ]);
  const parsedLevel = Math.max(0, Math.min(3, Number(level) || 0)) as 0 | 1 | 2 | 3;
  return {
    directRoastMode: mode === 'true',
    directRoastLevel: parsedLevel,
  };
}

export async function saveDirectRoastSettings(settings: DirectRoastSettings) {
  await Promise.all([
    setSetting('directRoastMode', settings.directRoastMode ? 'true' : 'false'),
    setSetting('directRoastLevel', String(settings.directRoastLevel)),
  ]);
}

export function shouldDisableDirectRoast(userMessage: string) {
  return /(stop|enough|serious|sad|depressed|لا تسب|لا تتجاوز|لا تتمادى|تعبت|ضايج|مكتئب|حزين|جدي|كافي)/i.test(userMessage);
}
