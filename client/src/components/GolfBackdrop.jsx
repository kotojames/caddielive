import { useLocation } from 'react-router-dom';

export default function GolfBackdrop() {
  const location = useLocation();
  const isPosterPage = location.pathname === '/' || /^\/(live|leaderboard)(\/|$)/.test(location.pathname);

  if (isPosterPage) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-white no-print print:hidden"
      >
        <div className="absolute inset-0 bg-white" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-black no-print print:hidden"
    >
      {/* Full-viewport blurred golf course image */}
      <img
        src="/login-bg.jpg"
        alt=""
        className="w-full h-full object-cover scale-[1.08] blur-[8px] brightness-[0.55] sm:object-cover md:object-cover"
      />

      {/* Black blurred veil over the golf course image */}
      <div
        className="absolute inset-13 backdrop-blur-sm"
        style={{
          background:
            'linear-gradient(135deg, rgba(238, 231, 231, 0.72) 0%, rgba(210, 212, 212, 0.58) 50%, rgba(249, 245, 245, 0.76) 100%)',
        }}
      />

      {/* Subtle dark ambient accents */}
      <div
        className="absolute -top-24 -left-20 w-80 h-80 rounded-full blur-3xl opacity-35"
        style={{ backgroundColor: '#8f9697' }}
      />
      <div
        className="absolute -bottom-24 -right-20 w-96 h-96 rounded-full blur-3xl opacity-30"
        style={{ backgroundColor: '#5a7a7a' }}
      />
    </div>
  );
}
