import { Routes, Route } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import DashboardPage from './pages/DashboardPage'
import OrdersPage from './pages/OrdersPage'
import PlanningPage from './pages/PlanningPage'
import BacklogPage from './pages/BacklogPage'
import DatabasePage from './pages/DatabasePage'
import ArticleDetailPage from './pages/ArticleDetailPage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/planning" element={<PlanningPage />} />
        <Route path="/backlog" element={<BacklogPage />} />
        <Route path="/database" element={<DatabasePage />} />
        <Route path="/articles" element={<DatabasePage />} />
        <Route path="/articles/:id" element={<ArticleDetailPage />} />
      </Route>
    </Routes>
  )
}
