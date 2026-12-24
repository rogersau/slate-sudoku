import type { DifficultyTier, TechniqueId } from '../engine/types';

export type AcademyCategory =
  | 'Locked numbers'
  | 'Patterns in one number'
  | 'Combining possibilities'
  | 'Chains & coloring';

export const ACADEMY_CATEGORIES: AcademyCategory[] = [
  'Locked numbers',
  'Patterns in one number',
  'Combining possibilities',
  'Chains & coloring',
];

export interface AcademyLesson {
  id: TechniqueId;
  title: string;
  shortTitle: string;
  tier: DifficultyTier;
  category: AcademyCategory;
  /** True when drills operate on one unambiguous digit so a single tap on a square submits the answer */
  isSingleDigitDrill: boolean;
  oneLiner: string;
  spotFastTip: string;
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  // 1. Locked numbers
  {
    id: 'pointing',
    title: 'Pointing Line',
    shortTitle: 'Pointing',
    tier: 'medium',
    category: 'Locked numbers',
    isSingleDigitDrill: true,
    oneLiner: 'All spots for a number in a box lie on one row or column.',
    spotFastTip:
      'Highlight a number to darken blocked lines, then check open boxes. When a box’s remaining spots sit in a straight line, clear that number from the rest of that row or column.',
  },
  {
    id: 'claiming',
    title: 'Claiming Line',
    shortTitle: 'Claiming',
    tier: 'medium',
    category: 'Locked numbers',
    isSingleDigitDrill: true,
    oneLiner: 'All spots for a number along a row or column fall inside one box.',
    spotFastTip:
      'Scan one row or column at a time with a number highlighted. If every remaining spot in that line lives in one 3×3 box, clear that number from the other squares in that box.',
  },
  {
    id: 'naked-pair',
    title: 'Naked Pair',
    shortTitle: 'Naked Pair',
    tier: 'medium',
    category: 'Locked numbers',
    isSingleDigitDrill: false,
    oneLiner: 'Two squares in a house only allow the exact same two numbers.',
    spotFastTip:
      'Look for twin 2-note squares inside the same row, column, or box. Those two numbers are taken, so remove them from every other square in that house.',
  },
  {
    id: 'hidden-pair',
    title: 'Hidden Pair',
    shortTitle: 'Hidden Pair',
    tier: 'medium',
    category: 'Locked numbers',
    isSingleDigitDrill: false,
    oneLiner: 'Two numbers only fit inside the same two squares of a house.',
    spotFastTip:
      'Inside a crowded box or line, check numbers that only have two spots left. If two different numbers share the exact same two squares, erase all other notes from those two squares.',
  },
  {
    id: 'naked-triple',
    title: 'Naked Triple',
    shortTitle: 'Naked Triple',
    tier: 'hard',
    category: 'Locked numbers',
    isSingleDigitDrill: false,
    oneLiner: 'Three squares in a house restrict themselves to three numbers combined.',
    spotFastTip:
      'The three squares don’t each need all three notes — patterns like {1,2}, {2,3}, {1,3} lock 1, 2, and 3 just as tightly.',
  },
  {
    id: 'hidden-triple',
    title: 'Hidden Triple',
    shortTitle: 'Hidden Triple',
    tier: 'hard',
    category: 'Locked numbers',
    isSingleDigitDrill: false,
    oneLiner: 'Three numbers are restricted to the same three squares in a house.',
    spotFastTip:
      'In a house with 5 empty squares, a Hidden Triple is simply the mirror image of a Naked Pair in the other 2 squares.',
  },

  // 2. Patterns in one number
  {
    id: 'x-wing',
    title: 'X-Wing',
    shortTitle: 'X-Wing',
    tier: 'expert',
    category: 'Patterns in one number',
    isSingleDigitDrill: true,
    oneLiner: 'Two rows restrict a number to the exact same two columns (or vice versa).',
    spotFastTip:
      'Highlight one number and look for two rows that each only have 2 spots left. When they line up into a rectangle, clear that number from the rest of those two columns.',
  },
  {
    id: 'swordfish',
    title: 'Swordfish',
    shortTitle: 'Swordfish',
    tier: 'extreme',
    category: 'Patterns in one number',
    isSingleDigitDrill: true,
    oneLiner: 'A 3×3 X-Wing: three rows confine a number to the same three columns.',
    spotFastTip:
      'Highlight one number and ignore rows with 4+ spots. Look for three rows with 2–3 spots that all stack neatly inside only three columns.',
  },
  {
    id: 'skyscraper',
    title: 'Skyscraper',
    shortTitle: 'Skyscraper',
    tier: 'expert',
    category: 'Patterns in one number',
    isSingleDigitDrill: true,
    oneLiner: 'Like a crooked X-Wing: two 2-spot lines aligned on one end, offset on the other.',
    spotFastTip:
      'When scanning for an X-Wing and one side lines up while the other misses by a column or two, check squares that share a house with both offset "roof" ends.',
  },
  {
    id: 'two-string-kite',
    title: '2-String Kite',
    shortTitle: '2-String Kite',
    tier: 'expert',
    category: 'Patterns in one number',
    isSingleDigitDrill: true,
    oneLiner: 'A 2-spot row and a 2-spot column pinched together inside one box.',
    spotFastTip:
      'Look for a box containing two spots for a number where one connects across a 2-spot row and the other drops down a 2-spot column. Check where their outer ends meet.',
  },
  {
    id: 'empty-rectangle',
    title: 'Empty Rectangle',
    shortTitle: 'Empty Rect',
    tier: 'expert',
    category: 'Patterns in one number',
    isSingleDigitDrill: true,
    oneLiner: 'An L-shaped box pattern paired with a 2-spot line outside the box.',
    spotFastTip:
      'Spot a box whose remaining candidates for a number hug one row and one column. Follow one arm out to a 2-spot line, then check where the far end crosses the box’s other arm.',
  },

  // 3. Combining possibilities
  {
    id: 'xy-wing',
    title: 'XY-Wing',
    shortTitle: 'XY-Wing',
    tier: 'extreme',
    category: 'Combining possibilities',
    isSingleDigitDrill: false,
    oneLiner: 'A 2-option pivot {A,B} connected to two wings {A,C} and {B,C} forces C.',
    spotFastTip:
      'Pick any 2-note square {A,B}. Check its box for {A,C}, then check its row or column for {B,C}. Any square reaching both wings loses C.',
  },
  {
    id: 'xyz-wing',
    title: 'XYZ-Wing',
    shortTitle: 'XYZ-Wing',
    tier: 'extreme',
    category: 'Combining possibilities',
    isSingleDigitDrill: false,
    oneLiner: 'Like an XY-Wing, except the pivot also carries C: {A,B,C}.',
    spotFastTip:
      'Look for a 3-note square {A,B,C} with one wing in its box and one wing on its row or column. The eliminated square always sits inside the pivot’s own box.',
  },
  {
    id: 'w-wing',
    title: 'W-Wing',
    shortTitle: 'W-Wing',
    tier: 'extreme',
    category: 'Combining possibilities',
    isSingleDigitDrill: false,
    oneLiner: 'Two identical 2-option squares {A,B} bridged by a 2-spot pair of A.',
    spotFastTip:
      'Spot two matching 2-note squares like {4,8} anywhere on the board, then highlight 4 (and 8) to see if a 2-spot line links them.',
  },
  {
    id: 'unique-rectangle',
    title: 'Unique Rectangle',
    shortTitle: 'Unique Rect',
    tier: 'extreme',
    category: 'Combining possibilities',
    isSingleDigitDrill: false,
    oneLiner: 'Three matching 2-option corners across two boxes rule out that pair in the 4th corner.',
    spotFastTip:
      'Check that the 4 corners span exactly 2 boxes (never 4). If three corners hold only {A,B}, remove A and B from the 4th corner so the puzzle keeps one unique answer.',
  },

  // 4. Chains & coloring
  {
    id: 'simple-coloring',
    title: 'Simple Coloring',
    shortTitle: 'Coloring',
    tier: 'diabolical',
    category: 'Chains & coloring',
    isSingleDigitDrill: true,
    oneLiner: 'Alternate blue and pink across 2-spot houses of one number to spot clashes or traps.',
    spotFastTip:
      'Highlight a number with several 2-spot houses and mentally alternate colors. Any square seeing both colors is ruled out; if two same-colored squares clash, that whole color is false.',
  },
  {
    id: 'x-chain',
    title: 'X-Chain',
    shortTitle: 'X-Chain',
    tier: 'diabolical',
    category: 'Chains & coloring',
    isSingleDigitDrill: true,
    oneLiner: 'An alternating solid–dashed–solid chain on a single number.',
    spotFastTip:
      'Skyscraper and 2-String Kite are short 3-link X-Chains. Keep alternating 2-spot links and shared-house links until both ends reach a common target.',
  },
  {
    id: 'xy-chain',
    title: 'XY-Chain',
    shortTitle: 'XY-Chain',
    tier: 'diabolical',
    category: 'Chains & coloring',
    isSingleDigitDrill: false,
    oneLiner: 'A chain of 2-option squares starting and ending with the same number.',
    spotFastTip:
      'An XY-Wing is a 3-square XY-Chain. Follow 2-option squares like dominoes: if the first isn’t Z, each neighbor tips the next until the far end must be Z.',
  },
  {
    id: 'medusa-3d',
    title: '3D Medusa',
    shortTitle: '3D Medusa',
    tier: 'diabolical',
    category: 'Chains & coloring',
    isSingleDigitDrill: false,
    oneLiner: 'Alternate blue and pink across both 2-option squares and 2-spot houses at once.',
    spotFastTip:
      'Start inside a tight cluster of 2-option squares and step out through 2-spot houses. Any candidate clashing with both colors is eliminated.',
  },
  {
    id: 'forcing-chain',
    title: 'Forcing Chains',
    shortTitle: 'Forcing Chain',
    tier: 'inhuman',
    category: 'Chains & coloring',
    isSingleDigitDrill: false,
    oneLiner: 'Follow singles from each choice in a square or pair until paths break or agree.',
    spotFastTip:
      'Pick a 2-option square whose values trigger immediate singles in several houses. Either one path hits a dead end, or both paths force the exact same square.',
  },
];

export const ACADEMY_LESSON_MAP: Partial<Record<TechniqueId, AcademyLesson>> = Object.fromEntries(
  ACADEMY_LESSONS.map((l) => [l.id, l])
);
