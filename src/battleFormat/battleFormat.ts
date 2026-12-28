export const battleFormats = ["singles", "doubles"] as const;

export type BattleFormat = (typeof battleFormats)[number];

export const DEFAULT_BATTLE_FORMAT: BattleFormat = "singles";
export const BATTLE_FORMAT_STORAGE_KEY = "pokepilot:battle-format";

export function isBattleFormat(value: string | null): value is BattleFormat {
  return battleFormats.some((format) => format === value);
}

export function resolveBattleFormat(
  value: string | null | undefined,
): BattleFormat {
  const normalizedValue = value ?? null;

  return isBattleFormat(normalizedValue)
    ? normalizedValue
    : DEFAULT_BATTLE_FORMAT;
}
