/**
 * GolfThru18-style score indicator:
 * - Eagle or better: Gold circle
 * - Birdie: Red circle
 * - Par: Plain text
 * - Bogey: Blue square
 * - Double bogey or worse: Black square
 */
export default function ScoreBadge({ strokes, par, size = 'md' }) {
  if (!strokes || !par) {
    return <span className="text-gray-300 text-xs">—</span>;
  }

  const diff = strokes - par;
  const dims = size === 'sm' ? 'w-6 h-6 text-xs' : 'w-7 h-7 text-xs';

  if (diff <= -2) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-amber-400 text-white font-semibold ${dims}`}
        title="Eagle or better"
      >
        {strokes}
      </span>
    );
  }
  if (diff === -1) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-red-600 text-white font-semibold ${dims}`}
        title="Birdie"
      >
        {strokes}
      </span>
    );
  }
  if (diff === 0) {
    return (
      <span
        className={`inline-flex items-center justify-center text-gray-800 font-medium ${dims}`}
        title="Par"
      >
        {strokes}
      </span>
    );
  }
  if (diff === 1) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded bg-blue-600 text-white font-semibold ${dims}`}
        title="Bogey"
      >
        {strokes}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center rounded bg-gray-900 text-white font-semibold ${dims}`}
      title="Double bogey or worse"
    >
      {strokes}
    </span>
  );
}
