import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

const pageTitles: Record<string, string> = {
  '/': 'Visualisation des Statuts',
  '/orders': 'Gestion des Commandes',
  '/planning': 'Planification Hebdomadaire',
  '/backlog': 'Backlog Management',
  '/database': 'Industrial Ops Manager',
  '/articles': 'Industrial Ops Manager',
}

export default function AppLayout() {
  const location = useLocation()
  const title = pageTitles[location.pathname] || 'Industrial Ops Manager'

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar title={title} />
        <div className="flex-1 overflow-y-auto p-lg bg-background">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
