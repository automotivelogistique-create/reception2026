interface TopBarProps {
  title: string
}

export default function TopBar({ title }: TopBarProps) {
  return (
    <header className="h-16 bg-surface border-b border-outline-variant flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-4">
        <h2 className="text-[24px] leading-8 font-bold text-primary">{title}</h2>
        <div className="hidden lg:block relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
          <input
            type="text"
            placeholder="Rechercher..."
            className="pl-9 pr-4 py-1.5 text-sm bg-surface-container border-none rounded-full text-on-surface placeholder:text-on-surface-variant outline-none focus:ring-2 focus:ring-primary w-64"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high transition-colors">
          <span className="material-symbols-outlined text-[22px]">notifications</span>
        </button>
        <button className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high transition-colors">
          <span className="material-symbols-outlined text-[22px]">help</span>
        </button>
        <button className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high transition-colors">
          <span className="material-symbols-outlined text-[22px]">settings</span>
        </button>

        <div className="w-px h-8 bg-outline-variant mx-1" />

        <div className="flex items-center gap-2 cursor-pointer hover:bg-surface-container-high p-1 rounded-full pr-2 transition-colors">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-semibold">
            DO
          </div>
          <span className="text-xs font-semibold text-on-surface hidden xl:block tracking-wide">Directeur Ops</span>
        </div>
      </div>
    </header>
  )
}
