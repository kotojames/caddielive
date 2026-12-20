export default function LoginBackdrop({ children }) {
  return (
    <div className="min-h-[calc(100vh-8.5rem)] flex items-center justify-center py-6">
      {/* Frosted blurred glass card over global GolfBackdrop */}
      <div className="relative z-10 w-full max-w-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -left-10 w-44 h-44 rounded-full blur-3xl opacity-35"
          style={{ backgroundColor: '#2d9ea3' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -right-10 w-44 h-44 rounded-full blur-3xl opacity-25"
          style={{ backgroundColor: '#6DBF67' }}
        />
        <div className="relative bg-black/45 backdrop-blur-2xl rounded-3xl shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-white/20 p-7 sm:p-8 text-white">
          {children}
        </div>
      </div>
    </div>
  );
}
