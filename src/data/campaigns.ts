import type { ChallengeItem, RiseChapter } from '../core/types';

export const RISE_CHAPTERS: RiseChapter[] = [
  {
    id: 1,
    title: 'Rain on Brookside',
    clubId: 'ghl_milltown',
    opponentId: 'ghl_vancouver',
    weather: 'rain',
    stadiumId: 'rainy_club',
    format: 'hockey5s',
    speaker: 'Coach Gareth',
    role: 'Milltown Youth Boss',
    dialogue: 'The scouts from Rotterdam are watching from the clubhouse roof. Wet turf makes the ball fly—keep your stick low and own the circle.',
    objective: 'Score or assist a goal in the rain',
    completed: false,
  },
  {
    id: 2,
    title: 'First-Team Call-Up',
    clubId: 'ghl_milltown',
    opponentId: 'ghl_boston',
    weather: 'golden',
    stadiumId: 'national_centre',
    format: '11v11',
    speaker: 'Maya Chen',
    role: 'Club Captain',
    dialogue: 'You earned the #11 shirt. They play a heavy corner routine—watch the top battery and sprint the counter.',
    objective: 'Win the match and earn 7.5+ match rating',
    completed: false,
  },
  {
    id: 3,
    title: 'Neon Breakthrough',
    clubId: 'ghl_rotterdam',
    opponentId: 'ghl_antwerp',
    weather: 'night',
    stadiumId: 'neon_arena',
    format: '11v11',
    speaker: 'Henrik Van Der Berg',
    role: 'Agent',
    dialogue: 'Big transfer complete! Maasdelta vs Schelde under the floodlights. Show Europe your 3D lift and drag flick.',
    objective: 'Win the Derby or score from a Penalty Corner',
    completed: false,
  },
  {
    id: 4,
    title: 'World Cup Final',
    clubId: 'nat_ned',
    opponentId: 'nat_aus',
    weather: 'night',
    stadiumId: 'olympic_final',
    format: '11v11',
    speaker: 'National Head Coach',
    role: 'Lowlands Republic',
    dialogue: 'Sixty minutes for the World Cup trophy. Eighty thousand voices in the bowl. Put it in the top netting.',
    objective: 'Lift the International Cup',
    completed: false,
  },
];

export const INITIAL_CHALLENGES: ChallengeItem[] = [
  {
    id: 'ch_reverse',
    title: 'Reverse Rocket',
    description: 'Score a goal using a reverse hit or tomahawk inside the circle.',
    cadence: 'Daily',
    progress: 0,
    target: 1,
    xpReward: 250,
    rewardLabel: 'Neon Carbon Stick',
    completed: false,
  },
  {
    id: 'ch_shootout',
    title: 'Ice in the Veins',
    description: 'Win 3 attempts in Shootout Arena.',
    cadence: 'Daily',
    progress: 0,
    target: 3,
    xpReward: 300,
    rewardLabel: '+1 Squad Pack (Earnable)',
    completed: false,
  },
  {
    id: 'ch_clean_sheet',
    title: 'Fortress Turf',
    description: 'Keep a clean sheet on Pro difficulty or higher.',
    cadence: 'Weekly',
    progress: 0,
    target: 1,
    xpReward: 650,
    rewardLabel: 'Star Striker Sign-On',
    completed: false,
  },
  {
    id: 'ch_pc_flick',
    title: 'Battery Commander',
    description: 'Convert a Penalty Corner drag flick into the top corner.',
    cadence: 'Weekly',
    progress: 0,
    target: 1,
    xpReward: 500,
    rewardLabel: 'Gold Grip Tape',
    completed: false,
  },
];

export interface AcademyDrill {
  id: string;
  title: string;
  category: 'Rules' | 'Attack' | 'Set Piece' | 'Goalkeeping';
  summary: string;
  ruleTip: string;
  targetScore: number;
}

export const ACADEMY_DRILLS: AcademyDrill[] = [
  {
    id: 'drill_circle_rule',
    title: 'The Shooting Circle & Self-Pass',
    category: 'Rules',
    summary: 'Carry the ball into the 14.63m D-circle before shooting—shots from outside never count unless deflected inside.',
    ruleTip: 'FIH Rule 9: Goals are only valid when touched by an attacker inside the shooting circle.',
    targetScore: 3,
  },
  {
    id: 'drill_drag_flick',
    title: 'Penalty Corner Drag Flick',
    category: 'Set Piece',
    summary: 'Inject from the backline, trap at the top of the circle, and whip an accelerating drag flick past the rusher.',
    ruleTip: 'FIH Rule 13: First hit at a PC cannot cross the backboard above 460mm; flicks and scoops can go top shelf!',
    targetScore: 3,
  },
  {
    id: 'drill_3d_dribble',
    title: 'Indian Dribble & 3D Lift',
    category: 'Attack',
    summary: 'Chain V-drags and 3D stick lifts over sliding defenders without using the rounded backstick.',
    ruleTip: 'FIH Rule 9.11: Playing the ball with the rounded back of the stick is a foul.',
    targetScore: 4,
  },
  {
    id: 'drill_gk_wall',
    title: 'Goalkeeper Split & Reflexes',
    category: 'Goalkeeping',
    summary: 'Cut the angle down on incoming attackers and trigger split saves and kicker clearances.',
    ruleTip: 'FIH Rule 10: Inside the circle, the GK may use pads, kickers, and body to stop the ball.',
    targetScore: 4,
  },
];
