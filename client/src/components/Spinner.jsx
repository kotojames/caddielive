export default function Spinner() {
  return (
    <div className="flex justify-center items-center py-12">
      <div className="bg-white/90 backdrop-blur-md p-4 rounded-2xl shadow-lg border border-white/70">
        <div className="w-10 h-10 border-4 border-green-900 border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  );
}
