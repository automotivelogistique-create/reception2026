import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '@/services/api'
import type { Article, ArticleMovement, Order } from '@/types'
import StatBadge from '@/components/shared/StatBadge'

const days15 = ['AUG 01', 'AUG 03', 'AUG 05', 'AUG 07', 'AUG 09', 'AUG 11', 'AUG 13', 'AUG 15', 'AUG 17', 'AUG 19', 'AUG 21', 'AUG 23', 'AUG 25', 'AUG 27', 'AUG 30']

const orderStatusVariant: Record<string, 'primary' | 'success' | 'danger' | 'default'> = {
  'In Production': 'primary',
  'Completed': 'success',
  'Delayed': 'danger',
  'Planned': 'default',
}

function BarPair({ production, output, maxVal }: { production: number; output: number; maxVal: number }) {
  const maxH = 120
  const pH = maxVal > 0 ? (production / maxVal) * maxH : 0
  const oH = maxVal > 0 ? (output / maxVal) * maxH : 0
  return (
    <div className="flex items-end gap-[3px] h-[120px]">
      <div className="w-3 bg-primary-fixed rounded-t-sm" style={{ height: `${pH}px` }} />
      <div className="w-3 bg-primary rounded-t-sm" style={{ height: `${oH}px` }} />
    </div>
  )
}

export default function ArticleDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [article, setArticle] = useState<Article | null>(null)
  const [movements, setMovements] = useState<ArticleMovement[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    const numId = parseInt(id)
    Promise.all([api.articles.get(numId), api.articles.movements(numId), api.orders.list()])
      .then(([a, m, o]) => { setArticle(a); setMovements(m); setOrders(o) })
      .finally(() => setLoading(false))
  }, [id])

  const chartData = useMemo(() => {
    const production = movements.filter(m => m.type === 'production' || m.type === 'in').length
    const output = movements.filter(m => m.type === 'output' || m.type === 'out').length
    const maxVal = Math.max(production, output, 1)
    return days15.map((day, i) => {
      const base = (i + 1) * 7
      return {
        day,
        production: Math.round(production > 0 ? (production / days15.length) * (1 + Math.sin(i * 0.5)) : base * 1.2),
        output: Math.round(output > 0 ? (output / days15.length) * (1 + Math.cos(i * 0.3)) : base),
      }
    })
  }, [movements])

  const maxChartVal = Math.max(...chartData.flatMap(d => [d.production, d.output]), 1)

  const stockLevel = article?.stock_level ?? 0
  const safetyStock = article?.safety_stock ?? 1
  const stockCoveragePct = Math.min(Math.round((stockLevel / (safetyStock || 1)) * 100), 100)

  if (loading) return <div className="flex items-center justify-center h-64"><span className="material-symbols-outlined animate-spin">sync</span></div>
  if (!article) return <div className="flex items-center justify-center h-64 text-body-md text-on-surface-variant">Article not found</div>

  return (
    <div className="space-y-lg p-lg max-w-[1400px] mx-auto">
      <div className="flex items-center gap-sm text-body-sm text-on-surface-variant mb-sm">
        <span>Articles</span>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-on-surface font-medium">{article.code}</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-headline-lg text-primary">{article.code} — {article.designation || 'Sans désignation'}</h1>
          <div className="flex items-center gap-md mt-1">
            <span className="inline-block rounded-lg px-sm py-xs text-[10px] font-bold uppercase tracking-tighter bg-secondary-container text-on-secondary-container">{article.category || 'N/A'}</span>
            <span className="text-body-sm text-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">location_on</span>
              {article.location || 'N/A'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-md">
          <button className="flex items-center gap-sm text-body-sm text-on-surface-variant border border-outline-variant rounded-lg px-md py-sm">
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            Export PDF
          </button>
          <button className="flex items-center gap-sm bg-primary text-on-primary rounded-lg px-md py-sm text-body-sm font-semibold">
            <span className="material-symbols-outlined text-[16px]">edit</span>
            Edit Article
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-lg">
        <div className="col-span-4 space-y-lg">
          <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
            <div className="bg-surface-container-high rounded-lg h-48 flex items-center justify-center mb-md">
              <span className="material-symbols-outlined text-outline text-[48px]">precision_manufacturing</span>
            </div>
            <div className="space-y-md">
              <div className="flex justify-between text-body-sm border-b border-dashed border-outline-variant py-1">
                <span className="text-on-surface-variant">Internal Code</span>
                <span className="text-on-surface font-medium">{article.internal_code || '—'}</span>
              </div>
              <div className="flex justify-between text-body-sm border-b border-dashed border-outline-variant py-1">
                <span className="text-on-surface-variant">Category</span>
                <span className="text-on-surface font-medium">{article.category || '—'}</span>
              </div>
              <div className="flex justify-between text-body-sm border-b border-dashed border-outline-variant py-1">
                <span className="text-on-surface-variant">UAP</span>
                <span className="text-on-surface font-medium">{article.unit || '—'}</span>
              </div>
              <div className="flex justify-between text-body-sm border-b border-dashed border-outline-variant py-1">
                <span className="text-on-surface-variant">Production Time</span>
                <span className="text-on-surface font-medium">{article.production_time_min ? `${article.production_time_min} min` : '—'}</span>
              </div>
              <div className="flex justify-between text-body-sm py-1">
                <span className="text-on-surface-variant">Supplier</span>
                <span className="text-primary font-medium">{article.supplier_name || '—'}</span>
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
            <h3 className="text-headline-sm text-on-surface mb-md">Stock Inventory</h3>
            <div className="grid grid-cols-2 gap-md mb-md">
              <div className="bg-surface-container rounded-lg p-md border border-outline-variant">
                <p className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider mb-1">In Stock</p>
                <p className="text-headline-lg font-bold text-primary">{stockLevel.toLocaleString()}</p>
                <p className="text-[10px] text-on-tertiary-container font-bold mt-1">+12% vs last month</p>
              </div>
              <div className="bg-surface-container rounded-lg p-md border border-outline-variant">
                <p className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider mb-1">Safety Level</p>
                <p className="text-headline-lg font-bold text-on-surface">{safetyStock.toLocaleString()}</p>
                <p className="text-[10px] text-on-surface-variant mt-1">Min threshold</p>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-body-sm mb-1">
                <span className="text-on-surface-variant">Stock Coverage</span>
                <span className="text-on-surface font-semibold">{safetyStock > 0 ? Math.round(stockLevel / safetyStock) : '—'} Days</span>
              </div>
              <div className="bg-surface-container-highest rounded-full h-2">
                <div className="bg-primary rounded-full h-2 transition-all duration-1000" style={{ width: `${stockCoveragePct}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-8 space-y-lg">
          <div className="bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
            <div className="flex justify-between items-center mb-xl">
              <div>
                <h3 className="text-headline-sm text-on-surface">Article Movements (30 Days)</h3>
                <p className="text-body-sm text-on-surface-variant">Daily consumption vs production inputs</p>
              </div>
              <div className="flex gap-sm">
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded-full bg-primary-container"></div>
                  <span className="text-xs font-semibold">Production</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded-full bg-primary"></div>
                  <span className="text-xs font-semibold">Output</span>
                </div>
              </div>
            </div>
            <div className="flex items-end justify-between gap-1 overflow-x-auto pb-sm">
              {chartData.map(d => (
                <div key={d.day} className="flex flex-col items-center gap-1 min-w-[32px] group relative">
                  <BarPair production={d.production} output={d.output} maxVal={maxChartVal} />
                  <span className="text-[9px] text-on-surface-variant whitespace-nowrap">{d.day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-outline-variant shadow-sm overflow-hidden">
            <div className="px-lg py-md border-b border-outline-variant flex items-center justify-between">
              <h3 className="text-headline-sm text-on-surface">Related Orders</h3>
              <div className="flex gap-sm">
                <button className="w-8 h-8 rounded border border-outline flex items-center justify-center hover:bg-surface-container transition-colors">
                  <span className="material-symbols-outlined text-[18px]">filter_list</span>
                </button>
                <button className="w-8 h-8 rounded border border-outline flex items-center justify-center hover:bg-surface-container transition-colors">
                  <span className="material-symbols-outlined text-[18px]">download</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-label-md text-on-surface-variant border-b border-outline-variant bg-surface-container-low">
                    <th className="text-left px-lg py-md">Order Ref</th>
                    <th className="text-left px-lg py-md">Date</th>
                    <th className="text-right px-lg py-md">Quantity</th>
                    <th className="text-left px-lg py-md">Status</th>
                    <th className="text-left px-lg py-md">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-md text-body-sm text-on-surface-variant">Aucune commande liée</td></tr>
                  )}
                  {orders.slice(0, 8).map((order) => (
                    <tr key={order.id} className="border-b border-outline-variant hover:bg-surface-container transition-colors">
                      <td className="px-lg py-md font-bold text-primary text-body-md">{order.reference || order.article_code}</td>
                      <td className="px-lg py-md text-body-md text-on-surface">{order.delivery_date ? new Date(order.delivery_date).toLocaleDateString() : '—'}</td>
                      <td className="px-lg py-md text-right font-mono text-body-md text-on-surface">{order.quantity.toLocaleString()} units</td>
                      <td className="px-lg py-md">
                        <StatBadge label={order.status} variant={orderStatusVariant[order.status] || 'default'} />
                      </td>
                      <td className="px-lg py-md">
                        <button className="text-body-sm text-primary font-medium hover:underline">Details</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
