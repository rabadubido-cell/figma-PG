import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, Warehouse, Truck, ShoppingCart, Users,
  BarChart2, Brain, FileText, Shield, Settings, Sparkles, LogOut, Menu, Bell, TrendingUp, Activity
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ThemeToggle } from './ThemeToggle';
import { hasModulePermission, type AdminModule } from '../lib/permissions';
import { fetchNotifications, markNotificationRead, markAllNotificationsRead, type AppNotification } from '../lib/adminData';
import { supabase } from '../lib/supabase';

interface NavItem { label: string; icon: React.ReactNode; href: string; module: AdminModule; }

const navItems: NavItem[] = [
  { label: 'Dashboard', icon: <LayoutDashboard size={17} />, href: '/admin/dashboard', module: 'dashboard' },
  { label: 'Products', icon: <Package size={17} />, href: '/admin/products', module: 'products' },
  { label: 'Inventory', icon: <Warehouse size={17} />, href: '/admin/inventory', module: 'inventory' },
  { label: 'Suppliers', icon: <Truck size={17} />, href: '/admin/suppliers', module: 'suppliers' },
  { label: 'Purchases', icon: <ShoppingCart size={17} />, href: '/admin/purchases', module: 'purchases' },
  { label: 'Customers', icon: <Users size={17} />, href: '/admin/customers', module: 'customers' },
  { label: 'Sales', icon: <TrendingUp size={17} />, href: '/admin/sales', module: 'sales' },
  { label: 'Online Orders', icon: <Package size={17} />, href: '/admin/orders', module: 'orders' },
  { label: 'Customer Insights', icon: <BarChart2 size={17} />, href: '/admin/insights', module: 'insights' },
  { label: 'Recommendations', icon: <Brain size={17} />, href: '/admin/recommendations', module: 'recommendations' },
  { label: 'Reports', icon: <FileText size={17} />, href: '/admin/reports', module: 'reports' },
  { label: 'Users and Roles', icon: <Shield size={17} />, href: '/admin/users', module: 'users' },
  { label: 'Activity Log', icon: <Activity size={17} />, href: '/admin/activity', module: 'activity' },
  { label: 'Settings', icon: <Settings size={17} />, href: '/admin/settings', module: 'settings' },
];

export default function AdminSidebar({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { toggleTheme } = useTheme();

  const isActive = (href: string) => location.pathname === href;

  const handleLogout = () => { logout(); navigate('/'); };

  const roleLabel: Record<string, string> = {
    super_admin: 'P&G Super Administrator',
    beauty_admin: 'Beauty Administrator',
    beauty_staff: 'Beauty Staff',
  };
  const visibleNavItems = navItems.filter(item => hasModulePermission(user, item.module));

  const [notifs, setNotifs] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void fetchNotifications()
      .then(rows => { console.debug('[notifications] admin fetched', rows.length, 'for', user.id); if (active) setNotifs(rows); })
      .catch(err => console.error('[notifications] admin fetch failed:', err));
    const channel = supabase
      .channel('admin-notifications:' + user.id)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => setNotifs(prev => [payload.new as AppNotification, ...prev].slice(0, 50)),
      )
      .subscribe((status) => { console.debug('[notifications] admin realtime', status); });
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [user?.id]);

  const unreadCount = notifs.filter(n => !n.read).length;

  const markAllRead = () => {
    setNotifs(prev => prev.map(n => ({ ...n, read: true })));
    void markAllNotificationsRead().catch(() => undefined);
  };

  const openNotification = (n: AppNotification) => {
    if (!n.read) {
      setNotifs(prev => prev.map(x => (x.notification_id === n.notification_id ? { ...x, read: true } : x)));
      void markNotificationRead(n.notification_id).catch(() => undefined);
    }
    setNotifOpen(false);
    if (n.type === 'stock_movement') navigate('/admin/inventory');
    else if (n.type.startsWith('purchase_order')) navigate('/admin/purchases');
    else navigate('/admin/orders');
  };

  const notifDot = (type: string) => {
    if (type === 'new_order') return 'bg-blue-400';
    if (type === 'stock_movement') return 'bg-amber-400';
    if (type.startsWith('purchase_order')) return 'bg-emerald-400';
    return 'bg-[var(--primary)]';
  };

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} hr ago`;
    const d = Math.floor(h / 24);
    return `${d} day${d === 1 ? '' : 's'} ago`;
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10">
        <div className="w-8 h-8 rounded-lg bg-[var(--primary)] flex items-center justify-center flex-shrink-0">
          <Sparkles size={16} className="text-white" />
        </div>
        {!collapsed && (
          <div>
            <div className="text-white font-semibold text-sm leading-none">P&G Beauty</div>
            <div className="text-white/75 text-[10px] mt-0.5 font-mono">MIS Admin</div>
          </div>
        )}
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto py-3 px-2 scrollbar-hide">
        {visibleNavItems.map(item => (
          <Link
            key={item.label}
            to={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius)] text-sm font-medium transition-all mb-0.5 ${
              isActive(item.href)
                ? 'bg-[var(--primary)] text-white'
                : 'text-white/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && <span>{item.label}</span>}
          </Link>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className={`flex items-center gap-3 px-2 py-2 ${collapsed ? 'justify-center' : ''}`}>
          <div className="w-7 h-7 rounded-full bg-[var(--primary)]/30 flex items-center justify-center flex-shrink-0 text-xs text-white font-semibold">
            {user?.initials || 'A'}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-medium truncate">{roleLabel[user?.role || ''] || 'Admin'}</div>
              <div className="text-white/70 text-[10px] truncate">{user?.email}</div>
            </div>
          )}
          {!collapsed && (
            <button onClick={handleLogout} title="Sign out" className="text-white/70 hover:text-white transition-colors p-1 rounded hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <LogOut size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[var(--background)] overflow-hidden">
      {/* Desktop sidebar */}
      <aside className={`hidden md:flex flex-col flex-shrink-0 bg-[var(--slate-admin)] transition-all duration-300 ${collapsed ? 'w-16' : 'w-56'}`}>
        <SidebarContent />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-56 bg-[var(--slate-admin)] h-full animate-slide-in">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 flex items-center justify-between px-4 border-b border-[var(--border)] bg-[var(--card)] flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setCollapsed(c => !c)} className="hidden md:flex w-8 h-8 items-center justify-center rounded-[var(--radius)] hover:bg-[var(--secondary)] text-[var(--muted-foreground)] transition-colors">
              <Menu size={16} />
            </button>
            <button onClick={() => setMobileOpen(true)} className="md:hidden w-8 h-8 flex items-center justify-center rounded-[var(--radius)] hover:bg-[var(--secondary)] text-[var(--muted-foreground)] transition-colors">
              <Menu size={16} />
            </button>
          </div>
          <div className="flex items-center gap-2">
            {/* Notification bell */}
            <div className="relative">
              <button onClick={() => setNotifOpen(o => !o)} className="relative w-8 h-8 flex items-center justify-center rounded-[var(--radius)] hover:bg-[var(--secondary)] text-[var(--muted-foreground)] transition-colors">
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--primary)] text-white text-[10px] font-semibold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 top-10 z-40 w-72 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                      <span className="font-semibold text-sm">Notifications</span>
                      <button onClick={markAllRead} disabled={unreadCount === 0} className="text-xs text-[var(--primary)] font-medium hover:underline disabled:opacity-40 disabled:no-underline">Mark all read</button>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifs.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-[var(--muted-foreground)]">No notifications yet.</p>
                      ) : notifs.map(n => (
                        <button
                          key={n.notification_id}
                          onClick={() => openNotification(n)}
                          className={`w-full flex items-start gap-3 px-4 py-3 border-b border-[var(--border)] last:border-0 hover:bg-[var(--secondary)] transition-colors text-left ${n.read ? '' : 'bg-[var(--secondary)]/40'}`}
                        >
                          <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${notifDot(n.type)}`} />
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs leading-snug ${n.read ? 'text-[var(--muted-foreground)]' : 'font-medium text-[var(--foreground)]'}`}>{n.title}</p>
                            <p className="text-[11px] text-[var(--muted-foreground)] leading-snug mt-0.5">{n.message}</p>
                            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">{timeAgo(n.created_at)}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
            <ThemeToggle />
            <div className="w-7 h-7 rounded-full bg-[var(--primary)]/20 flex items-center justify-center text-xs text-[var(--primary)] font-semibold">
              {user?.initials || 'A'}
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
