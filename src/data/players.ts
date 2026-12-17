import type {
  PlayerAppearance,
  PlayerAttributes,
  PlayerPosition,
  PlayerProfile,
  PlayerTrait,
  RegionId,
} from '../core/types';
import { ALL_TEAMS } from './teams';

const FIRST_NAMES: Record<RegionId, string[]> = {
  Europe: ['Thijs', 'Jeroen', 'Arthur', 'Loïc', 'Niklas', 'Florian', 'Callum', 'Liam', 'Sander', 'Marnix', 'Bram', 'Lukas', 'Enzo', 'Gaspard', 'Daan', 'Hendrik'],
  Asia: ['Harman', 'Manpreet', 'Vivek', 'Sardar', 'Rizwan', 'Shahbaz', 'Tariq', 'Faisal', 'Kenji', 'Ren', 'Faizal', 'Razie', 'Minho', 'Jun', 'Dilpreet', 'Akash'],
  Oceania: ['Blake', 'Eddie', 'Aran', 'Lachlan', 'Mitchell', 'Trent', 'Kane', 'Hugo', 'Blair', 'Nic', 'Tom', 'Dylan', 'Corey', 'Sam', 'Jonty', 'Rory'],
  Americas: ['Matías', 'Lucas', 'Agustín', 'Nicolás', 'Tomás', 'Santiago', 'Tyler', 'Keegan', 'Gavin', 'Mateo', 'Sebastián', 'Mark', 'Brendan', 'Ramiro', 'Felipe', 'Ian'],
};

const LAST_NAMES: Record<RegionId, string[]> = {
  Europe: ['van Dijk', 'Bakker', 'De Bruyne', 'Hendrickx', 'Wellen', 'Peillat', 'Wallace', 'Ward', 'Vermeulen', 'Janssen', 'Keller', 'Bauer', 'Charlier', 'Dupont', 'Visser', 'Roper'],
  Asia: ['Singh', 'Prasad', 'Kumar', 'Dhillon', 'Abbasi', 'Mansoor', 'Qureshi', 'Butt', 'Tanaka', 'Sato', 'Saari', 'Jali', 'Kang', 'Park', 'Lakra', 'Toppo'],
  Oceania: ['Govers', 'Ockenden', 'Zalewski', 'Sharp', 'Whetton', 'Mitton', 'Beale', 'Craig', 'Inglis', 'Woods', 'Charter', 'Hayward', 'Lane', 'Russell', 'Tarrant', 'Wickham'],
  Americas: ['Vila', 'Paredes', 'Mazzilli', 'Toscani', 'Ibarra', 'Domene', 'Tupper', 'Pearson', 'Johnston', 'Fernández', 'Richter', 'Gómez', 'Bissett', 'Della Torre', 'Amoroso', 'Pazos'],
};

const SKIN_TONES = ['#F5D0B5', '#E8B896', '#D2996C', '#AD7449', '#7B4B2A', '#56321B'];
const HAIR_COLORS = ['#18181B', '#3F2817', '#713F12', '#CA8A04', '#9A3412', '#475569'];
const STICK_COLORS = ['#3DFFB8', '#F43F5E', '#38BDF8', '#FACC15', '#A855F7', '#F97316', '#FFFFFF'];
const GRIP_COLORS = ['#0F172A', '#3DFFB8', '#EC4899', '#FACC15', '#FFFFFF'];
const HAIR_STYLES: PlayerAppearance['hairStyle'][] = ['short', 'fade', 'bun', 'long', 'buzz'];
const BUILDS: PlayerAppearance['build'][] = ['lean', 'athletic', 'power'];

const POSITIONS_ORDER: PlayerPosition[] = ['GK', 'FB', 'CB', 'CB', 'FB', 'DM', 'CM', 'CM', 'Wing', 'CF', 'Wing'];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clampAttr(v: number): number {
  return Math.max(45, Math.min(99, Math.round(v)));
}

function buildAttributes(base: number, pos: PlayerPosition, isStar: boolean, isDragFlicker: boolean, rng: () => number): PlayerAttributes {
  const b = base + (isStar ? 6 : 0) + (rng() * 8 - 4);
  const isGK = pos === 'GK';
  const isDef = pos === 'CB' || pos === 'FB' || pos === 'DM';
  const isAtt = pos === 'CF' || pos === 'Wing' || pos === 'AM';

  return {
    pace: clampAttr(b + (pos === 'Wing' ? 8 : isGK ? -16 : 0) + (rng() * 6 - 3)),
    acceleration: clampAttr(b + (pos === 'Wing' || pos === 'CF' ? 7 : isGK ? -12 : 0) + (rng() * 6 - 3)),
    stamina: clampAttr(b + (pos === 'DM' || pos === 'CM' ? 8 : 0) + (rng() * 6 - 3)),
    dribbling: clampAttr(b + (isAtt ? 7 : isGK ? -24 : -2) + (rng() * 6 - 3)),
    skills3d: clampAttr(b + (isAtt ? 8 : isGK ? -28 : -4) + (rng() * 8 - 4)),
    passing: clampAttr(b + (pos === 'CM' || pos === 'DM' || pos === 'AM' ? 7 : 0) + (rng() * 6 - 3)),
    aerials: clampAttr(b + (pos === 'CB' || pos === 'DM' ? 8 : 0) + (rng() * 7 - 3)),
    hittingPower: clampAttr(b + (isAtt || pos === 'FB' ? 5 : 0) + (rng() * 7 - 3)),
    dragFlick: clampAttr(isDragFlicker ? b + 14 : b - 10 + (rng() * 8 - 4)),
    deflection: clampAttr(b + (pos === 'CF' ? 10 : isAtt ? 5 : -8) + (rng() * 6 - 3)),
    tackling: clampAttr(b + (isDef ? 10 : isAtt ? -10 : 0) + (rng() * 6 - 3)),
    positioning: clampAttr(b + (rng() * 6 - 3)),
    vision: clampAttr(b + (pos === 'CM' || pos === 'AM' ? 8 : 0) + (rng() * 6 - 3)),
    composure: clampAttr(b + (isStar ? 6 : 0) + (rng() * 6 - 3)),
    gkReflexes: clampAttr(isGK ? b + 11 : 35 + rng() * 15),
    gkPositioning: clampAttr(isGK ? b + 10 : 35 + rng() * 15),
    gkKicking: clampAttr(isGK ? b + 7 : 35 + rng() * 15),
  };
}

function generateAllPlayers(): PlayerProfile[] {
  const result: PlayerProfile[] = [];

  ALL_TEAMS.forEach((team, teamIdx) => {
    const rng = seededRandom(10007 + teamIdx * 97);
    const firstPool = FIRST_NAMES[team.region];
    const lastPool = LAST_NAMES[team.region];

    POSITIONS_ORDER.forEach((pos, slotIdx) => {
      const isStar = slotIdx === 9 || slotIdx === 10 || (slotIdx === 0 && team.tacticalIdentity === 'Iron Block');
      const isDragFlicker = slotIdx === 3 || slotIdx === 9 || (team.tacticalIdentity === 'Corner Powerhouse' && slotIdx === 2);
      const attrs = buildAttributes(team.rating, pos, isStar, isDragFlicker, rng);

      const traits: PlayerTrait[] = [];
      if (isDragFlicker && attrs.dragFlick >= 82) traits.push('Corner Specialist');
      if (pos === 'GK' && attrs.gkReflexes >= 82) traits.push('Wall');
      if (attrs.skills3d >= 84) traits.push('Silky 3D');
      if (attrs.hittingPower >= 84 && pos !== 'GK') traits.push('Reverse Rocket');
      if (attrs.stamina >= 86) traits.push('Engine');
      if (attrs.deflection >= 84) traits.push('Poacher');

      const overall =
        pos === 'GK'
          ? Math.round((attrs.gkReflexes * 0.4 + attrs.gkPositioning * 0.4 + attrs.gkKicking * 0.2))
          : Math.round(
              (attrs.pace + attrs.dribbling + attrs.passing + attrs.hittingPower + attrs.tackling + attrs.positioning + attrs.composure) / 7
            );

      const number = pos === 'GK' ? 1 : ((slotIdx * 3 + Math.floor(rng() * 3)) % 31) + 2;

      result.push({
        id: `p_${team.id}_${slotIdx}`,
        firstName: firstPool[(teamIdx * 7 + slotIdx * 3 + Math.floor(rng() * 4)) % firstPool.length],
        lastName: lastPool[(teamIdx * 5 + slotIdx * 4 + Math.floor(rng() * 5)) % lastPool.length],
        nationality: team.country,
        region: team.region,
        clubId: team.id,
        number,
        age: 19 + Math.floor(rng() * 14),
        position: pos,
        isDragFlicker,
        traits: traits.slice(0, 2),
        overall,
        attributes: attrs,
        appearance: {
          skinTone: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
          hairColor: HAIR_COLORS[Math.floor(rng() * HAIR_COLORS.length)],
          hairStyle: HAIR_STYLES[Math.floor(rng() * HAIR_STYLES.length)],
          stickColor: STICK_COLORS[Math.floor(rng() * STICK_COLORS.length)],
          gripColor: GRIP_COLORS[Math.floor(rng() * GRIP_COLORS.length)],
          helmetColor: team.kit.gkPrimary,
          shoeColor: rng() > 0.5 ? '#FFFFFF' : team.kit.accent,
          build: BUILDS[Math.floor(rng() * BUILDS.length)],
        },
      });
    });
  });

  return result;
}

export const ALL_PLAYERS: PlayerProfile[] = generateAllPlayers();

export function getTeamRoster(teamId: string): PlayerProfile[] {
  return ALL_PLAYERS.filter((p) => p.clubId === teamId);
}

export function getPlayerById(playerId: string): PlayerProfile | undefined {
  return ALL_PLAYERS.find((p) => p.id === playerId);
}
