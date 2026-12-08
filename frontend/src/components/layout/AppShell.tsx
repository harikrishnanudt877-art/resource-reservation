import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell, CalendarDays, ChevronDown, Command, LayoutDashboard, LogOut,
  Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Shield,
  Sun, Users, X, Building2,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../../lib/api-client'
import { useAuth } from '../../contexts/useAuth'
import { useTheme } from '../../contexts/useTheme'
import { roleNames } from '../../data/campusData'

export function AppShell() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [signOutError, setSignOutError] = useState('')
  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiClient.get<{ unread: number }>('/notifications?pageSize=1')).data.unread,
  })

  if (!user) return null

  const closeMobile = () => setMobileOpen(false)
  const navItems = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/resources', label: 'Explore resources', icon: Building2 },
    { to: '/app/reservations', label: 'My reservations', icon: CalendarDays },
    ...(user.role === 'admin'
      ? [
          { to: '/app/manage/resources', label: 'Manage resources', icon: Shield },
          { to: '/app/manage/users', label: 'People & access', icon: Users },
          { to: '/app/manage/locations', label: 'Departments & buildings', icon: Building2 },
          { to: '/app/manage/reservations', label: 'Manage reservations', icon: CalendarDays },
          { to: '/app/manage/notifications', label: 'Campus announcements', icon: Bell },
          { to: '/app/manage/audit', label: 'Audit logs', icon: Shield },
          { to: '/app/manage/settings', label: 'Campus settings', icon: Settings },
        ]
      : []),
    ...(['faculty', 'admin'].includes(user.role)
      ? [{ to: '/app/manage/approvals', label: 'Student approvals', icon: Users }]
      : []),
  ]

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(`/app/resources${query ? `?search=${encodeURIComponent(query)}` : ''}`)
  }

  async function handleSignOut() {
    setSignOutError('')
    try {
      await signOut()
    } catch {
      setSignOutError('Sign out could not reach the server. Please try again.')
    }
    navigate('/login', { replace: true })
  }

  const sidebar = (
    <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="brand-row">
        <NavLink to="/" className="brand" onClick={closeMobile}>
          <span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span>
          {!collapsed && <span>campus<span className="brand-light">sphere</span></span>}
        </NavLink>
        <button className="icon-button collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <button className="icon-button mobile-close" aria-label="Close menu" onClick={closeMobile}><X size={20} /></button>
      </div>

      <div className="workspace-picker">
        <span className="workspace-avatar">{user.campus.name.slice(0, 1).toUpperCase()}</span>
        {!collapsed && <><span className="workspace-label"><b>{user.campus.name}</b><small>Campus workspace</small></span><ChevronDown size={15} /></>}
      </div>

      <div className="nav-section-label">{!collapsed && 'WORKSPACE'}</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} title={collapsed ? label : undefined} onClick={closeMobile} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="nav-section-label">{!collapsed && 'PERSONAL'}</div>
      <nav className="sidebar-nav">
        <NavLink to="/app/notifications" title={collapsed ? 'Notifications' : undefined} onClick={closeMobile} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
          <Bell size={18} strokeWidth={1.8} /><span>Notifications</span>{Boolean(notificationsQuery.data) && <i className="nav-count">{notificationsQuery.data}</i>}
        </NavLink>
        <NavLink to="/app/settings" title={collapsed ? 'Settings' : undefined} onClick={closeMobile} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
          <Settings size={18} strokeWidth={1.8} /><span>Settings</span>
        </NavLink>
      </nav>

      <div className="sidebar-spacer" />
      {!collapsed && (
        <div className="help-card">
          <div className="help-icon"><span>✦</span></div>
          <b>Need a hand?</b>
          <p>Our campus team is here to help you.</p>
          <button onClick={() => window.open('mailto:campus-support@example.edu')}>Contact support <span>↗</span></button>
        </div>
      )}
      <div className="user-card">
        <button className="user-card-main" onClick={() => navigate('/app/settings')} title="Open profile settings">
          <span className="avatar">{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
          {!collapsed && <span className="user-meta"><b>{user.name}</b><small>{roleNames[user.role]}</small></span>}
        </button>
        {!collapsed && <button className="user-logout" aria-label="Sign out" onClick={() => void handleSignOut()}><LogOut size={16} /></button>}
      </div>
    </aside>
  )

  return (
    <div className={`app-layout ${collapsed ? 'app-collapsed' : ''}`}>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div className="mobile-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeMobile}>
            <motion.div initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} onClick={(event) => event.stopPropagation()}>{sidebar}</motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="desktop-sidebar">{sidebar}</div>
      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <form className="global-search" onSubmit={handleSearch}>
            <Search size={17} />
            <input aria-label="Search campus resources" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search resources, buildings..." />
            <kbd>⌘ K</kbd>
          </form>
          <div className="topbar-actions">
            <button className="icon-button theme-toggle" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={toggleTheme}>
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button className="icon-button topbar-notifications" aria-label={`Open notifications${notificationsQuery.data ? ` (${notificationsQuery.data} unread)` : ''}`} onClick={() => navigate('/app/notifications')}>
              <Bell size={18} />{Boolean(notificationsQuery.data) && <i />}
            </button>
            <button className="topbar-profile" onClick={() => navigate('/app/settings')}>
              <span className="avatar avatar-small">{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
        <main className="page-content"><Outlet /></main>
      </div>
    </div>
  )
}
