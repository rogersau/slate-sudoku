import type { DifficultyTier, TechniqueId } from '../engine/types';

export interface AcademyLesson {
  id: TechniqueId;
  title: string;
  shortTitle: string;
  tier: DifficultyTier;
  category: 'Intersections & Subsets' | 'Single-Digit Fish & Wings' | 'Multi-Digit Wings & Uniqueness' | 'Coloring & Chains';
  oneLiner: string;
  howItWorks: string;
  spotFastTip: string;
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'pointing',
    title: 'Locked Candidates (Pointing)',
    shortTitle: 'Pointing',
    tier: 'medium',
    category: 'Intersections & Subsets',
    oneLiner: 'All spots for a digit inside a 3×3 box line up on one row or column.',
    howItWorks:
      'When every candidate for a digit in a 3×3 box sits in a single row (or column), that box MUST place the digit in that line. Therefore no other cell on that line outside the box can hold that digit.',
    spotFastTip:
      'Highlight a digit to darken blocked rows & columns—then glance at each remaining open 3×3 box. Whenever its unshaded spots form a straight line, you have a pointing pair or triple.',
  },
  {
    id: 'claiming',
    title: 'Locked Candidates (Claiming)',
    shortTitle: 'Claiming',
    tier: 'medium',
    category: 'Intersections & Subsets',
    oneLiner: 'All spots for a digit along a row or column fall inside one 3×3 box.',
    howItWorks:
      'The mirror image of Pointing: if every candidate for a digit in a row (or column) falls inside a single 3×3 box, that line claims the digit for that box—eliminating it from the rest of the box.',
    spotFastTip:
      'With a digit highlighted, scan one row or column at a time. If all open spots in that line live inside a single 3×3 block, clear that digit from the box’s other two bands.',
  },
  {
    id: 'naked-pair',
    title: 'Naked Pair',
    shortTitle: 'Naked Pair',
    tier: 'medium',
    category: 'Intersections & Subsets',
    oneLiner: 'Two cells in a house share the exact same two candidates.',
    howItWorks:
      'If two cells in the same row, column, or box only allow {A, B}, one must be A and the other must be B. No other cell in that house can use A or B.',
    spotFastTip:
      'Scan houses with many filled clues for twin 2-digit pencil marks—especially right after auto-filling or updating notes.',
  },
  {
    id: 'hidden-pair',
    title: 'Hidden Pair',
    shortTitle: 'Hidden Pair',
    tier: 'medium',
    category: 'Intersections & Subsets',
    oneLiner: 'Two digits appear only inside the exact same two cells of a house.',
    howItWorks:
      'Even if those two cells carry extra pencil marks, the two restricted digits have nowhere else to go in that row, column, or box—so every other candidate inside those two cells can be stripped away.',
    spotFastTip:
      'When a box still looks cluttered, check digits that only have 2 candidate marks left in that box. If two different digits share the exact same 2 squares, prune everything else from them.',
  },
  {
    id: 'naked-triple',
    title: 'Naked Triple',
    shortTitle: 'Naked Triple',
    tier: 'hard',
    category: 'Intersections & Subsets',
    oneLiner: 'Three cells in a house restrict themselves to just three digits combined.',
    howItWorks:
      'Any three cells in a house whose combined candidate set has size 3—such as {1,2}, {2,3}, {1,3}—lock those three digits completely. Note that each cell does not need all three digits!',
    spotFastTip:
      'Look for houses with three bivalue or trivalue cells sharing overlapping digits—{AB}, {BC}, {AC} is the most common disguiser.',
  },
  {
    id: 'hidden-triple',
    title: 'Hidden Triple',
    shortTitle: 'Hidden Triple',
    tier: 'hard',
    category: 'Intersections & Subsets',
    oneLiner: 'Three digits are confined to the same three cells within a house.',
    howItWorks:
      'Just like a Hidden Pair scaled up: if digits A, B, and C only appear inside 3 specific cells of a row, column, or box, those 3 cells must contain A, B, and C—clearing all other candidates from them.',
    spotFastTip:
      'Count unsolved cells in a house: a Hidden Triple in a house of 5 open cells is the exact complement of a Naked Pair in the other 2 cells!',
  },
  {
    id: 'x-wing',
    title: 'X-Wing',
    shortTitle: 'X-Wing',
    tier: 'expert',
    category: 'Single-Digit Fish & Wings',
    oneLiner: 'A digit is limited to the same two columns in two rows (or vice versa).',
    howItWorks:
      'When two rows each have only 2 spots for digit D and they align on the exact same 2 columns, the 4 corners form an X-Wing rectangle. Because both columns MUST get their D from those two rows, D can be eliminated everywhere else in those two columns.',
    spotFastTip:
      'Highlight one digit at a time! Look for two rows that each have only 2 lit pencil marks—if they line up vertically into a rectangle, wipe that digit from the rest of both columns.',
  },
  {
    id: 'skyscraper',
    title: 'Skyscraper',
    shortTitle: 'Skyscraper',
    tier: 'expert',
    category: 'Single-Digit Fish & Wings',
    oneLiner: 'A crooked X-Wing: two strong pairs aligned on one end, offset on the other.',
    howItWorks:
      'Find two rows (or two columns) where digit D has exact 2 spots, with one end lined up in the same column (the base) and the other two ends offset (the roofs). Both base cells cannot be D simultaneously, so at least one roof MUST be D—eliminating D from any cell seeing both roofs.',
    spotFastTip:
      'Skyscrapers are WAY more common than X-Wings! Whenever you hunt for an X-Wing and notice one side lines up while the other side misses by 1–2 squares, immediately check cells that see both roof squares.',
  },
  {
    id: 'two-string-kite',
    title: '2-String Kite',
    shortTitle: '2-String Kite',
    tier: 'expert',
    category: 'Single-Digit Fish & Wings',
    oneLiner: 'A row pair and a column pair pinched together inside one shared 3×3 box.',
    howItWorks:
      'Take a strong pair for digit D in a row and another strong pair for D in a column, where one end of each pair sits in the same 3×3 box. Those two in-box cells can’t both be D, forcing at least one of the two free outer ends to be D—eliminating D at the cell where the two outer ends intersect.',
    spotFastTip:
      'With a digit highlighted, look for a 3×3 box containing two candidates in different rows/cols, where one shoots horizontally into a 2-cell row and the other shoots vertically into a 2-cell column.',
  },
  {
    id: 'empty-rectangle',
    title: 'Empty Rectangle',
    shortTitle: 'Empty Rect',
    tier: 'expert',
    category: 'Single-Digit Fish & Wings',
    oneLiner: 'An L-shaped box pattern paired with an outside strong link.',
    howItWorks:
      'When all candidates for D inside a 3×3 box fit inside one row + one column (leaving a 2×2 empty rectangle), pair it with a 2-cell strong link outside the box aligned with one arm of the L. Either the far end of the strong link is D, or the aligned end pushes the box’s D onto the other arm—either way eliminating D where they cross.',
    spotFastTip:
      'Look for boxes whose highlighted candidates hug two edges (an L or T shape). Follow one arm out to a conjugate pair in a row/col, then check the intersection with the box’s other arm.',
  },
  {
    id: 'xy-wing',
    title: 'XY-Wing (Y-Wing)',
    shortTitle: 'XY-Wing',
    tier: 'extreme',
    category: 'Multi-Digit Wings & Uniqueness',
    oneLiner: 'A bivalue pivot {X,Y} seeing two pincers {X,Z} and {Y,Z} forces Z.',
    howItWorks:
      'Pick a 2-candidate pivot cell {X,Y} that sees two other 2-candidate cells: one holding {X,Z} and one holding {Y,Z}. Whether the pivot turns out to be X or Y, one of the two pincers MUST become Z. Eliminate Z from any cell that sees both pincers.',
    spotFastTip:
      'Pick any bivalue cell {X,Y} as a candidate pivot. Look in its box for a pincer {X,Z}, then scan the pivot’s row/col for a matching {Y,Z}. That box+line geometry creates tons of overlap cells!',
  },
  {
    id: 'xyz-wing',
    title: 'XYZ-Wing',
    shortTitle: 'XYZ-Wing',
    tier: 'extreme',
    category: 'Multi-Digit Wings & Uniqueness',
    oneLiner: 'Like an XY-Wing, except the pivot itself also contains Z: {X,Y,Z}.',
    howItWorks:
      'A 3-candidate pivot {X,Y,Z} sees pincers {X,Z} and {Y,Z}. Every possible value of the pivot leaves Z in either the pivot or one of the two pincers. Therefore Z is eliminated from any cell seeing ALL THREE cells (always inside the pivot’s 3×3 box!).',
    spotFastTip:
      'Find a 3-candidate cell {X,Y,Z} that shares its box with a bivalue {X,Z} and its row/col with a bivalue {Y,Z}. Only the 1–2 cells in the pivot’s box along that line can be eliminated.',
  },
  {
    id: 'w-wing',
    title: 'W-Wing',
    shortTitle: 'W-Wing',
    tier: 'extreme',
    category: 'Multi-Digit Wings & Uniqueness',
    oneLiner: 'Two identical bivalue cells {A,B} bridged by a strong link on A (or B).',
    howItWorks:
      'Find two identical bivalue cells {A,B} anywhere on the board that don’t see each other. If a strong link (conjugate pair) on A has one end seeing the first {A,B} and the other end seeing the second {A,B}, then both cells cannot be A simultaneously—so at least one MUST be B, eliminating B from any cell seeing both.',
    spotFastTip:
      'One of the easiest Extreme weapons to spot! Spot any matching twin pairs like two {4,8} cells, then highlight 4 (then 8) to see if a 2-cell strong link connects their rows/cols/boxes.',
  },
  {
    id: 'swordfish',
    title: 'Swordfish',
    shortTitle: 'Swordfish',
    tier: 'extreme',
    category: 'Multi-Digit Wings & Uniqueness',
    oneLiner: 'A 3×3 X-Wing: 3 rows confine a digit to the exact same 3 columns.',
    howItWorks:
      'If 3 rows each have 2 or 3 candidates for digit D, and together all of them sit inside the exact same 3 columns, those 3 rows lock all 3 placements of D in those 3 columns—eliminating D from all other rows in those 3 columns.',
    spotFastTip:
      'Highlight a single digit and ignore rows with 4+ candidates. Look at the rows with 2–3 marks: if three of them stack into only 3 total columns, you’ve landed a Swordfish.',
  },
  {
    id: 'unique-rectangle',
    title: 'Unique Rectangle (Type 1)',
    shortTitle: 'Unique Rect',
    tier: 'extreme',
    category: 'Multi-Digit Wings & Uniqueness',
    oneLiner: 'Avoid a 4-corner deadly swap across 2 boxes to preserve uniqueness.',
    howItWorks:
      'Every valid Sudoku has a single unique solution. If 4 cells forming a rectangle across exactly 2 boxes have three corners restricted strictly to {A,B} and the fourth corner holds {A,B,+extras}, that fourth corner CANNOT be A or B—otherwise the rectangle could swap A↔B freely for two solutions.',
    spotFastTip:
      'Always verify the 4 corners span EXACTLY 2 boxes (not 4!). Three matching bivalue corners immediately point straight at the 4th roof corner to strip {A,B}.',
  },
  {
    id: 'simple-coloring',
    title: 'Simple Coloring (Trap & Wrap)',
    shortTitle: 'Coloring',
    tier: 'diabolical',
    category: 'Coloring & Chains',
    oneLiner: '2-color chains of conjugate pairs on one digit to catch Traps & Wraps.',
    howItWorks:
      'Follow strong links (houses with exact 2 spots for digit D) and alternate marking them Color A and Color B. Either EVERY A is true or EVERY B is true. If two same-colored cells see each other (Color Wrap), that entire color is false. If an uncolored cell sees both A and B (Color Trap), it loses D.',
    spotFastTip:
      'Highlight one digit with lots of 2-cell houses. Mentally tag pairs "On / Off / On / Off"—any candidate seeing both an On and an Off is instantly dead.',
  },
  {
    id: 'x-chain',
    title: 'X-Chain',
    shortTitle: 'X-Chain',
    tier: 'diabolical',
    category: 'Coloring & Chains',
    oneLiner: 'An alternating strong–weak–strong chain on a single digit.',
    howItWorks:
      'Unlike Simple Coloring, X-Chains can cross weak links (two peers in a house with 3+ candidates) between strong links! Start and end on strong links: if the start is OFF, the chain forces the end ON—so at least one endpoint MUST hold the digit, eliminating it from any common peer.',
    spotFastTip:
      'Skyscraper and 2-String Kite are just 3-link X-Chains! When those come up short, keep stepping: Strong → Weak → Strong → Weak → Strong.',
  },
  {
    id: 'xy-chain',
    title: 'XY-Chain',
    shortTitle: 'XY-Chain',
    tier: 'diabolical',
    category: 'Coloring & Chains',
    oneLiner: 'A chain of bivalue dominoes starting and ending with the same digit.',
    howItWorks:
      'Link any sequence of bivalue cells: (Z,A) — (A,B) — (B,C) — (C,Z). If the first cell isn’t Z, it forces A → B → C → Z at the far end. Thus one of the two endpoints MUST be Z, eliminating Z from every cell seeing both endpoints.',
    spotFastTip:
      'An XY-Wing is simply a 3-cell XY-Chain! On Diabolical boards packed with bivalue cells, pick a bivalue cell and mentally knock over dominoes until the starting digit pops back up.',
  },
  {
    id: 'medusa-3d',
    title: '3D Medusa Coloring',
    shortTitle: '3D Medusa',
    tier: 'diabolical',
    category: 'Coloring & Chains',
    oneLiner: '2-color BOTH bivalue cells AND conjugate pairs together across digits.',
    howItWorks:
      'Supercharges Simple Coloring into 3D: link both opposite candidates inside bivalue cells AND conjugate pairs in houses into two alternating truth sets (Cyan vs. Amber). Any candidate seeing both colors is eliminated; any color that contradicts itself or empties a cell is wiped out completely!',
    spotFastTip:
      'Think of 3D Medusa as coloring "digit+cell" pairs instead of just one digit. Start in a dense cluster of bivalue cells and expand outward through conjugate pairs.',
  },
  {
    id: 'forcing-chain',
    title: 'Forcing Chains & Nishio',
    shortTitle: 'Forcing Chain',
    tier: 'inhuman',
    category: 'Coloring & Chains',
    oneLiner: 'Test every candidate of a cell or pair—contradictions or agreements prove truth.',
    howItWorks:
      'On Inhuman boards, pick a bivalue cell {A,B} (or a conjugate pair) and trace singles from each option. If option A leads to a contradiction (Nishio), A is eliminated. If BOTH options A and B independently force the exact same cell/elimination downstream, that result is guaranteed true!',
    spotFastTip:
      'Pick a bivalue cell whose digits trigger immediate naked/hidden singles in multiple directions—short contradictions often appear within 4–6 placements.',
  },
];

export const ACADEMY_LESSON_MAP: Partial<Record<TechniqueId, AcademyLesson>> = Object.fromEntries(
  ACADEMY_LESSONS.map((l) => [l.id, l])
);

export const ACADEMY_CATEGORIES = [
  'Intersections & Subsets',
  'Single-Digit Fish & Wings',
  'Multi-Digit Wings & Uniqueness',
  'Coloring & Chains',
] as const;
