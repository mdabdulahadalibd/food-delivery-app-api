import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowUpRight, BadgeCheck, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Clock3, LayoutDashboard, LogOut, MapPin, Menu,
  Plus, RefreshCw, Search, ShieldCheck, ShoppingBag, SlidersHorizontal,
  Store, Tag, Trash2, Users, Utensils, X
} from 'lucide-react'
import './App.css'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/admin')
  .replace(/\/$/, '')
const TOKEN_KEY = 'food-admin-token'
const CURRENT_YEAR = new Date().getFullYear()

class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {})
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(payload.message || 'Request failed. Please try again.', response.status)
  return payload
}

const navigation = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'restaurants', label: 'Restaurants', icon: Store },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'categories', label: 'Categories', icon: Tag },
]

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(value))
}

function initials(value = '') {
  return value.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const result = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      onLogin(result.data.token, result.data.admin)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="login-brand">
          <div className="brand-mark"><Utensils size={22} /></div>
          <span>Table<span className="brand-accent">Dash</span></span>
        </div>
        <div className="login-eyebrow"><ShieldCheck size={15} /> SECURE ADMIN ACCESS</div>
        <h1>Welcome back</h1>
        <p className="login-copy">Sign in to manage restaurants, customers, and your marketplace.</p>
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="admin-email">Admin email</label>
          <input id="admin-email" type="email" autoComplete="username" required value={email}
            onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" />
          <label htmlFor="admin-password">Password</label>
          <input id="admin-password" type="password" autoComplete="current-password" required value={password}
            onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
          {error && <div className="inline-error">{error}</div>}
          <button className="button button-primary login-submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Signing in</> : <>Sign in <ChevronRight size={17} /></>}
          </button>
        </form>
        <div className="login-foot"><ShieldCheck size={14} /> Your admin session is private and expires after 8 hours.</div>
      </section>
      <aside className="login-aside">
        <div className="aside-glow" />
        <div className="aside-content">
          <div className="aside-chip"><span className="live-dot" /> MARKETPLACE CONTROL CENTER</div>
          <h2>Every detail.<br /><span>Under control.</span></h2>
          <p>One calm workspace to keep your food marketplace moving.</p>
          <div className="aside-metrics">
            <div><span className="metric-icon"><Store size={17} /></span><strong>Restaurants</strong><small>Manage every partner</small></div>
            <div><span className="metric-icon"><Users size={17} /></span><strong>Customers</strong><small>Keep your community close</small></div>
            <div><span className="metric-icon"><Tag size={17} /></span><strong>Categories</strong><small>Organize your marketplace</small></div>
          </div>
        </div>
        <div className="aside-bottom"><span>TABLEDASH ADMIN</span><span>BUILT FOR BETTER SERVICE</span></div>
      </aside>
    </main>
  )
}

function StatusBadge({ active, children }) {
  return <span className={`status-badge ${active ? 'status-active' : 'status-inactive'}`}>
    <span className="status-dot" />{children || (active ? 'Active' : 'Suspended')}
  </span>
}

function Avatar({ src, name, className = '' }) {
  return src
    ? <img className={`avatar ${className}`} src={src} alt="" />
    : <span className={`avatar avatar-fallback ${className}`}>{initials(name)}</span>
}

function StatCard({ title, value, note, icon: Icon, tone, trend }) {
  return (
    <article className="stat-card">
      <div className="stat-top"><span className={`stat-icon ${tone}`}><Icon size={19} /></span>
        <span className="stat-trend"><ArrowUpRight size={14} /> {trend}</span></div>
      <div className="stat-value">{value ?? '—'}</div>
      <div className="stat-title">{title}</div>
      <div className="stat-note">{note}</div>
    </article>
  )
}

function EmptyState({ icon: Icon, title, copy, action }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={22} /></span>
    <strong>{title}</strong><p>{copy}</p>{action}</div>
}

function Modal({ type, item, categories, onClose, onSave, saving }) {
  const isEdit = Boolean(item?._id)
  const title = `${isEdit ? 'Edit' : 'Add'} ${type === 'restaurant' ? 'restaurant' : type === 'customer' ? 'customer' : 'category'}`
  const imageFieldName = type === 'restaurant'
    ? 'restaurantImage'
    : type === 'customer'
      ? 'customerImage'
      : 'categoryImage'

  function submit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(formData.entries())
    const imageFile = formData.get(imageFieldName)
    delete values[imageFieldName]
    for (const key of ['is_open', 'is_verified', 'is_active']) {
      values[key] = formData.has(key)
    }
    if (type === 'restaurant' && values.category === '') values.category = null
    for (const key of ['latitude', 'longitude']) {
      if (values[key] !== undefined && values[key] !== '') values[key] = Number(values[key])
      else if (values[key] === '') delete values[key]
    }
    if (type === 'customer' && isEdit && !values.password) delete values.password
    onSave(values, imageFile instanceof File && imageFile.size ? imageFile : null, imageFieldName)
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header"><div><span className="modal-kicker">MARKETPLACE MANAGEMENT</span>
          <h2 id="modal-title">{title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></header>
        <form onSubmit={submit}>
          <div className="modal-body">
            {type === 'restaurant' && <>
              <div className="field-grid">
                <Field label="Restaurant name" name="restaurant_name" required defaultValue={item?.restaurant_name} />
                <Field label="Email address" name="email" type="email" required defaultValue={item?.email} />
                {!isEdit && <Field label="Temporary password" name="password" type="password" required minLength="8" />}
                <ImageUploadField fieldName={imageFieldName} imageUrl={item?.profile_image} label="Restaurant image" />
                <Field label="Description" name="description" defaultValue={item?.description} />
                <Field label="Address" name="address" defaultValue={item?.address} />
                <Field label="Latitude" name="latitude" type="number" step="any" defaultValue={item?.latitude} />
                <Field label="Longitude" name="longitude" type="number" step="any" defaultValue={item?.longitude} />
                <Field label="Opening time" name="opening_time" type="time" defaultValue={item?.opening_time} />
                <Field label="Closing time" name="closing_time" type="time" defaultValue={item?.closing_time} />
                <label className="field"><span>Category</span><select name="category" defaultValue={item?.category?._id || item?.category || ''}>
                  <option value="">Uncategorized</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
                </select></label>
                <label className="field"><span>Account status</span><select name="account_status" defaultValue={item?.account_status || 'active'}>
                  <option value="active">Active</option><option value="suspended">Suspended</option>
                </select></label>
              </div>
              <div className="toggle-row">
                <label className="check-field"><input type="checkbox" name="is_open" defaultChecked={item?.is_open ?? true} /><span>Restaurant is currently open</span></label>
                <label className="check-field"><input type="checkbox" name="is_verified" defaultChecked={item?.is_verified ?? false} /><span>Email verified</span></label>
              </div>
            </>}
            {type === 'customer' && <>
              <div className="field-grid">
                <Field label="Full name" name="name" required defaultValue={item?.name} />
                <Field label="Email address" name="email" type="email" required defaultValue={item?.email} />
                <Field label="Phone number" name="phone" defaultValue={item?.phone} />
                <Field label="Address" name="address" defaultValue={item?.address} />
                <ImageUploadField fieldName={imageFieldName} imageUrl={item?.profile_image} label="Customer profile image" />
                <label className="field"><span>Account status</span><select name="account_status" defaultValue={item?.account_status || 'active'}>
                  <option value="active">Active</option><option value="suspended">Suspended</option>
                </select></label>
                {!isEdit && <Field label="Temporary password" name="password" type="password" required minLength="8" />}
                {isEdit && <Field label="Reset password (optional)" name="password" type="password" minLength="8" placeholder="Leave blank to keep current" />}
              </div>
              <label className="check-field standalone-check"><input type="checkbox" name="is_verified" defaultChecked={item?.is_verified ?? false} /><span>Email verified</span></label>
            </>}
            {type === 'category' && <>
              <div className="field-grid">
                <Field label="Category name" name="name" required defaultValue={item?.name} />
                <Field label="Short description" name="description" defaultValue={item?.description} />
                <ImageUploadField fieldName={imageFieldName} imageUrl={item?.image_url} label="Category image" />
              </div>
              <label className="check-field standalone-check"><input type="checkbox" name="is_active" defaultChecked={item?.is_active ?? true} /><span>Category is active</span></label>
            </>}
          </div>
          <footer className="modal-footer"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
            <button className="button button-primary" disabled={saving}>{saving ? <><span className="spinner" /> Saving</> : <><Check size={16} /> Save changes</>}</button></footer>
        </form>
      </section>
    </div>
  )
}

function Field({ label, name, type = 'text', ...props }) {
  return <label className="field"><span>{label}</span><input name={name} type={type} {...props} /></label>
}

function ImageUploadField({ fieldName, imageUrl, label }) {
  return <label className="field image-upload-field"><span>{label} <small>Optional · max 500 KB</small></span>
    <input name={fieldName} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff,image/avif,image/heic,image/heif,image/x-icon,.ico" />
    {imageUrl && <span className="current-image"><img src={imageUrl} alt="" /> Current image</span>}
  </label>
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '')
  const [admin, setAdmin] = useState(null)
  const [activePage, setActivePage] = useState('dashboard')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [dashboard, setDashboard] = useState(null)
  const [restaurants, setRestaurants] = useState([])
  const [customers, setCustomers] = useState([])
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const activeNavigation = useMemo(() => navigation.find((item) => item.id === activePage), [activePage])

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setAdmin(null)
    setDashboard(null)
    setRestaurants([])
    setCustomers([])
    setCategories([])
  }, [])

  const loadData = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ page: String(currentPage), limit: '10' })
      if (search.trim()) query.set('search', search.trim())
      if (statusFilter !== 'all') query.set('status', statusFilter)
      const [overview, restaurantResult, customerResult, categoryResult] = await Promise.all([
        request('/dashboard', { token }),
        request(`/restaurants?${query}`, { token }),
        request(`/customers?${query}`, { token }),
        request('/categories', { token }),
      ])
      setDashboard(overview.data)
      setRestaurants(restaurantResult.data.items)
      setCustomers(customerResult.data.items)
      setCategories(categoryResult.data.items)
      setPagination(activePage === 'restaurants'
        ? restaurantResult.data.pagination
        : customerResult.data.pagination)
    } catch (loadError) {
      if (loadError.status === 401) logout()
      else setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [token, search, statusFilter, activePage, currentPage, logout])

  useEffect(() => {
    if (!token) return undefined
    const timeout = window.setTimeout(loadData, 220)
    return () => window.clearTimeout(timeout)
  }, [token, loadData, refreshKey])

  useEffect(() => {
    if (!token) return undefined
    let active = true
    request('/auth/me', { token })
      .then((result) => {
        if (active) setAdmin(result.data.admin)
      })
      .catch((profileError) => {
        if (!active) return
        if (profileError.status === 401) logout()
        else setError(profileError.message)
      })
    return () => {
      active = false
    }
  }, [token, logout])

  useEffect(() => {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
  }, [token])

  async function handleLogin(value, profile) {
    sessionStorage.setItem(TOKEN_KEY, value)
    setToken(value)
    setAdmin(profile)
  }

  async function saveRecord(values, imageFile, imageFieldName) {
    setSaving(true)
    setError('')
    try {
      const { type, item } = modal
      let path
      let method
      if (type === 'restaurant') {
        path = item?._id ? `/restaurants/${item._id}` : '/restaurants'
        method = item?._id ? 'PATCH' : 'POST'
      } else if (type === 'customer') {
        path = item?._id ? `/customers/${item._id}` : '/customers'
        method = item?._id ? 'PATCH' : 'POST'
      } else {
        path = item?._id ? `/categories/${item._id}` : '/categories'
        method = item?._id ? 'PATCH' : 'POST'
      }
      let body = JSON.stringify(values)
      if (imageFile) {
        body = new FormData()
        for (const [key, value] of Object.entries(values)) {
          if (value === null && key === 'category') body.append(key, '')
          else if (value !== null && value !== undefined) body.append(key, String(value))
        }
        body.append(imageFieldName, imageFile)
      }
      const response = await request(path, { token, method, body })
      setNotice(response.warning
        ? `${response.message}. ${response.warning}`
        : response.message || 'Changes saved successfully')
      setModal(null)
      setRefreshKey((current) => current + 1)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteRecord(type, item) {
    const label = type === 'restaurant' ? item.restaurant_name : type === 'customer' ? item.name : item.name
    if (!window.confirm(`Delete "${label}"? This action cannot be undone.`)) return
    setError('')
    setNotice('')
    try {
      const result = await request(`/${type === 'category' ? 'categories' : `${type}s`}/${item._id}`, {
        token, method: 'DELETE',
      })
      setNotice(result.warning ? `${result.message}. ${result.warning}` : result.message)
      setRefreshKey((current) => current + 1)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  function selectPage(id) {
    setActivePage(id)
    setSearch('')
    setStatusFilter('all')
    setCurrentPage(1)
    setMobileNavOpen(false)
    setError('')
    setNotice('')
  }

  function updateSearch(value) {
    setCurrentPage(1)
    setSearch(value)
  }

  function updateStatusFilter(value) {
    setCurrentPage(1)
    setStatusFilter(value)
  }

  function changePage(page) {
    setCurrentPage(Math.max(1, Math.min(pagination.pages, page)))
  }

  if (!token) return <Login onLogin={handleLogin} />

  const pageTitle = activeNavigation?.label || 'Overview'
  const rowActions = (item, type) => <div className="row-actions">
    <button className="button button-small button-outline" onClick={() => setModal({ type, item })}>Edit</button>
    <button className="icon-button danger-icon" onClick={() => deleteRecord(type, item)} aria-label={`Delete ${type}`}><Trash2 size={16} /></button>
  </div>

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><div className="brand-mark"><Utensils size={19} /></div>
          <span>Table<span className="brand-accent">Dash</span></span><span className="brand-tag">ADMIN</span>
        </div>
        <div className="workspace-switch"><span className="workspace-icon"><ShoppingBag size={17} /></span>
          <span><strong>Food delivery</strong><small>Workspace</small></span><ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav">
          {navigation.map(({ id, label, icon: Icon }) => <button key={id}
            className={`nav-item ${activePage === id ? 'nav-active' : ''}`}
            onClick={() => selectPage(id)}><Icon size={18} /><span>{label}</span>
            {id === 'restaurants' && dashboard?.totals?.restaurants > 0 && <small>{dashboard.totals.restaurants}</small>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><CircleHelp size={17} /></span>
            <strong>Need a hand?</strong><small>Your admin workspace is ready.</small></div>
          <button className="admin-profile" onClick={logout}><span className="admin-avatar">{initials(admin?.email || 'Admin')}</span>
            <span className="admin-details"><strong>{admin?.email || 'Administrator'}</strong><small>Administrator</small></span>
            <LogOut size={16} /></button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setMobileNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{pageTitle}</strong></div>
          <div className="topbar-actions"><span className="system-status"><span className="live-dot" /> All systems operational</span>
            <button className="icon-button topbar-icon" onClick={() => setRefreshKey((current) => current + 1)} title="Refresh data"><RefreshCw size={17} /></button>
            <span className="topbar-divider" /><Avatar name={admin?.email || 'Admin'} className="topbar-avatar" />
          </div>
        </header>

        <div className="content-wrap">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> FOOD DELIVERY PLATFORM</div>
              <h1>{activePage === 'dashboard' ? 'Good morning' : pageTitle}<span className="heading-period">.</span></h1>
              <p>{activePage === 'dashboard' ? 'Here’s what’s happening across your marketplace today.' : pageDescription(activePage)}</p>
            </div>
            {activePage !== 'dashboard' && activePage !== 'categories' && <button className="button button-primary" onClick={() => setModal({ type: activePage === 'restaurants' ? 'restaurant' : 'customer', item: null })}>
              <Plus size={17} /> Add {activePage === 'restaurants' ? 'restaurant' : 'customer'}</button>}
            {activePage === 'categories' && <button className="button button-primary" onClick={() => setModal({ type: 'category', item: null })}><Plus size={17} /> New category</button>}
          </div>

          {error && <div className="alert alert-error"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}
          {notice && <div className="alert alert-success"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16} /></button></div>}

          {activePage === 'dashboard' && <DashboardPage dashboard={dashboard} restaurants={restaurants} customers={customers} onNavigate={selectPage} loading={loading} />}
          {activePage === 'restaurants' && <RestaurantsPage items={restaurants} loading={loading}
            search={search} setSearch={updateSearch} statusFilter={statusFilter} setStatusFilter={updateStatusFilter}
            rowActions={rowActions} pagination={pagination} onPage={changePage} />}
          {activePage === 'customers' && <CustomersPage items={customers} loading={loading}
            search={search} setSearch={updateSearch} statusFilter={statusFilter} setStatusFilter={updateStatusFilter}
            rowActions={rowActions} pagination={pagination} onPage={changePage} />}
          {activePage === 'categories' && <CategoriesPage items={categories} loading={loading} rowActions={rowActions} onAdd={() => setModal({ type: 'category', item: null })} />}

          <footer className="app-footer"><span>© {CURRENT_YEAR} TableDash Admin</span><span><span className="live-dot" /> Marketplace operations</span></footer>
        </div>
      </main>

      {modal && <Modal type={modal.type} item={modal.item} categories={categories} saving={saving}
        onClose={() => !saving && setModal(null)} onSave={saveRecord} />}
    </div>
  )
}

function pageDescription(page) {
  return {
    restaurants: 'Manage restaurant partners, profiles, and account access.',
    customers: 'View and manage customer accounts and contact details.',
    categories: 'Organize restaurants into clear marketplace categories.',
  }[page]
}

function DashboardPage({ dashboard, restaurants, customers, onNavigate, loading }) {
  const totals = dashboard?.totals
  return <>
    <section className="welcome-banner">
      <div className="welcome-orb orb-one" /><div className="welcome-orb orb-two" />
      <div className="welcome-content"><span className="welcome-kicker"><span className="live-dot" /> LIVE MARKETPLACE SNAPSHOT</span>
        <h2>Your marketplace,<br /><span>at a glance.</span></h2>
        <p>Keep a pulse on the partners and people powering your business.</p>
        <button className="welcome-link" onClick={() => onNavigate('restaurants')}>Explore restaurants <ChevronRight size={16} /></button>
      </div>
      <div className="welcome-art" aria-hidden="true"><div className="art-ring ring-large" /><div className="art-ring ring-small" />
        <div className="art-center"><Utensils size={36} /></div><span className="art-float float-store"><Store size={18} /></span>
        <span className="art-float float-user"><Users size={18} /></span><span className="art-float float-tag"><Tag size={17} /></span>
      </div>
    </section>
    <div className="section-title-row"><div><span className="section-kicker">PERFORMANCE</span><h2>Marketplace overview</h2></div>
      <span className="updated-note"><Clock3 size={14} /> Updated just now</span></div>
    <section className="stats-grid">
      <StatCard title="Total restaurants" value={totals?.restaurants ?? (loading ? '…' : 0)} note={`${totals?.activeRestaurants ?? 0} active partners`} icon={Store} tone="tone-orange" trend="Live" />
      <StatCard title="Total customers" value={totals?.customers ?? (loading ? '…' : 0)} note={`${totals?.activeCustomers ?? 0} active accounts`} icon={Users} tone="tone-purple" trend="Live" />
      <StatCard title="Restaurant categories" value={totals?.categories ?? (loading ? '…' : 0)} note="Marketplace segments" icon={Tag} tone="tone-blue" trend="Live" />
      <StatCard title="Partner activity" value={`${totals?.activeRestaurants ?? 0}/${totals?.restaurants ?? 0}`} note="Restaurants currently active" icon={Activity} tone="tone-green" trend="Live" />
    </section>
    <section className="dashboard-grid">
      <article className="panel recent-panel"><div className="panel-heading"><div><span className="section-kicker">PARTNERS</span><h3>Recently added restaurants</h3></div>
        <button className="text-button" onClick={() => onNavigate('restaurants')}>View all <ChevronRight size={15} /></button></div>
        {restaurants.slice(0, 5).map((item) => <div className="recent-row" key={item._id}><Avatar src={item.profile_image} name={item.restaurant_name} />
          <span className="recent-info"><strong>{item.restaurant_name}</strong><small>{item.email}</small></span><StatusBadge active={item.account_status === 'active'} /></div>)}
        {!restaurants.length && <EmptyState icon={Store} title="No restaurants yet" copy="Restaurant partners will show here when they join." />}
      </article>
      <article className="panel activity-panel"><div className="panel-heading"><div><span className="section-kicker">COMMUNITY</span><h3>Recently joined customers</h3></div>
        <button className="text-button" onClick={() => onNavigate('customers')}>View all <ChevronRight size={15} /></button></div>
        {customers.slice(0, 5).map((item) => <div className="recent-row" key={item._id}><Avatar name={item.name} />
          <span className="recent-info"><strong>{item.name}</strong><small>{item.email}</small></span><span className="recent-date">{formatDate(item.createdAt)}</span></div>)}
        {!customers.length && <EmptyState icon={Users} title="No customers yet" copy="Customer accounts will show here when they join." />}
      </article>
    </section>
  </>
}

function TableToolbar({ search, setSearch, statusFilter, setStatusFilter, placeholder }) {
  return <div className="table-toolbar"><label className="search-box"><Search size={17} />
    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} />
    {search && <button onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}</label>
    <label className="filter-select"><SlidersHorizontal size={15} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
      <option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
    </select><ChevronDown size={14} /></label>
  </div>
}

function PaginationControls({ pagination, onPage, label }) {
  const start = pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0
  const end = Math.min(pagination.page * pagination.limit, pagination.total)
  return <div className="table-footer"><span>Showing <strong>{start}–{end}</strong> of <strong>{pagination.total}</strong> {label}</span>
    <span className="page-control">Page {pagination.page} of {Math.max(pagination.pages, 1)}
      <button onClick={() => onPage(pagination.page - 1)} disabled={pagination.page <= 1} aria-label="Previous page"><ChevronLeft size={15} /></button>
      <button onClick={() => onPage(pagination.page + 1)} disabled={pagination.page >= pagination.pages} aria-label="Next page"><ChevronRight size={15} /></button>
    </span></div>
}

function RestaurantsPage({ items, loading, search, setSearch, statusFilter, setStatusFilter, rowActions, pagination, onPage }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><span className="section-kicker">PARTNER DIRECTORY</span>
    <h3>Restaurant accounts <span className="count-pill">{items.length}</span></h3></div><span className="data-hint"><BadgeCheck size={15} /> Account details are private</span></div>
    <TableToolbar search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} placeholder="Search restaurants, email, address…" />
    <div className="table-scroll"><table><thead><tr><th>RESTAURANT</th><th>LOCATION</th><th>CATEGORY</th><th>STATUS</th><th>VERIFIED</th><th>ADDED</th><th /></tr></thead>
      <tbody>{items.map((item) => <tr key={item._id}><td><div className="table-person"><Avatar src={item.profile_image} name={item.restaurant_name} />
        <span><strong>{item.restaurant_name}</strong><small>{item.email}</small></span></div></td>
        <td><span className="location-cell"><MapPin size={14} />{item.address || '—'}</span></td>
        <td>{item.category?.name || 'Uncategorized'}</td><td><StatusBadge active={item.account_status === 'active'} /></td>
        <td>{item.is_verified ? <span className="verified-cell"><BadgeCheck size={15} /> Verified</span> : <span className="muted-cell">Pending</span>}</td>
        <td>{formatDate(item.createdAt)}</td><td>{rowActions(item, 'restaurant')}</td></tr>)}</tbody>
    </table></div>
    {loading && <div className="table-loading"><span className="spinner" /> Loading restaurants…</div>}
    {!loading && !items.length && <EmptyState icon={Store} title="No matching restaurants" copy={search || statusFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Add your first restaurant partner to get started.'} />}
    {pagination.total > 0 && <PaginationControls pagination={pagination} onPage={onPage} label="restaurants" />}
  </section>
}

function CustomersPage({ items, loading, search, setSearch, statusFilter, setStatusFilter, rowActions, pagination, onPage }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><span className="section-kicker">CUSTOMER DIRECTORY</span>
    <h3>Customer accounts <span className="count-pill">{items.length}</span></h3></div><span className="data-hint"><ShieldCheck size={15} /> Passwords are never displayed</span></div>
    <TableToolbar search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} placeholder="Search name, email, phone…" />
    <div className="table-scroll"><table><thead><tr><th>CUSTOMER</th><th>PHONE</th><th>ADDRESS</th><th>STATUS</th><th>VERIFIED</th><th>JOINED</th><th /></tr></thead>
      <tbody>{items.map((item) => <tr key={item._id}><td><div className="table-person"><Avatar src={item.profile_image} name={item.name} />
        <span><strong>{item.name}</strong><small>{item.email}</small></span></div></td><td>{item.phone || '—'}</td>
        <td>{item.address || '—'}</td><td><StatusBadge active={item.account_status === 'active'} /></td>
        <td>{item.is_verified ? <span className="verified-cell"><BadgeCheck size={15} /> Verified</span> : <span className="muted-cell">Pending</span>}</td>
        <td>{formatDate(item.createdAt)}</td><td>{rowActions(item, 'customer')}</td></tr>)}</tbody>
    </table></div>
    {loading && <div className="table-loading"><span className="spinner" /> Loading customers…</div>}
    {!loading && !items.length && <EmptyState icon={Users} title="No matching customers" copy={search || statusFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Customer accounts will appear here.'} />}
    {pagination.total > 0 && <PaginationControls pagination={pagination} onPage={onPage} label="customers" />}
  </section>
}

function CategoriesPage({ items, loading, rowActions, onAdd }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><span className="section-kicker">MARKETPLACE TAXONOMY</span>
    <h3>Restaurant categories <span className="count-pill">{items.length}</span></h3></div><span className="data-hint"><Tag size={15} /> Used to organize restaurant partners</span></div>
    {loading && <div className="table-loading"><span className="spinner" /> Loading categories…</div>}
    {!loading && !items.length && <EmptyState icon={Tag} title="Build your first category" copy="Create categories like Bangla, Fast Food, or Cafe to organize restaurants."
      action={<button className="button button-primary" onClick={onAdd}><Plus size={16} /> Create category</button>} />}
    {items.length > 0 && <div className="category-grid">{items.map((item, index) => <article className="category-card" key={item._id}>
      <div className={`category-art category-art-${index % 4}`}>{item.image_url
        ? <img className="category-cover" src={item.image_url} alt="" loading="lazy" />
        : <span className="category-art-icon"><Utensils size={22} /></span>}
        <span className="category-restaurant-count"><Store size={13} /> {item.restaurant_count} restaurants</span></div>
      <div className="category-card-body"><div className="category-title"><div><h4>{item.name}</h4><span className="category-slug">/{item.slug}</span></div>
        <StatusBadge active={item.is_active} /></div><p>{item.description || 'No description added yet.'}</p>
        <div className="category-card-footer"><span>Added {formatDate(item.createdAt)}</span>{rowActions(item, 'category')}</div></div>
    </article>)}</div>}
  </section>
}

export default App
