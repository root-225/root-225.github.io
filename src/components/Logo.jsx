// root225r01 mark: two pillars, a V, an inverted V and a base line, inside a ring.
// Coordinates are in a 100-unit box (y down). Shared with the 3D scene.
export const LOGO_SEGS = [
  [20, 18, 20, 70],
  [80, 18, 80, 70],
  [20, 18, 50, 83],
  [80, 18, 50, 83],
  [50, 29, 20, 70],
  [50, 29, 80, 70],
  [20, 89, 80, 89],
]
export const LOGO_RING = { cx: 50, cy: 53, r: 50 }

function Glyph({ className }) {
  return (
    <g className={className}>
      <circle cx={LOGO_RING.cx} cy={LOGO_RING.cy} r={LOGO_RING.r} pathLength="1" className="logo-ring" />
      {LOGO_SEGS.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} pathLength="1" style={{ '--i': i }} />
      ))}
    </g>
  )
}

/** Animated logo. `draw` traces the strokes on mount; glitch layers flicker periodically. */
export default function Logo({ className = 'size-10', draw = false, title = 'root225r01' }) {
  return (
    <svg
      viewBox="-4 -1 108 108"
      className={`logo ${draw ? 'logo--draw' : ''} ${className}`}
      role="img"
      aria-label={title}
      fill="none"
      strokeLinecap="square"
    >
      <Glyph className="logo-ghost logo-ghost--r" />
      <Glyph className="logo-ghost logo-ghost--c" />
      <Glyph className="logo-main" />
    </svg>
  )
}
