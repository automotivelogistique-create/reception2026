import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import type { Article, Client, ProductionLine } from '@/types'
import StatBadge from '@/components/shared/StatBadge'
import db from '../services/db'

type Tab = 'articles' | 'clients' | 'production-units'

const statusVariant: Record<string, 'primary' | 'success' | 'danger' | 'default'> = {
  ACTIVE: 'primary',
  RESERVED: 'success',
  OBSOLETE: 'danger',
}

const tabs: { key: Tab; label: string }[] = [
  { key: 'articles', label: 'Articles' },
  { key: 'clients', label: 'Clients' },
  { key: 'production-units', label: 'Production Units' },
]

export default function DatabasePage() {
  const [activeTab, setActiveTab] = useState<Tab>('articles')
  const [articles, setArticles] = useState<Article[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [productionUnits, setProductionUnits] = useState<ProductionLine[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
    let mounted = true;

    const loadData = async () => {
      // Check cache first
      try {
        const [cArt, cCli, cPln] = await Promise.all([
          db.cache.get('articles'),
          db.cache.get('clients'),
          db.cache.get('production-units'),
        ]);
        const now = Date.now();
        if (cArt && now - cArt.last_updated < CACHE_TTL) setArticles(cArt.data as Article[]);
        if (cCli && now - cCli.last_updated < CACHE_TTL) setClients(cCli.data as Client[]);
        if (cPln && now - cPln.last_updated < CACHE_TTL) setProductionUnits(cPln.data as ProductionLine[]);
      } catch {}
    };

    void loadData();

    // Fetch fresh data in background and update cache
    void Promise.all([
      api.articles.list().then(data => {
        if (mounted) { setArticles(data); void db.cache.put({ key: 'articles', entity_type: 'article', data, last_updated: Date.now() }); }
      }),
      api.clients.list().then(data => {
        if (mounted) { setClients(data); void db.cache.put({ key: 'clients', entity_type: 'client', data, last_updated: Date.now() }); }
      }),
      api.productionLines.list().then(data => {
        if (mounted) { setProductionUnits(data); void db.cache.put({ key: 'production-units', entity_type: 'production_line', data, last_updated: Date.now() }); }
      }),
    ]).finally(() => {
      if (mounted) setLoading(false);
    });

    return () => { mounted = false; };
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64"><span className="material-symbols-outlined animate-spin">sync</span></div>

  return (
    <div className="space-y-lg p-lg max-w-[1400px] mx-auto">
      <div className="grid grid-cols-3 gap-md">
        <div className="col-span-2 bg-surface rounded-xl border border-outline-variant shadow-sm p-lg">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined text-primary">health_and_safety</span>
            <span className="text-body-sm text-on-surface-variant">Database Health</span>
          </div>
          <div className="flex items-center gap-xl">
            <div className="relative w-24 h-24">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="var(--color-surface-container-highest)" strokeWidth="3" />
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="var(--color-primary)" strokeWidth="3" strokeDasharray="98.4, 100" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-headline-sm font-bold text-primary">98.4%</span>
            </div>
            <div className="space-y-sm">
              <div>
                <span className="text-body-sm text-on-surface-variant">Indexed Items</span>
                <p className="text-headline-sm text-on-surface">12,482</p>
              </div>
              <div>
                <span className="text-body-sm text-on-surface-variant">Sync Latency</span>
                <p className="text-headline-sm text-on-surface">12ms</p>
              </div>
            </div>
          </div>
        </div>
        <div className="bg-primary-container rounded-xl shadow-sm p-lg text-on-primary-container">
          <div className="flex items-center gap-md mb-md">
            <span className="material-symbols-outlined">cloud_upload</span>
            <span className="text-body-sm opacity-80">Fast Update</span>
          </div>
          <p className="text-headline-sm font-semibold mb-md">Bulk database operations ready</p>
          <button className="bg-primary text-on-primary rounded-lg px-lg py-sm text-body-sm font-semibold">
            Start Bulk Process
          </button>
        </div>
      </div>

      <div className="bg-surface rounded-xl border border-outline-variant shadow-sm">
        <div className="flex border-b border-outline-variant">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-lg py-md text-body-sm font-medium transition-colors relative ${activeTab === tab.key ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
            >
              {tab.label}
              {activeTab === tab.key && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
            </button>
          ))}
        </div>

        {activeTab === 'articles' && (
          <>
            <div className="flex items-center gap-md px-lg py-md border-b border-outline-variant">
              <div className="flex-1 relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
                <input
                  type="text"
                  placeholder="Search articles..."
                  className="w-full pl-10 pr-3 py-sm border border-outline-variant rounded-lg text-body-sm text-on-surface bg-surface placeholder:text-on-surface-variant"
                />
              </div>
              <select className="border border-outline-variant rounded-lg px-md py-sm text-body-sm text-on-surface bg-surface">
                <option>All Categories</option>
              </select>
              <select className="border border-outline-variant rounded-lg px-md py-sm text-body-sm text-on-surface bg-surface">
                <option>All Status</option>
              </select>
              <button className="flex items-center justify-center w-9 h-9 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container">
                <span className="material-symbols-outlined text-[18px]">filter_alt</span>
              </button>
              <button className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary text-on-primary">
                <span className="material-symbols-outlined text-[18px]">add</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                    <th className="text-left px-lg py-md sticky left-0 bg-surface">Articolo Code</th>
                    <th className="text-left px-lg py-md">Designation</th>
                    <th className="text-left px-lg py-md">Category</th>
                    <th className="text-left px-lg py-md">Stock Level</th>
                    <th className="text-left px-lg py-md">Status</th>
                    <th className="w-10 px-lg py-md"></th>
                  </tr>
                </thead>
                <tbody>
                  {articles.map(article => (
                    <tr key={article.id} className="border-b border-outline-variant hover:bg-primary-fixed/30 transition-colors">
                      <td className="px-lg py-md sticky left-0 bg-surface font-mono text-[14px] font-medium text-primary">{article.code}</td>
                      <td className="px-lg py-md text-body-md text-on-surface">{article.designation || '—'}</td>
                      <td className="px-lg py-md text-body-sm text-on-surface">{article.category || '—'}</td>
                      <td className="px-lg py-md">
                        <div className="flex items-center gap-md">
                          <div className="flex-1 bg-surface-container-highest rounded-full h-2 max-w-[120px]">
                            <div
                              className="bg-primary rounded-full h-2"
                              style={{ width: `${Math.min((article.stock_level ?? 0) / ((article.safety_stock ?? 1) || 1) * 100, 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-body-sm text-on-surface">{article.stock_level ?? 0}</span>
                        </div>
                      </td>
                      <td className="px-lg py-md">
                        <StatBadge label={article.status || '—'} variant={statusVariant[article.status ?? ''] || 'default'} />
                      </td>
                      <td className="px-lg py-md">
                        <button className="flex items-center justify-center w-7 h-7 rounded-md hover:bg-surface-container text-on-surface-variant">
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-lg py-md border-t border-outline-variant">
              <div className="flex items-center gap-sm text-body-sm text-on-surface-variant">
                <span>Show</span>
                <select className="border border-outline-variant rounded-md px-sm py-xs text-body-sm text-on-surface bg-surface">
                  <option>10</option>
                  <option>25</option>
                  <option>50</option>
                </select>
                <span>per page</span>
              </div>
              <span className="text-body-sm text-on-surface-variant">Showing 1 to {articles.length} of 12,482 items</span>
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
          </>
        )}

        {activeTab === 'clients' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                  <th className="text-left px-lg py-md">Code</th>
                  <th className="text-left px-lg py-md">Name</th>
                  <th className="text-left px-lg py-md">Contact</th>
                  <th className="text-left px-lg py-md">Email</th>
                  <th className="text-left px-lg py-md">Phone</th>
                </tr>
              </thead>
              <tbody>
                {clients.length === 0 && (
                  <tr><td colSpan={5} className="text-center py-lg text-body-sm text-on-surface-variant">No clients found</td></tr>
                )}
                {clients.map((client) => (
                  <tr key={client.id} className="border-b border-outline-variant hover:bg-primary-fixed/30 transition-colors">
                    <td className="px-lg py-md font-mono text-[14px] font-medium text-primary">{client.code}</td>
                    <td className="px-lg py-md text-body-md text-on-surface">{client.name}</td>
                    <td className="px-lg py-md text-body-sm text-on-surface-variant">{client.contact || '—'}</td>
                    <td className="px-lg py-md text-body-sm text-on-surface">{client.email || '—'}</td>
                    <td className="px-lg py-md text-body-sm text-on-surface">{client.phone || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'production-units' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-label-md text-on-surface-variant border-b border-outline-variant">
                  <th className="text-left px-lg py-md">Code</th>
                  <th className="text-left px-lg py-md">Name</th>
                  <th className="text-left px-lg py-md">Supervisor</th>
                  <th className="text-right px-lg py-md">Target</th>
                  <th className="text-right px-lg py-md">Completed</th>
                  <th className="text-left px-lg py-md">Status</th>
                </tr>
              </thead>
              <tbody>
                {productionUnits.length === 0 && (
                  <tr><td colSpan={6} className="text-center py-lg text-body-sm text-on-surface-variant">No production units found</td></tr>
                )}
                {productionUnits.map((unit) => (
                  <tr key={unit.id} className="border-b border-outline-variant hover:bg-primary-fixed/30 transition-colors">
                    <td className="px-lg py-md font-mono text-[14px] font-medium text-primary">{unit.code}</td>
                    <td className="px-lg py-md text-body-md text-on-surface">{unit.name}</td>
                    <td className="px-lg py-md text-body-sm text-on-surface">{unit.supervisor || '—'}</td>
                    <td className="px-lg py-md text-right font-mono text-body-sm text-on-surface">{unit.target_units.toLocaleString()}</td>
                    <td className="px-lg py-md text-right font-mono text-body-sm text-on-surface">{unit.completed_units.toLocaleString()}</td>
                    <td className="px-lg py-md">
                      <StatBadge label={unit.status} variant={unit.status === 'EN COURS' ? 'primary' : unit.status === 'ALERTE DÉLAI' ? 'danger' : 'default'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-body-sm text-on-surface-variant">
        <span>&copy; 2024 Industrial Logistics Group</span>
        <div className="flex items-center gap-lg">
          <button className="hover:text-on-surface transition-colors">Documentation</button>
          <button className="hover:text-on-surface transition-colors">System Logs</button>
          <button className="hover:text-on-surface transition-colors">Support</button>
        </div>
      </div>

      <button className="fixed bottom-8 right-8 w-14 h-14 rounded-full bg-primary text-on-primary shadow-lg flex items-center justify-center hover:bg-primary-container transition-colors">
        <span className="material-symbols-outlined">bolt</span>
      </button>
    </div>
  )
}
