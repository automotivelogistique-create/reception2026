interface Activity {
  type: string
  message: string
  time_ago: string
}

interface ActivityFeedProps {
  activities: Activity[]
}

const typeConfig: Record<string, { icon: string; bg: string; color: string }> = {
  completed: { icon: 'check_circle', bg: 'bg-green-100', color: 'text-green-600' },
  alert: { icon: 'error', bg: 'bg-red-100', color: 'text-red-600' },
  stock: { icon: 'inventory_2', bg: 'bg-gray-100', color: 'text-gray-600' },
  person: { icon: 'person_add', bg: 'bg-blue-100', color: 'text-blue-600' },
}

export default function ActivityFeed({ activities }: ActivityFeedProps) {
  return (
    <div className="bg-surface rounded-xl border border-outline-variant/40 p-5 shadow-sm flex flex-col gap-3 h-full">
      <h3 className="text-sm font-bold text-on-surface">Activité Récente</h3>

      <div className="flex-1 space-y-0 overflow-y-auto">
        {activities.length === 0 && (
          <p className="text-xs text-on-surface-variant py-4 text-center">Aucune activité récente</p>
        )}
        {activities.map((activity, idx) => {
          const cfg = typeConfig[activity.type] || { icon: 'circle', bg: 'bg-surface-container', color: 'text-on-surface-variant' }
          return (
            <div key={idx} className="flex gap-3 py-3 border-b border-outline-variant/20 last:border-b-0">
              <div className={`w-8 h-8 rounded-full ${cfg.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                <span className={`material-symbols-outlined text-[18px] ${cfg.color}`}>{cfg.icon}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm text-on-surface leading-snug">{activity.message}</p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">{activity.time_ago}</p>
              </div>
            </div>
          )
        })}
      </div>

      <button className="w-full text-xs font-semibold text-primary py-2 rounded-lg hover:bg-primary-fixed transition-colors mt-auto">
        Journal complet →
      </button>
    </div>
  )
}
