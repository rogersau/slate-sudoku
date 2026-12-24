# Slate Sudoku

A minimalist, offline-first Sudoku Progressive Web App built for players who love clean dark-mode typography—but find commercial apps' "Extreme" difficulty too easy and want stronger visual cross-hatching.

**Live PWA:** [https://rogersau.github.io/slate-sudoku/](https://rogersau.github.io/slate-sudoku/) *(installable via "Add to Home Screen" on iOS & Android)*

## Key Features

### 1. High-Contrast Elimination Shading (Visual Cross-Hatching)
Tap any filled number on the board—or tap a digit on the number pad—and Slate Sudoku **darkens every impossible row, column, and 3×3 box** while lifting open candidate squares so valid spots jump straight off the grid (even at low phone brightness).
- Switch scope anytime in Settings (`⚙`): **Lines + boxes** (default), **Lines**, or **Off**, with a live preview.
- Choose **Normal** or **Strong** contrast across all 6 color themes.

### 2. Predictable, Friction-Free Controls
- **Tap a filled square** or **tap a keypad digit** (with no editable square selected) to inspect & shade—never accidentally arms placement.
- **Tap an empty square → tap a digit** to enter or replace; **long-press any keypad digit** to explicitly lock it for rapid multi-cell entry (or enable *Tap number to lock* in Settings).
- Unmistakable dashed **Notes mode** across the keypad, **Auto-fill notes** in the `•••` menu, and protected saves so Today’s puzzle or Academy practice never overwrites an unfinished game.

### 3. Genuinely Hard, Human-Logic-Graded Difficulties
Instead of faking difficulty by counting empty cells, Slate Sudoku includes a full **human-logic solver & difficulty grader** (`src/engine/humanSolver.ts`) implementing 25+ deductive techniques:

| Tier | SE Estimate | Techniques Required |
| --- | --- | --- |
| **Easy** | 1.0–1.5 | Full House, Hidden & Naked Singles |
| **Medium** | 1.6–2.6 | Locked Candidates (Pointing / Claiming), Naked & Hidden Pairs |
| **Hard** | 2.7–3.4 | Naked & Hidden Triples / Quads |
| **Expert** | 3.5–4.3 | X-Wing, Skyscraper, 2-String Kite, Empty Rectangle |
| **Extreme** | 4.4–5.8 | XY-Wing, XYZ-Wing, W-Wing, Swordfish, Unique Rectangles, BUG+1 |
| **Diabolical** | 5.9–7.4 | Simple Coloring (Trap & Wrap), Jellyfish, X-Chains, XY-Chains, 3D Medusa |
| **Inhuman** | 7.5+ | Cell & Unit Forcing Chains, Nishio Contradictions, Nightmare-class boards |

Upper-tier boards combine a verified puzzle bank with random symmetry-preserving **Sudoku isomorphisms** (digit relabeling, band/stack/row/column permutations, and transposition)—guaranteeing instant 0 ms startup and >1.2 trillion distinct visual grids per seed while strictly preserving uniqueness and logical tier.

### 3. Interactive Technique Academy & Visual Proof Coach
Master advanced Sudoku strategies directly inside the app—20 interactive lessons from **Pointing Pairs** and **X-Wing** up through **Skyscraper, 2-String Kite, Empty Rectangle, XY/XYZ/W-Wings, Swordfish, Unique Rectangles, Simple Coloring, X-Chains, XY-Chains, 3D Medusa, and Forcing Chains**:
- **Visual Walkthroughs**: Step through `1. Spot It → 2. Logic → 3. Result` on real verified boards with SVG strong/weak/wing connector links, unit highlights, and color-coded parity pips, plus a **Before / After** toggle.
- **Hands-On Practice Drills**: Every lesson deals freshly rotated/relabeled isomorphic snapshots where you spot and eliminate the target candidates yourself—using Slate Sudoku's elimination shading—tracking mastery across all 20 techniques.
- **Play Full Puzzle**: Launch a full 9×9 game guaranteed to require the technique you just studied.
- **Progressive 3-Stage In-Game Hints**: Tap 💡 for a spoiler-free **Nudge** (Stage 1) → **Visual Pattern & Links** (Stage 2) → **Full Proof & Apply** (Stage 3), with a `Learn ↗` shortcut straight into that technique's lesson.

### 4. Thoughtful Minimalist Play
- Floating borderless 9×9 grid with crisp 3×3 dividers and gapped inner hairlines
- 2×5 circular number pad with remaining counts and seamless cell-first / digit-first input
- Pencil marks with matching-candidate accenting and one-tap auto-fill candidates
- 6 color themes (*Slate Cyan*, *OLED Void*, *Pine Slate*, *Warm Graphite*, *Dusk Plum*, *Crisp Paper*)
- Deterministic **Daily Challenge** (Extreme / Diabolical, with an Inhuman Sunday boss)
- 81-character puzzle importer with automatic uniqueness verification & difficulty grading
- Full offline support via Service Worker & local persistence (zero ads, zero tracking)

## Development

```bash
npm install
npm run dev        # local dev server
npm run typecheck  # strict TypeScript check
npm test           # Vitest suite (solver soundness, bank verification, generator)
npm run build      # production PWA bundle in dist/
```

## License

MIT © 2026 James R
