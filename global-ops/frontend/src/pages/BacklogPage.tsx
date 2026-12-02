import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import type { BacklogItem, BacklogStats } from '@/types'
import StatBadge from '@/components/shared/StatBadge'
import db from '../services/db'

const statusVariant: Record<string, 'primary' | 'success' | 'danger' | 'default'> = {
  'Critical Delay': 'danger',
  'In Production': 'primary',
  'Near Complete': 'success',
  'Pending Review': 'default',
}

export default function BacklogPage() {
  const [items, setItems] = useState<BacklogItem[]>([])
  const [stats, setStats] = useState<BacklogStats | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [filter, setFilter] = useState<'all' | 'delayed'>('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
    let mounted = true;

    const loadCache = async () => {
      try {
        const [cItems, cStats] = await Promise.all([
          db.cache.get('backlog-items'),
          db.cache.get('backlog-stats'),
        ]);
        const now = Date.now();
        if (cItems && now - cItems.last_updated < CACHE_TTL) setItems(cItems.data as BacklogItem[]);
        if (cStats && now - cStats.last_updated < CACHE_TTL) setStats(cStats.data as BacklogStats);
      } catch {}
    };

    void loadCache();

    // Fetch fresh data in background and update cache
    void Promise.all([
      api.backlog.list().then(data => {
        if (mounted) { setItems(data); void db.cache.put({ key: 'backlog-items', entity_type: 'backlog_item', data, last_updated: Date.now() }); }
      }),
      api.backlog.stats().then(data => {
        if (mounted) { setStats(data); void db.cache.put({ key: 'backlog-stats', entity_type: 'order', data, last_updated: Date.now() }); }
      }),
    ]).finally(() => {
      if (mounted) setLoading(false);
    });

    return () => { mounted = false; };
  }, []);

  const toggleSelect = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selected.size === items.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(items.map(i => i.id)))
    }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><span className="material-symbols-outlined animate-spin">sync</span></div>

  const displayed = filter === 'delayed' ? items.filter(i => i.status === 'Critical Delay') : items
  const criticalCount = items.filter(i => i.status === 'Critical Delay').length
  const scheduledCount = items.filter(i => i.status !== 'Critical Delay').length

  return (
    <div className="space-y-lg p-lg max-w-[1400px] mx-auto">
      <div className="flex items-center gap-sm text-body-sm text-on-surface-variant mb-sm">
        <span>Operations</span>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-on-surface font-medium">Gestion du Reliquat</span>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-headline-lg text-on-surface">Backlog Management</h1>
        <div className="flex items-center gap-md">
          <button className="flex items-center gap-sm text-body-sm text-on-surface-variant border border-outline-variant rounded-lg px-md py-sm">
            <span className="material-symbols-outlined text-[16px]">file_download</span>
            Export CSV
          </button>
          <button className="flex items-center gap-sm bg-primary text-on-primary rounded-lg px-md py-sm text-body-sm font-semibold">
            <span className="material-symbols-outlined text-[16px]">note_add</span>
            Create Batch
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-md">
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">inventory</span>
            <span className="text-body-sm text-on-surface-variant">Total Backlog</span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-[28px] font-bold text-on-surface">{(stats?.total_backlog ?? 14280).toLocaleString()}</span>
            <span className="flex items-center gap-xs text-body-sm text-on-tertiary-container">
              <span className="material-symbols-outlined text-[14px]">arrow_upward</span>
              +12%
            </span>
          </div>
        </div>
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">event_available</span>
            <span className="text-body-sm text-on-surface-variant">Planning Coverage</span>
          </div>
          <div className="flex items-end justify-between mb-sm">
            <span className="text-[28px] font-bold text-on-surface">{stats?.planning_coverage_pct?.toFixed(1) ?? '84.2'}%</span>
          </div>
          <div className="bg-surface-container-highest rounded-full h-2 mb-sm">
            <div className="bg-primary rounded-full h-2" style={{ width: `${stats?.planning_coverage_pct ?? 84.2}%` }} />
          </div>
          <span className="text-body-sm text-on-surface-variant">Target: 90%</span>
        </div>
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg border-l-4 border-l-error">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-error">priority_high</span>
            <span className="text-body-sm text-on-surface-variant">Critical Priority</span>
          </div>
          <span className="text-[28px] font-bold text-error">{stats?.critical_priority ?? 28}</span>
        </div>
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">schedule</span>
            <span className="text-body-sm text-on-surface-variant">Avg Lead Time</span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-[28px] font-bold text-on-surface">{stats?.avg_lead_time_days?.toFixed(1) ?? '4.2'} Days</span>
            <span className="flex items-center gap-xs text-body-sm text-on-tertiary-container">
              <span className="material-symbols-outlined text-[14px]">trending_down</span>
              -0.5
            </span>
          </div>
        </div>
      </div>

      <div className="bg-surface rounded-xl border border-outline-variant shadow-sm">
        <div className="flex items-center justify-between px-lg py-md border-b border-outline-variant">
          <div className="flex items-center gap-md">
            <button
              onClick={() => setFilter('all')}
              className={`px-md py-sm rounded-lg text-body-sm font-medium transition-colors ${filter === 'all' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-container'}`}
            >
              All Articles
            </button>
            <button
              onClick={() => setFilter('delayed')}
              className={`px-md py-sm rounded-lg text-body-sm font-medium transition-colors ${filter === 'delayed' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-container'}`}
            >
              Delayed Only
            </button>
          </div>
          <div className="flex items-center gap-md">
            <div className="flex items-center gap-sm border border-outline-variant rounded-lg px-md py-sm text-body-sm text-on-surface-variant">
              <span>All Warehouses</span>
              <span className="material-symbols-outlined text-[16px]">expand_more</span>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                <th className="px-lg py-md w-10">
                  <input
                    type="checkbox"
                    checked={selected.size === items.length && items.length > 0}
                    onChange={toggleAll}
                    className="w-4 h-4 accent-primary"
                  />
                </th>
                <th className="text-left px-lg py-md">Articolo / Ref</th>
                <th className="text-left px-lg py-md">Category</th>
                <th className="text-right px-lg py-md">Ordered Qty</th>
                <th className="text-right px-lg py-md">Planned Sum</th>
                <th className="text-right px-lg py-md">Remaining</th>
                <th className="text-left px-lg py-md">Status</th>
                <th className="text-left px-lg py-md">Lead Supplier</th>
                <th className="w-10 px-lg py-md"></th>
              </tr>
            </thead>
            <tbody>
              {displayed.map(item => {
                const isCritical = item.status === 'Critical Delay'
                return (
                  <tr
                    key={item.id}
                    className={`border-b border-outline-variant transition-colors ${isCritical ? 'bg-error-container/5' : ''} hover:bg-primary-fixed/30`}
                  >
                    <td className="px-lg py-md">
                      <input
                        type="checkbox"
                        checked={selected.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        className="w-4 h-4 accent-primary"
                      />
                    </td>
                    <td className="px-lg py-md">
                      <div className="font-mono text-body-sm text-primary font-medium">{item.article_code}</div>
                      <div className="text-body-sm text-on-surface-variant">{item.designation || '—'}</div>
                    </td>
                    <td className="px-lg py-md text-body-sm text-on-surface">{item.category || '—'}</td>
                    <td className="px-lg py-md text-right font-mono text-body-sm text-on-surface">{item.ordered_qty.toLocaleString()}</td>
                    <td className="px-lg py-md text-right font-mono text-body-sm text-on-surface">{item.planned_qty.toLocaleString()}</td>
                    <td className="px-lg py-md text-right font-mono text-body-sm font-bold text-on-surface">{item.remaining_qty.toLocaleString()}</td>
                    <td className="px-lg py-md">
                      <StatBadge label={item.status} variant={statusVariant[item.status] || 'default'} />
                    </td>
                    <td className="px-lg py-md text-body-sm text-on-surface">{item.lead_supplier || '—'}</td>
                    <td className="px-lg py-md">
                      <button className="flex items-center justify-center w-7 h-7 rounded-md hover:bg-surface-container text-on-surface-variant">
                        <span className="material-symbols-outlined text-[18px]">more_vert</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-lg py-md border-t border-outline-variant">
          <div className="flex items-center gap-lg">
            <div className="flex items-center gap-sm">
              <span className="w-2 h-2 rounded-full bg-error"></span>
              <span className="text-body-sm text-on-surface-variant">Priority Items ({criticalCount.toLocaleString()})</span>
            </div>
            <div className="flex items-center gap-sm">
              <span className="w-2 h-2 rounded-full bg-on-tertiary-container"></span>
              <span className="text-body-sm text-on-surface-variant">Scheduled ({scheduledCount.toLocaleString()})</span>
            </div>
            <div className="flex items-center gap-sm text-body-sm text-on-surface-variant">
              <span>Rows per page:</span>
              <select className="border border-outline-variant rounded-md px-sm py-xs text-body-sm text-on-surface bg-surface">
                <option>10</option>
                <option>25</option>
                <option>50</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-sm">
            <button disabled className="w-8 h-8 flex items-center justify-center rounded-md border border-outline-variant text-outline">
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>
            <button className="w-8 h-8 flex items-center justify-center rounded-md bg-primary text-on-primary text-body-sm font-semibold">1</button>
            <button className="w-8 h-8 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">2</button>
            <button className="w-8 h-8 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">3</button>
            <button className="w-8 h-8 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
