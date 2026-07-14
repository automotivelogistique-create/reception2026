import { NavLink } from 'react-router-dom'

const navItems = [
  { path: '/', icon: 'dashboard', label: 'Orders' },
  { path: '/planning', icon: 'calendar_view_week', label: 'Planning' },
  { path: '/backlog', icon: 'pending_actions', label: 'Backlog' },
  { path: '/database', icon: 'database', label: 'Database' },
  { path: '/articles', icon: 'inventory_2', label: 'Articles' },
]

export default function Sidebar() {
  return (
    <aside className="w-[270px] min-w-[270px] border-r border-outline-variant/40 bg-surface-container-low flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-outline-variant/40">
        <span className="material-symbols-outlined text-primary text-3xl">factory</span>
        <div>
          <h1 className="text-sm font-semibold text-on-surface leading-tight">Global Ops</h1>
          <p className="text-[11px] text-on-surface-variant leading-tight">V3.2.1</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                isActive
                  ? 'bg-secondary-container text-on-secondary-container font-bold'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-3 pb-4">
        <button className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface w-full transition-colors">
          <span className="material-symbols-outlined text-[20px]">logout</span>
          <span>Déconnexion</span>
        </button>
      </div>
    </aside>
  )
}
