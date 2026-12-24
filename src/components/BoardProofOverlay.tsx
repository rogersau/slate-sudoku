import { COL_OF, ROW_OF, type VisualLink } from '../engine';

interface BoardProofOverlayProps {
  links: VisualLink[];
  snapToDigit?: boolean;
}

function getAnchorPoint(cell: number, digit: number | undefined, snapToDigit: boolean): [number, number] {
  const r = ROW_OF[cell]!;
  const c = COL_OF[cell]!;
  if (snapToDigit && digit && digit >= 1 && digit <= 9) {
    const subCol = (digit - 1) % 3;
    const subRow = Math.floor((digit - 1) / 3);
    const x = c * 100 + 6 + (subCol + 0.5) * (88 / 3);
    const y = r * 100 + 6 + (subRow + 0.5) * (88 / 3);
    return [x, y];
  }
  return [c * 100 + 50, r * 100 + 50];
}

export function BoardProofOverlay({ links, snapToDigit = true }: BoardProofOverlayProps) {
  if (links.length === 0) return null;

  return (
    <svg
      className="board-proof-svg"
      viewBox="0 0 900 900"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {links.map((link, idx) => {
        const [x1Raw, y1Raw] = getAnchorPoint(link.fromCell, link.digit, snapToDigit);
        const [x2Raw, y2Raw] = getAnchorPoint(link.toCell, link.digit, snapToDigit);
        const dx = x2Raw - x1Raw;
        const dy = y2Raw - y1Raw;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) return null;

        if (link.kind === 'group') {
          // Soft translucent capsule rail grouping 2-3 pointing/claiming positions (not a pairwise strong link!)
          return (
            <g key={idx} className="proof-link proof-link--group">
              <line x1={x1Raw} y1={y1Raw} x2={x2Raw} y2={y2Raw} />
            </g>
          );
        }

        const trim = snapToDigit && link.digit ? 14 : 20;
        const t = Math.min(0.4, trim / dist);
        const x1 = x1Raw + dx * t;
        const y1 = y1Raw + dy * t;
        const x2 = x2Raw - dx * t;
        const y2 = y2Raw - dy * t;

        return (
          <g key={idx} className={`proof-link proof-link--${link.kind}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            <circle cx={x1} cy={y1} r="4" />
            <circle cx={x2} cy={y2} r="4" />
          </g>
        );
      })}
    </svg>
  );
}
