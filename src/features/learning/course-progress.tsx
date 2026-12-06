export function CourseProgress({ completed, total }: { completed: number; total: number }) {
  return <div className="space-y-2">
    <div className="flex justify-between gap-3 text-xs text-[#65716b]"><span>{completed} of {total} lessons completed</span>{total > 0 && <span>{Math.round(100 * completed / total)}%</span>}</div>
    {total > 0 && <progress aria-label="Course lesson completion" value={completed} max={total} className="block h-2 w-full overflow-hidden rounded-full accent-[#426b43]" />}
  </div>;
}
