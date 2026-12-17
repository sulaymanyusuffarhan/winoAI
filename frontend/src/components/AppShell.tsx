import {
  BarChart3,
  Bell,
  BookOpenText,
  Bot,
  ChevronLeft,
  ChevronRight,
  FileStack,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  PanelLeftClose,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { ConnectionStatus } from '../types'

interface SystemContextValue {
  status: ConnectionStatus | null
  refreshStatus: () => Promise<void>
}

const SystemContext = createContext<SystemContextValue>({ status: null, refreshStatus: async () => undefined })
export const useSystemStatus = () => useContext(SystemContext)

const navItems = [
  { to: '/', label: 'Muhtasari', icon: LayoutDashboard, end: true },
  { to: '/nyaraka', label: 'Maktaba ya Nyaraka', icon: FileStack },
  { to: '/uliza', label: 'Uliza Kioo', icon: Bot, accent: true },
  { to: '/utekelezaji', label: 'Utekelezaji', icon: BarChart3 },
  { to: '/sera', label: 'Policy Lab', icon: BookOpenText },
]

const routeTitles: Record<string, { section: string; title: string }> = {
  '/': { section: 'Kituo cha Uamuzi', title: 'Muhtasari Mkuu' },
  '/nyaraka': { section: 'Maarifa', title: 'Maktaba ya Nyaraka' },
  '/uliza': { section: 'Uchambuzi wa AI', title: 'Uliza Kioo' },
  '/utekelezaji': { section: 'Delivery Unit', title: 'Ufuatiliaji wa Utekelezaji' },
  '/sera': { section: 'Policy Lab', title: 'Uchambuzi wa Sera' },
  '/mipangilio': { section: 'Mfumo', title: 'Mipangilio ya Ndani' },
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [status, setStatus] = useState<ConnectionStatus | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const title = routeTitles[location.pathname] ?? routeTitles['/']

  const refreshStatus = async () => {
    try {
      const result = await fetch('/api/status').then((response) => response.json()) as ConnectionStatus
      setStatus(result)
    } catch {
      setStatus({ connected: false, base_url: '', models: [], chat_model: '', embedding_model: '', message: 'Backend haipatikani' })
    }
  }

  useEffect(() => {
    void refreshStatus()
    const timer = window.setInterval(() => void refreshStatus(), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => setMobileOpen(false), [location.pathname])

  const contextValue = useMemo(() => ({ status, refreshStatus }), [status])

  return (
    <SystemContext.Provider value={contextValue}>
      <div className={`app-shell ${collapsed ? 'app-shell--collapsed' : ''}`}>
        {mobileOpen && <button className="sidebar-scrim" aria-label="Funga menyu" onClick={() => setMobileOpen(false)} />}
        <aside className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`}>
          <div className="sidebar__brand">
            <div className="brand-mark" aria-hidden="true">
              <span className="brand-mark__corner" />
              <span className="brand-mark__lens" />
            </div>
            <div className="brand-copy">
              <strong>KIOO</strong>
              <span>POLICY &amp; DELIVERY AI</span>
            </div>
            <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Funga menyu">
              <X size={20} />
            </button>
          </div>

          <div className="sidebar__workspace">
            <div className="workspace-seal"><ShieldCheck size={17} /></div>
            <div className="workspace-copy">
              <span>Workspace ya ndani</span>
              <strong>Kituo cha Uamuzi</strong>
            </div>
            <ChevronRight size={16} className="workspace-chevron" />
          </div>

          <nav className="sidebar__nav" aria-label="Menyu kuu">
            <span className="nav-heading">Kazi kuu</span>
            {navItems.map(({ to, label, icon: Icon, end, accent }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''} ${accent ? 'nav-item--accent' : ''}`}
                title={collapsed ? label : undefined}
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{label}</span>
                {accent && <i className="nav-spark"><Sparkles size={11} /></i>}
              </NavLink>
            ))}
          </nav>

          <div className="sidebar__bottom">
            <NavLink to="/mipangilio" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
              <Settings size={19} strokeWidth={1.8} />
              <span>Mipangilio</span>
            </NavLink>
            <div className="privacy-card">
              <div className="privacy-card__icon"><LockKeyhole size={16} /></div>
              <div>
                <strong>100% ndani ya kifaa</strong>
                <span>Data haitoki nje</span>
              </div>
            </div>
            <button className="collapse-button" onClick={() => setCollapsed((value) => !value)}>
              {collapsed ? <ChevronRight size={17} /> : <PanelLeftClose size={17} />}
              <span>Fupisha menyu</span>
            </button>
          </div>
        </aside>

        <div className="app-main">
          <header className="topbar">
            <div className="topbar__title">
              <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Fungua menyu">
                <Menu size={21} />
              </button>
              <div>
                <span>{title.section}</span>
                <h1>{title.title}</h1>
              </div>
            </div>
            <div className="topbar__actions">
              <button className="top-search" onClick={() => navigate('/uliza')}>
                <Search size={17} />
                <span>Tafuta au uliza...</span>
                <kbd>⌘ K</kbd>
              </button>
              <div className={`local-status ${status?.connected ? 'is-connected' : ''}`} title={status?.message}>
                <i />
                <div>
                  <span>AI ya ndani</span>
                  <strong>{status?.connected ? 'Imeunganishwa' : 'Fallback salama'}</strong>
                </div>
              </div>
              <button className="icon-button topbar-bell" aria-label="Arifa">
                <Bell size={19} />
                <i />
              </button>
              <button className="profile-button" title="Wasifu wa mtumiaji">
                <span>KM</span>
              </button>
            </div>
          </header>

          <main className="page-container">
            <Outlet />
          </main>
        </div>
      </div>
    </SystemContext.Provider>
  )
}
