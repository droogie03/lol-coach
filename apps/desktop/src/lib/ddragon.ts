let version = '15.8.1';
let versionFetched = false;

export async function initDDragon(): Promise<void> {
  if (versionFetched) return;
  versionFetched = true;
  try {
    const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    const versions = (await res.json()) as string[];
    if (versions[0]) version = versions[0];
  } catch {
    // keep fallback version
  }
}

export function getDDragonVersion(): string {
  return version;
}

const CDN = () => `https://ddragon.leagueoflegends.com/cdn/${version}`;

// Champion names that differ between Riot API and DDragon
const CHAMPION_EXCEPTIONS: Record<string, string> = {
  Wukong: 'MonkeyKing',
};

export function profileIconUrl(profileIconId: number): string {
  return `${CDN()}/img/profileicon/${profileIconId}.png`;
}

// Community Dragon rank emblem — full art
export function rankEmblemUrl(tier: string): string {
  const t = tier.toLowerCase();
  return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/ranked-emblems/emblem-${t}.png`;
}

// Alternative emblem URL — newer ranks (Emerald+) use _0 suffix in some CDN versions
export function rankEmblemAltUrl(tier: string): string {
  const t = tier.toLowerCase();
  return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/ranked-emblems/emblem-${t}_0.png`;
}

// Fallback: smaller crest (more reliable URL)
export function rankMiniCrestUrl(tier: string): string {
  const t = tier.toLowerCase();
  return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/ranked-mini-crests/${t}.png`;
}

export function championIconUrl(championName: string): string {
  const name = CHAMPION_EXCEPTIONS[championName] ?? championName;
  return `${CDN()}/img/champion/${name}.png`;
}

export function championSplashUrl(championName: string, skinNum = 0): string {
  const name = CHAMPION_EXCEPTIONS[championName] ?? championName;
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${name}_${skinNum}.jpg`;
}

export function itemIconUrl(itemId: number): string | null {
  if (!itemId || itemId === 0) return null;
  return `${CDN()}/img/item/${itemId}.png`;
}

// Summoner spell ID → DDragon filename
const SPELL_MAP: Record<string, string> = {
  '1':  'SummonerBoost',       // Cleanse
  '3':  'SummonerExhaust',     // Exhaust
  '4':  'SummonerFlash',       // Flash
  '6':  'SummonerHaste',       // Ghost
  '7':  'SummonerHeal',        // Heal
  '11': 'SummonerSmite',       // Smite
  '12': 'SummonerTeleport',    // Teleport
  '13': 'SummonerMana',        // Clarity
  '14': 'SummonerDot',         // Ignite
  '21': 'SummonerBarrier',     // Barrier
  '32': 'SummonerSnowball',    // Mark (ARAM)
  '39': 'SummonerSnowURFSnowball_Mark', // ARURF
};

export function spellIconUrl(spellId: string): string | null {
  const name = SPELL_MAP[spellId];
  if (!name) return null;
  return `${CDN()}/img/spell/${name}.png`;
}

// Primary path style info
export const RUNE_STYLES: Record<number, { name: string; color: string; shortName: string }> = {
  8000: { name: 'Precision',   color: '#c8a84b', shortName: 'PRC' },
  8100: { name: 'Domination',  color: '#c83030', shortName: 'DOM' },
  8200: { name: 'Sorcery',     color: '#7b45e8', shortName: 'SRC' },
  8300: { name: 'Inspiration', color: '#49d4c0', shortName: 'INS' },
  8400: { name: 'Resolve',     color: '#4a9b55', shortName: 'RES' },
};

// Rune style icon via DDragon
const STYLE_ICONS: Record<number, string> = {
  8000: 'perk-images/Styles/7201_Precision.png',
  8100: 'perk-images/Styles/7200_Domination.png',
  8200: 'perk-images/Styles/7202_Sorcery.png',
  8300: 'perk-images/Styles/7203_Whimsy.png',
  8400: 'perk-images/Styles/7204_Resolve.png',
};

export function runeStyleIconUrl(styleId: number): string | null {
  const path = STYLE_ICONS[styleId];
  if (!path) return null;
  return `https://ddragon.leagueoflegends.com/cdn/img/${path}`;
}

// Keystone rune ID → DDragon icon path
const KEYSTONE_ICONS: Record<number, string> = {
  // Precision  (IDs from DDragon runesReforged.json)
  8005: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png',
  8008: 'perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png',
  8021: 'perk-images/Styles/Precision/FleetFootwork/FleetFootwork.png',
  8010: 'perk-images/Styles/Precision/Conqueror/Conqueror.png',
  // Domination
  8112: 'perk-images/Styles/Domination/Electrocute/Electrocute.png',
  8124: 'perk-images/Styles/Domination/Predator/Predator.png',
  8128: 'perk-images/Styles/Domination/DarkHarvest/DarkHarvest.png',
  9923: 'perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png',
  // Sorcery
  8214: 'perk-images/Styles/Sorcery/SummonAery/SummonAery.png',
  8229: 'perk-images/Styles/Sorcery/ArcaneComet/ArcaneComet.png',
  8230: 'perk-images/Styles/Sorcery/PhaseRush/PhaseRush.png',
  // Inspiration
  8351: 'perk-images/Styles/Inspiration/GlacialAugment/GlacialAugment.png',
  8360: 'perk-images/Styles/Inspiration/UnsealedSpellbook/UnsealedSpellbook.png',
  8369: 'perk-images/Styles/Inspiration/FirstStrike/FirstStrike.png',
  // Resolve
  8437: 'perk-images/Styles/Resolve/GraspOfTheUndying/GraspOfTheUndying.png',
  8439: 'perk-images/Styles/Resolve/VeteranAftershock/VeteranAftershock.png',
  8465: 'perk-images/Styles/Resolve/Guardian/Guardian.png',
};

export function keystoneIconUrl(runeId: number): string | null {
  const path = KEYSTONE_ICONS[runeId];
  if (!path) return null;
  return `https://ddragon.leagueoflegends.com/cdn/img/${path}`;
}

export interface ParsedRunes {
  primaryStyle: number;
  secondaryStyle: number;
  keystone: number;
}

export function parseRunes(runes: unknown): ParsedRunes | null {
  if (!runes || typeof runes !== 'object') return null;
  const r = runes as Record<string, unknown>;
  const styles = r['styles'] as Array<Record<string, unknown>> | undefined;
  if (!styles || styles.length < 2) return null;
  const primary = styles[0];
  const secondary = styles[1];
  const selections = primary?.['selections'] as Array<Record<string, unknown>> | undefined;
  const keystone = (selections?.[0]?.['perk'] as number) ?? 0;
  return {
    primaryStyle: (primary?.['style'] as number) ?? 0,
    secondaryStyle: (secondary?.['style'] as number) ?? 0,
    keystone,
  };
}
