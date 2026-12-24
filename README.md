# Slate Sudoku

A minimalist, offline-first Sudoku Progressive Web App built for players who love clean dark-mode typography—but find commercial apps' "Extreme" difficulty too easy and want stronger visual cross-hatching.

**Live PWA:** [https://rogersau.github.io/slate-sudoku/](https://rogersau.github.io/slate-sudoku/) *(installable via "Add to Home Screen" on iOS & Android)*

## Key Features

### 1. Elimination Shading (Visual Cross-Hatching)
Highlight any digit (by tapping a filled cell on the board or a button on the circular number pad) and Slate Sudoku **darkens every row and column blocked by existing instances of that number**, making remaining valid candidate cells jump right off the grid.
- Switch scope anytime in the Palette drawer: **Rows & Cols**, **Rows, Cols & 3×3 Boxes**, or **Off**.
- Tune darkness intensity (**Subtle**, **Medium**, **Deep**) across all 6 color themes.

### 2. Genuinely Hard, Human-Logic-Graded Difficulties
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

### 3. Smart Step-by-Step Logical Hints
Tap the lightbulb to inspect the exact next human deduction on your current board (with highlighted pattern cells and an explanation of the technique), then tap **Apply**—or dismiss and solve it yourself.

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
