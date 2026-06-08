import type { ProductionLine } from '@/types'

interface ProductionLineCardProps {
  line: ProductionLine
}

const statusConfig: Record<string, { label: string; dot: string; bar: string; textColor: string }> = {
  'EN COURS': { label: 'EN COURS', dot: 'bg-on-tertiary-container', bar: 'bg-primary', textColor: 'text-on-tertiary-container' },
  'ALERTE DÉLAI': { label: 'ALERTE DÉLAI', dot: 'bg-error', bar: 'bg-error', textColor: 'text-error' },
  'STATIONNAIRE': { label: 'STATIONNAIRE', dot: 'bg-primary-fixed-dim', bar: 'bg-on-tertiary-container', textColor: 'text-on-surface-variant' },
}

const roleTitles: Record<string, string> = {
  'M. Renault': 'Chef d\'équipe',
  'J. Dupont': 'Opérateur',
  'S. Martin': 'Expert Flux',
}

export default function ProductionLineCard({ line }: ProductionLineCardProps) {
  const status = statusConfig[line.status] || { label: line.status, dot: 'bg-gray-400', bar: 'bg-primary', textColor: 'text-on-surface-variant' }
  const pct = line.progress_pct ?? (line.target_units > 0 ? Math.round((line.completed_units / line.target_units) * 100) : 0)
  const initials = line.supervisor ? line.supervisor.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase() : '??'
  const roleTitle = line.supervisor ? (roleTitles[line.supervisor] || 'Superviseur') : 'Non assigné'

  const pulseClass = line.status === 'EN COURS' ? 'animate-pulse' : ''

  return (
    <div className="bg-surface border border-outline-variant rounded-xl overflow-hidden hover:shadow-md transition-shadow">
      <div className="p-4 border-b border-outline-variant flex justify-between items-start">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <span className={`w-2 h-2 rounded-full ${status.dot} ${pulseClass}`} />
            <span className={`text-xs font-semibold ${status.textColor}`}>{status.label}</span>
          </div>
          <h4 className="text-sm font-semibold text-on-surface">{line.name}</h4>
        </div>
        <span className="text-xs font-medium text-on-surface-variant">#{line.code}</span>
      </div>
      <div className="p-4 space-y-3">
        <div>
          <div className="flex justify-between text-xs font-semibold text-on-surface-variant mb-1">
            <span>Progression</span>
            <span>{pct}%</span>
          </div>
          <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${status.bar}`} style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-primary-container text-white flex items-center justify-center text-[11px] font-semibold">
              {initials}
            </div>
            <div>
              <p className="text-xs font-semibold text-on-surface">{line.supervisor || 'Non assigné'}</p>
              <p className="text-[10px] text-on-surface-variant">{roleTitle}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-on-surface">{line.completed_units.toLocaleString()} / {line.target_units.toLocaleString()}</p>
            <p className="text-[10px] text-on-surface-variant">Unités Target</p>
          </div>
        </div>
      </div>
    </div>
  )
}
