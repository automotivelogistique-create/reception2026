import { useState, useEffect } from 'react'
import { api } from '@/services/api'
import type { DashboardStats } from '@/types'
import KpiCard from '@/components/dashboard/KpiCard'
import ProductionLineCard from '@/components/dashboard/ProductionLineCard'
import ActivityFeed from '@/components/dashboard/ActivityFeed'

const dayLabels = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM']

const kpiConfig = [
  { icon: 'package_2', iconBg: 'bg-primary-container/10', iconColor: 'text-primary', label: 'COMMANDES ACTIVES', key: 'active_orders' as const, subtext: '+12% vs hier', subtextColor: 'text-on-tertiary-container' },
  { icon: 'warning', iconBg: 'bg-error-container/10', iconColor: 'text-error', label: 'ARTICLES EN RETARD', key: 'delayed_items' as const, subtext: 'Action requise', subtextColor: 'text-error' },
  { icon: 'bolt', iconBg: 'bg-tertiary-container/10', iconColor: 'text-on-tertiary-container', label: 'EFFICACITÉ GLOBALE', key: 'global_efficiency' as const, subtext: 'Optimal', subtextColor: 'text-on-tertiary-container' },
]

export default function DashboardPage() {
  const [data, setData] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.dashboard.stats()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-on-surface-variant text-sm">Chargement...</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-on-surface-variant text-sm">Erreur de chargement</p>
      </div>
    )
  }

  const maxTrend = Math.max(...data.weekly_trend.map(d => d.value), 1)

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {kpiConfig.map((kpi) => (
          <KpiCard
            key={kpi.key}
            icon={kpi.icon}
            iconBg={kpi.iconBg}
            iconColor={kpi.iconColor}
            label={kpi.label}
            value={data[kpi.key]}
            subtext={kpi.subtext}
            subtextColor={kpi.subtextColor}
          />
        ))}
      </section>

      <section>
        <div className="flex justify-between items-end mb-3">
          <h3 className="text-base font-semibold text-on-surface">Lignes de Production</h3>
          <button className="text-primary text-xs font-semibold flex items-center gap-1 hover:underline">
            Tout voir <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {data.production_lines.slice(0, 3).map((line) => (
            <ProductionLineCard key={line.id} line={line} />
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 bg-surface rounded-xl border border-outline-variant p-5 shadow-sm flex flex-col h-[400px]">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-base font-semibold text-on-surface">Tendance de Production</h3>
              <p className="text-xs text-on-surface-variant">Rapport hebdomadaire des flux</p>
            </div>
            <select className="bg-surface-container border-none text-xs font-semibold rounded-lg py-1 px-2 focus:ring-primary">
              <option>7 Derniers Jours</option>
              <option>Ce Mois</option>
            </select>
          </div>
          <div className="flex-1 flex items-end gap-2 px-1 pb-2">
            {data.weekly_trend.map((day, idx) => {
              const height = (day.value / maxTrend) * 100
              const isToday = idx === data.weekly_trend.length - 1
              return (
                <div key={day.day} className="flex-1 flex flex-col items-center gap-1 group relative">
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-inverse-surface text-inverse-on-surface px-1.5 py-0.5 rounded text-[10px] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                    {day.value}
                  </div>
                  <div className="w-full flex justify-center" style={{ height: `${Math.max(height, 4)}%` }}>
                    <div
                      className={`w-[85%] rounded-t-md transition-all group-hover:opacity-80 cursor-pointer ${
                        isToday ? 'bg-primary' : 'bg-primary-container/20'
                      }`}
                    />
                  </div>
                  <span className={`text-[10px] font-medium ${isToday ? 'text-primary font-bold' : 'text-on-surface-variant'}`}>
                    {dayLabels[idx] || day.day}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <div className="h-[400px]">
          <ActivityFeed activities={data.recent_activity} />
        </div>
      </section>
    </div>
  )
}
