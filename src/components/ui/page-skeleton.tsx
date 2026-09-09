export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid animate-pulse gap-3" aria-hidden="true">
      <div className="h-8 w-48 bg-paper-sunken" />
      <div className="h-4 w-80 max-w-full bg-paper-sunken" />
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-12 border border-line bg-paper-raised" />
      ))}
    </div>
  );
}
