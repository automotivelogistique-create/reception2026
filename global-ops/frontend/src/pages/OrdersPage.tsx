import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import type { Order, OrderStats } from '@/types'
import StatBadge from '@/components/shared/StatBadge'

const statusVariant: Record<string, 'primary' | 'success' | 'danger' | 'default'> = {
  'In Production': 'primary',
  'Delayed': 'danger',
  'Completed': 'success',
  'Planned': 'default',
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [stats, setStats] = useState<OrderStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.orders.list(), api.orders.stats()])
      .then(([o, s]) => { setOrders(o); setStats(s) })
      .finally(() => setLoading(false))
  }, [])

  const updateQty = async (id: number, qty: number) => {
    if (qty < 0) return
    await api.orders.update(id, { quantity: qty })
    setOrders(prev => prev.map(o => o.id === id ? { ...o, quantity: qty } : o))
  }

  if (loading) return <div className="flex items-center justify-center h-64"><span className="material-symbols-outlined animate-spin">sync</span></div>

  return (
    <div className="space-y-lg p-lg max-w-[1400px] mx-auto">
      <div className="grid grid-cols-3 gap-md">
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">monitoring</span>
            <span className="text-body-sm text-on-surface-variant">System Load</span>
          </div>
          <div className="text-[32px] font-bold text-primary">87.4%</div>
          <div className="mt-md bg-surface-container-highest rounded-full h-2">
            <div className="bg-primary rounded-full h-2" style={{ width: '87.4%' }} />
          </div>
        </div>
        <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">inventory_2</span>
            <span className="text-body-sm text-on-surface-variant">Total Orders</span>
          </div>
          <div className="text-[32px] font-bold text-on-surface">{stats?.total?.toLocaleString() ?? '1,284'}</div>
        </div>
        <div className="bg-primary rounded-xl shadow-sm p-lg text-on-primary">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined">settings</span>
            <span className="text-body-sm opacity-80">Operations</span>
          </div>
          <button className="bg-on-primary/20 hover:bg-on-primary/30 text-on-primary rounded-lg px-lg py-sm text-body-sm font-semibold transition-colors">
            Schedule New Batch
          </button>
        </div>
      </div>

      <div className="bg-surface rounded-xl border border-outline-variant shadow-sm">
        <div className="flex items-center justify-between px-lg py-md border-b border-outline-variant">
          <h2 className="text-headline-sm text-on-surface">Gestion des Commandes</h2>
          <div className="flex items-center gap-md">
            <button className="flex items-center gap-sm text-body-sm text-on-surface-variant border border-outline-variant rounded-lg px-md py-sm">
              <span className="material-symbols-outlined text-[16px]">filter_list</span>
              Filter
            </button>
            <button className="flex items-center gap-sm bg-primary text-on-primary rounded-lg px-md py-sm text-body-sm font-semibold">
              <span className="material-symbols-outlined text-[16px]">add</span>
              New Order
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                <th className="text-left px-lg py-md">ARTICLE ID</th>
                <th className="text-left px-lg py-md">DESCRIPTION</th>
                <th className="text-left px-lg py-md">QUANTITY</th>
                <th className="text-left px-lg py-md">DELIVERY DATE</th>
                <th className="text-left px-lg py-md">STATUS</th>
                <th className="text-left px-lg py-md">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o, i) => (
                <tr key={o.id} className={`border-b border-outline-variant ${i % 2 === 1 ? 'bg-surface-container-low' : ''} hover:bg-primary-fixed/30 transition-colors`}>
                  <td className="px-lg py-md font-mono text-[14px] font-medium text-primary">{o.article_code}</td>
                  <td className="px-lg py-md text-body-md text-on-surface">{o.designation || '—'}</td>
                  <td className="px-lg py-md">
                    <div className="flex items-center gap-sm">
                      <button onClick={() => updateQty(o.id, o.quantity - 1)} className="w-7 h-7 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">
                        <span className="material-symbols-outlined text-[16px]">remove</span>
                      </button>
                      <span className="font-mono text-body-md text-on-surface w-10 text-center">{o.quantity}</span>
                      <button onClick={() => updateQty(o.id, o.quantity + 1)} className="w-7 h-7 flex items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container">
                        <span className="material-symbols-outlined text-[16px]">add</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-lg py-md text-body-md text-on-surface-variant">{o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : '—'}</td>
                  <td className="px-lg py-md">
                    <StatBadge label={o.status} variant={statusVariant[o.status] || 'default'} />
                  </td>
                  <td className="px-lg py-md">
                    <div className="flex items-center gap-sm">
                      <button className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-surface-container text-on-surface-variant">
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                      <button className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-surface-container text-on-surface-variant">
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-lg py-md border-t border-outline-variant">
          <span className="text-body-sm text-on-surface-variant">Showing 1 to {orders.length} of {stats?.total ?? orders.length} orders</span>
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
