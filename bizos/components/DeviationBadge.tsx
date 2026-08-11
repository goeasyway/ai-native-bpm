export function DeviationBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="rounded bg-orange-100 px-2 py-0.5 text-xs text-orange-600">
      {count} 处偏差
    </span>
  )
}
