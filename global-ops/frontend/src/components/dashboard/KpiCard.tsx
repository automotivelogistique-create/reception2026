interface KpiCardProps {
  icon: string
  iconBg: string
  iconColor: string
  label: string
  value: string | number
  subtext: string
  subtextColor?: string
}

export default function KpiCard({ icon, iconBg, iconColor, label, value, subtext, subtextColor = 'text-on-surface-variant' }: KpiCardProps) {
  return (
    <div className="bg-surface rounded-xl border border-outline-variant p-md shadow-sm flex items-center gap-md">
      <div className={`w-12 h-12 rounded-full ${iconBg} flex items-center justify-center shrink-0`}>
        <span className={`material-symbols-outlined ${iconColor} text-[24px]`} style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">{label}</p>
        <p className="text-2xl font-bold text-on-surface">{value}</p>
        <p className={`text-[10px] font-bold mt-0.5 ${subtextColor}`}>{subtext}</p>
      </div>
    </div>
  )
}
