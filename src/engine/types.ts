export type DifficultyTier =
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert'
  | 'extreme'
  | 'diabolical'
  | 'inhuman';

export const DIFFICULTY_ORDER: DifficultyTier[] = [
  'easy',
  'medium',
  'hard',
  'expert',
  'extreme',
  'diabolical',
  'inhuman',
];

export interface DifficultyMeta {
  id: DifficultyTier;
  label: string;
  tagline: string;
  seRange: string;
  accentLevel: number;
}

export const DIFFICULTY_META: Record<DifficultyTier, DifficultyMeta> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tagline: 'Singles & clean scans',
    seRange: 'SE 1.0–1.5',
    accentLevel: 1,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    tagline: 'Pointing pairs & naked/hidden pairs',
    seRange: 'SE 1.6–2.6',
    accentLevel: 2,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    tagline: 'Triples & quads',
    seRange: 'SE 2.7–3.4',
    accentLevel: 3,
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    tagline: 'X-Wing, Skyscraper, 2-String Kite & Empty Rectangle',
    seRange: 'SE 3.5–4.3',
    accentLevel: 4,
  },
  extreme: {
    id: 'extreme',
    label: 'Extreme',
    tagline: 'XY/XYZ/W-Wings, Swordfish, Unique Rectangles & BUG+1',
    seRange: 'SE 4.4–5.8',
    accentLevel: 5,
  },
  diabolical: {
    id: 'diabolical',
    label: 'Diabolical',
    tagline: 'Coloring, Jellyfish, X-Chains, XY-Chains & 3D Medusa',
    seRange: 'SE 5.9–7.4',
    accentLevel: 6,
  },
  inhuman: {
    id: 'inhuman',
    label: 'Inhuman',
    tagline: 'Forcing chains & nightmare-class logic',
    seRange: 'SE 7.5+',
    accentLevel: 7,
  },
};

export type TechniqueId =
  | 'full-house'
  | 'naked-single'
  | 'hidden-single'
  | 'pointing'
  | 'claiming'
  | 'naked-pair'
  | 'hidden-pair'
  | 'naked-triple'
  | 'hidden-triple'
  | 'naked-quad'
  | 'hidden-quad'
  | 'x-wing'
  | 'skyscraper'
  | 'two-string-kite'
  | 'empty-rectangle'
  | 'xy-wing'
  | 'xyz-wing'
  | 'w-wing'
  | 'swordfish'
  | 'unique-rectangle'
  | 'bug-plus-one'
  | 'simple-coloring'
  | 'jellyfish'
  | 'x-chain'
  | 'xy-chain'
  | 'medusa-3d'
  | 'forcing-chain'
  | 'nightmare';

export interface CellDigit {
  cell: number;
  digit: number;
}

export type CandidateHighlightRole =
  | 'primary'
  | 'secondary'
  | 'colorA'
  | 'colorB'
  | 'eliminate'
  | 'place';

export interface CandidateHighlight {
  cell: number;
  digit: number;
  role: CandidateHighlightRole;
}

export interface VisualLink {
  fromCell: number;
  toCell: number;
  kind: 'strong' | 'weak' | 'wing' | 'fish' | 'group';
  digit?: number;
}

export interface UnitHighlight {
  kind: 'row' | 'col' | 'box';
  index: number;
  role: 'base' | 'cover';
}

export interface WalkthroughStage {
  label: string;
  text: string;
}

export interface StepVisual {
  /** Cells that form the logical pattern (shown before revealing the answer). */
  evidenceCells?: number[];
  /** Secondary pattern cells (e.g. base or box bridge — never pure elimination targets). */
  supportCells?: number[];
  /** Target cells affected by placements or eliminations (revealed only at the final stage). */
  resultCells?: number[];
  candidateHighlights?: CandidateHighlight[];
  links?: VisualLink[];
  unitHighlights?: UnitHighlight[];
  walkthrough?: WalkthroughStage[];
  /** Concrete step-by-step deduction trace for forcing chains. */
  forcingTrace?: string[];
}

export interface SolveStep {
  technique: TechniqueId;
  name: string;
  tier: DifficultyTier;
  score: number;
  description: string;
  nudge?: string;
  focusCells: number[];
  secondaryCells: number[];
  digit?: number;
  placements: CellDigit[];
  eliminations: CellDigit[];
  visual?: StepVisual;
}

export interface GradeResult {
  solved: boolean;
  unique: boolean;
  tier: DifficultyTier;
  hardestTechnique: TechniqueId;
  hardestTechniqueName: string;
  maxStepScore: number;
  totalScore: number;
  seEstimate: number;
  clueCount: number;
  techniqueCounts: Partial<Record<TechniqueId, number>>;
  stepsCount: number;
}

export interface GeneratedPuzzle {
  id: string;
  puzzle: string; // 81 chars ('0' for empty, '1'-'9' for clue)
  solution: string; // 81 chars ('1'-'9')
  tier: DifficultyTier;
  grade: GradeResult;
  source: 'generated' | 'bank' | 'daily' | 'custom';
  seedLabel?: string;
}
