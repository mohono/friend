export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="card h-16 animate-pulse bg-surface"
          style={{ animationDelay: `${index * 60}ms` }}
        />
      ))}
    </div>
  );
}
