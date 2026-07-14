import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import type { PlanningItem, PlanningStats } from '@/types'
import StatBadge from '@/components/shared/StatBadge'

const statusVariant: Record<string, 'primary' | 'success' | 'danger' | 'default'> = {
  'In Production': 'primary',
  'Completed': 'success',
  'Delayed': 'danger',
}

export default function PlanningPage() {
  const [items, setItems] = useState<PlanningItem[]>([])
  const [stats, setStats] = useState<PlanningStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.planning.list(42, 2024), api.planning.stats()])
      .then(([p, s]) => { setItems(p); setStats(s) })
      .finally(() => setLoading(false))
  }, [])

  const updateQty = async (id: number, qty: number) => {
    if (qty < 0) return
    await api.planning.update(id, { planned_qty: qty })
    setItems(prev => prev.map(item => item.id === id ? { ...item, planned_qty: qty } : item))
  }

  if (loading) return <div className="flex items-center justify-center h-64"><span className="material-symbols-outlined animate-spin">sync</span></div>

  const cards = items.slice(0, 3)

  return (
    <div className="space-y-lg p-lg max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-headline-lg text-on-surface">Planification Hebdomadaire — Semaine 42: Oct 14 - Oct 20</h1>
        <div className="flex items-center gap-md">
          <button className="flex items-center gap-sm text-body-sm text-on-surface-variant border border-outline-variant rounded-lg px-md py-sm">
            <span className="material-symbols-outlined text-[16px]">file_download</span>
            Export CSV
          </button>
          <button className="flex items-center gap-sm bg-primary text-on-primary rounded-lg px-md py-sm text-body-sm font-semibold">
            <span className="material-symbols-outlined text-[16px]">add</span>
            Nouvelle Ligne
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-md">
        {cards.map(item => (
          <div key={item.id} className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
            <div className="bg-surface-container-high rounded-lg h-32 mb-md flex items-center justify-center">
              <span className="material-symbols-outlined text-outline text-[40px]">image</span>
            </div>
            <div className="flex items-center justify-between mb-sm">
              <span className="font-mono text-body-sm text-primary font-medium">{item.sku}</span>
              <StatBadge
                label={item.status}
                variant={
                  item.status === 'In Production' ? 'primary' :
                  item.status === 'Completed' ? 'success' :
                  item.status === 'Delayed' ? 'danger' : 'default'
                }
              />
            </div>
            <p className="text-body-md text-on-surface font-medium mb-sm">{item.designation || '—'}</p>
            <div className="flex justify-between text-body-sm text-on-surface-variant mb-md">
              <span>Target: <span className="text-on-surface font-semibold">{item.target_qty}</span></span>
              <span>Variance: <span className={item.variance >= 0 ? 'text-on-tertiary-container' : 'text-error'}>{(item.variance >= 0 ? '+' : '') + item.variance}</span></span>
            </div>
            <div className="flex items-center gap-sm">
              <button onClick={() => updateQty(item.id, item.planned_qty - 1)} className="w-7 h-7 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">
                <span className="material-symbols-outlined text-[16px]">remove</span>
              </button>
              <input
                type="number"
                value={item.planned_qty}
                onChange={e => updateQty(item.id, parseInt(e.target.value) || 0)}
                className="w-16 text-center font-mono text-body-md text-on-surface border border-outline-variant rounded-md py-sm"
              />
              <button onClick={() => updateQty(item.id, item.planned_qty + 1)} className="w-7 h-7 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">
                <span className="material-symbols-outlined text-[16px]">add</span>
              </button>
            </div>
            <div className="mt-md bg-surface-container-highest rounded-full h-2">
              <div
                className="bg-primary rounded-full h-2 transition-all"
                style={{ width: `${Math.min((item.planned_qty / item.target_qty) * 100, 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="bg-surface rounded-xl border border-outline-variant shadow-sm">
        <div className="px-lg py-md border-b border-outline-variant">
          <h2 className="text-headline-sm text-on-surface">Détails des Commandes</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                <th className="text-left px-lg py-md">SKU</th>
                <th className="text-left px-lg py-md">Designation</th>
                <th className="text-right px-lg py-md">Target</th>
                <th className="text-right px-lg py-md">Planned</th>
                <th className="text-left px-lg py-md">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} className={`border-b border-outline-variant hover:bg-primary-fixed/30 transition-colors ${idx % 2 === 1 ? 'bg-surface-container-low/30' : ''}`}>
                  <td className="px-lg py-md font-bold text-primary text-body-md">{item.sku}</td>
                  <td className="px-lg py-md text-body-md text-on-surface">{item.designation || '—'}</td>
                  <td className="px-lg py-md text-right font-mono text-body-md text-on-surface">{item.target_qty.toLocaleString()}</td>
                  <td className="px-lg py-md text-right font-mono text-body-md text-on-surface">{item.planned_qty.toLocaleString()}</td>
                  <td className="px-lg py-md">
                    <StatBadge label={item.status} variant={statusVariant[item.status] || 'default'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-between bg-surface rounded-xl border border-outline-variant shadow-sm px-lg py-md">
        <div className="flex items-center gap-xl">
          <div>
            <span className="text-body-sm text-on-surface-variant">Total Articles</span>
            <p className="text-headline-sm text-on-surface">{items.length} Lines</p>
          </div>
          <div>
            <span className="text-body-sm text-on-surface-variant">Units Planned</span>
            <p className="text-headline-sm text-on-surface">{items.reduce((sum, i) => sum + i.planned_qty, 0).toLocaleString()} Total</p>
          </div>
          <div>
            <span className="text-body-sm text-on-surface-variant">Capacity Used</span>
            <div className="flex items-center gap-md">
              <p className="text-headline-sm text-on-surface">{stats?.capacity_used_pct?.toFixed(1) ?? '—'}%</p>
              <div className="w-24 bg-surface-container-highest rounded-full h-2">
                <div className="bg-primary rounded-full h-2" style={{ width: `${stats?.capacity_used_pct ?? 0}%` }} />
              </div>
            </div>
          </div>
        </div>
        <button className="bg-primary text-on-primary rounded-lg px-xl py-md text-body-sm font-semibold">
          Submit Planning
        </button>
      </div>
    </div>
  )
}
