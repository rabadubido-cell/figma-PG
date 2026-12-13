import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, TrendingDown, Users, Package, AlertTriangle, Brain, ArrowUpRight } from 'lucide-react';
import { Card, Badge, Select, useToast, ToastContainer } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import AdminSidebar from '../../components/AdminSidebar';
import { fetchDashboardData } from '../../lib/adminData';
import { expireEndedDiscounts } from '../../lib/catalog';

const colorMap: Record<string, string> = {
  emerald: 'bg-[var(--success-bg)] text-[var(--success-fg)]',
  blue: 'bg-[var(--info-bg)] text-[var(--info-fg)]',
  amber: 'bg-[var(--warning-bg)] text-[var(--warning-fg)]',
  rose: 'bg-[var(--rose-light)] text-[var(--primary)]',
};

const categoryColors = ['#B5697A', '#5B8C85', '#D4944C', '#6F82A8', '#8B6B9E', '#7A8F52'];
const topProductColors = ['#B5697A', '#5B8C85', '#D4944C', '#6F82A8', '#8B6B9E', '#7A8F52'];
const yearPalette = ['#B5697A', '#5B8C85', '#D4944C', '#6F82A8', '#8B6B9E', '#7A8F52'];

const trendFilters = [
  { value: '1m', label: 'This month', months: 1 },
  { value: '3m', label: 'Past 3 months', months: 3 },
  { value: '6m', label: 'Past 6 months', months: 6 },
  { value: '9m', label: 'Past 9 months', months: 9 },
  { value: '1y', label: '1 year', months: 12 },
  { value: '3y', label: '3 years', months: 36 },
] as const;

export default function AdminDashboard() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const [dashboard, setDashboard] = useState<any>({ salesData: [], topProducts: [], categoryData: [], expiringVariants: [], totalSales: 0, customerCount: 0, activeCustomerCount: 0, productCount: 0, supplierCount: 0, inventoryUnits: 0, lowStock: 0 });
  const [error, setError] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] = useState<string>('6m');
  const { toasts, add: addToast, remove } = useToast();
  // useToast() returns a fresh `add` each render; keep it in a ref so the
  // polling effect below does not restart (and re-poll) on every render.
  const addToastRef = useRef(addToast);
  addToastRef.current = addToast;
  useEffect(() => {
    const refresh = () => {
      void fetchDashboardData()
        .then(data => { setDashboard(data); setError(null); })
        .catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load dashboard data.'));
      // Sale windows that just ended: revert price in the DB and tell the admin.
      void expireEndedDiscounts().then(names => {
        if (!names.length) return;
        addToastRef.current('info', names.length === 1
          ? `Sale ended for ${names[0]} — the price has been restored.`
          : `Sales ended for ${names.length} products (e.g. ${names[0]}) — prices restored.`);
      }).catch(() => undefined);
    };
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const { salesData, topProducts, categoryData } = dashboard;
  const activeFilter = trendFilters.find(filter => filter.value === timeFilter) || trendFilters[2];
  const isQuarterly = timeFilter === '1y' || timeFilter === '3y';

  // Monthly window anchored on the newest month present in the data so a filter
  // never renders an empty chart before the current month has sales.
  const monthlyFiltered = useMemo(() => {
    if (!salesData.length) return [];
    const latest = new Date(salesData[salesData.length - 1].month_date);
    const cutoff = new Date(latest.getFullYear(), latest.getMonth() - (activeFilter.months - 1), 1);
    return salesData.filter((row: any) => new Date(row.month_date) >= cutoff);
  }, [salesData, activeFilter.months]);

  // Quarterly bars for 1y/3y: sum the monthly rows into Q1–Q4 buckets.
  const quarterlyData = useMemo(() => {
    if (!isQuarterly) return [];
    const buckets = new Map<string, { label: string; year: number; quarter: number; sales: number }>();
    for (const row of monthlyFiltered) {
      const date = new Date(row.month_date);
      const year = date.getFullYear();
      const quarter = Math.floor(date.getMonth() / 3) + 1;
      const key = `${year}-Q${quarter}`;
      const bucket = buckets.get(key) || { label: `Q${quarter} ${year}`, year, quarter, sales: 0 };
      bucket.sales += Number(row.sales || 0);
      buckets.set(key, bucket);
    }
    return Array.from(buckets.values()).sort((left, right) => left.year - right.year || left.quarter - right.quarter);
  }, [monthlyFiltered, isQuarterly]);

  // One colour per year for the 3-year view.
  const yearColorMap = useMemo(() => {
    const years = Array.from(new Set(quarterlyData.map(row => row.year))).sort((a, b) => a - b);
    return new Map(years.map((year, index) => [year, yearPalette[index % yearPalette.length]]));
  }, [quarterlyData]);
  const totalCategoryValue = categoryData.reduce((sum: number, item: any) => sum + item.value, 0) || 1;
  const topProduct = topProducts[0];
  const summaryItems = [
    dashboard.totalSales > 0
      ? `Recorded revenue is ₱${dashboard.totalSales.toLocaleString()} across current sales data.`
      : 'No completed sales have been recorded yet.',
    topProduct
      ? `${topProduct.name} is currently the leading product by revenue at ₱${topProduct.sales.toLocaleString()}.`
      : 'Product performance will appear after sales are recorded.',
    `${dashboard.customerCount} registered customer${dashboard.customerCount === 1 ? '' : 's'} in the Beauty Subsystem.`,
    `${dashboard.productCount} active products, ${dashboard.supplierCount} suppliers, and ${dashboard.inventoryUnits.toLocaleString()} units currently tracked in inventory.`,
    dashboard.lowStock > 0
      ? `${dashboard.lowStock} inventory item${dashboard.lowStock === 1 ? '' : 's'} need${dashboard.lowStock === 1 ? 's' : ''} replenishment attention.`
      : 'Inventory levels are currently above the low-stock threshold.',
  ];
  const kpis = [
    { label: 'Total Sales', value: `₱${dashboard.totalSales.toLocaleString()}`, change: 0, icon: <TrendingUp size={18} />, color: 'emerald', to: '/admin/sales' },
    { label: 'Customers', value: dashboard.customerCount.toLocaleString(), change: 0, icon: <Users size={18} />, color: 'blue', to: '/admin/customers' },
    { label: 'Active Products', value: dashboard.productCount.toLocaleString(), change: 0, icon: <Package size={18} />, color: 'rose', to: '/admin/products' },
    { label: 'Inventory Units', value: dashboard.inventoryUnits.toLocaleString(), change: 0, icon: <Package size={18} />, color: 'blue', to: '/admin/inventory' },
    { label: 'Low Stock Alerts', value: String(dashboard.lowStock), change: 0, icon: <AlertTriangle size={18} />, color: 'amber', to: '/admin/inventory?filter=low-stock' },
  ];
  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)]">Dashboard</h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-0.5">
              {isSuperAdmin ? 'Super Administrator · P&G Beauty'
                : user?.role === 'beauty_admin' ? 'Beauty Administrator' : 'Beauty Staff'}
            </p>
          </div>
        </div>
        {error && <div className="rounded-[var(--radius)] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Dashboard data error: {error}</div>}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {kpis.map(kpi => (
            <Link key={kpi.label} to={kpi.to} className="block text-inherit no-underline focus:outline-none focus:ring-2 focus:ring-[var(--ring)] rounded-[var(--radius-xl)]">
              <Card className="p-5 h-full transition-colors hover:border-[var(--ring)]">
                <div className="flex items-start justify-between">
                  <div className={`w-9 h-9 rounded-[var(--radius)] flex items-center justify-center ${colorMap[kpi.color]}`}>{kpi.icon}</div>
                  <div className={`flex items-center gap-0.5 text-xs font-medium ${kpi.change > 0 ? 'text-[var(--success-fg)]' : 'text-[var(--danger-fg)]'}`}>
                    {kpi.change > 0 ? <ArrowUpRight size={12} /> : <TrendingDown size={12} />}
                    {Math.abs(kpi.change)}%
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-bold text-[var(--foreground)]">{kpi.value}</div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{kpi.label}</div>
                </div>
              </Card>
            </Link>
          ))}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Sales trend */}
          <Card className="lg:col-span-2 p-5">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-semibold text-sm">Sales Trend</h2>
                <p className="text-xs text-[var(--muted-foreground)]">{activeFilter.label}{isQuarterly ? ' · quarterly' : ''}</p>
              </div>
              <Select
                className="w-40"
                value={timeFilter}
                onChange={event => setTimeFilter(event.target.value)}
                options={trendFilters.map(filter => ({ value: filter.value, label: filter.label }))}
              />
            </div>
            {isQuarterly && !quarterlyData.length ? (
              <div className="flex h-[200px] items-center justify-center text-xs text-[var(--muted-foreground)]">No sales recorded in this period.</div>
            ) : isQuarterly ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={quarterlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={v => `₱${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: any) => [`₱${Number(v || 0).toLocaleString()}`, 'Sales']} contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: 12 }} />
                  <Bar dataKey="sales" radius={[4, 4, 0, 0]}>
                    {quarterlyData.map((row, index) => (
                      <Cell key={index} fill={timeFilter === '3y' ? (yearColorMap.get(row.year) || 'var(--primary)') : 'var(--primary)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={monthlyFiltered}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={v => `₱${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: any) => [`₱${Number(v || 0).toLocaleString()}`, 'Sales']} contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: 12 }} />
                  <Line type="monotone" dataKey="sales" stroke="var(--primary)" strokeWidth={2.5} dot={{ fill: 'var(--primary)', r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
            {timeFilter === '3y' && quarterlyData.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {Array.from(yearColorMap.entries()).map(([year, color]) => (
                  <div key={year} className="flex items-center gap-1.5 text-xs">
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
                    <span className="text-[var(--muted-foreground)]">{year}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Category donut */}
          <Card className="p-5">
            <h2 className="font-semibold text-sm mb-1">Sales by Category</h2>
            <p className="text-xs text-[var(--muted-foreground)] mb-4">All recorded sales</p>
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie data={categoryData.map((entry: any, index: number) => ({ ...entry, value: Math.round(entry.value / totalCategoryValue * 100), color: categoryColors[index % categoryColors.length] }))} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={2} dataKey="value">
                  {categoryData.map((entry: any, index: number) => <Cell key={index} fill={categoryColors[index % categoryColors.length]} />)}
                </Pie>
                <Tooltip formatter={(v: any) => [`${Number(v || 0)}%`, '']} contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-col gap-1.5 mt-2">
              {categoryData.map((cat: any, index: number) => (
                <div key={cat.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: categoryColors[index % categoryColors.length] }} />
                    <span className="text-[var(--muted-foreground)]">{cat.name}</span>
                  </div>
                  <span className="font-medium">{Math.round(cat.value / totalCategoryValue * 100)}%</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Bottom row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top products */}
          <Card className="p-5">
            <h2 className="font-semibold text-sm mb-4">Top Products by Revenue</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={topProducts} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={v => `₱${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} width={110} />
                <Tooltip formatter={(v: any) => [`₱${Number(v || 0).toLocaleString()}`, 'Revenue']} contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: 12 }} />
                <Bar dataKey="sales" radius={[0, 4, 4, 0]}>
                  {topProducts.map((_: any, index: number) => <Cell key={index} fill={topProductColors[index % topProductColors.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Recommendation summary */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-semibold text-sm">Recommendation Summary</h2>
                <p className="text-xs text-[var(--muted-foreground)] mt-0.5">Live readout from dashboard data</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-[var(--rose-light)] flex items-center justify-center text-[var(--primary)]"><Brain size={15} /></div>
            </div>
            <div className="flex flex-col gap-3">
              {summaryItems.map((summary, index) => (
                <div key={summary} className="flex gap-3 items-start">
                  <div className="w-6 h-6 rounded-full bg-[var(--secondary)] flex items-center justify-center text-xs font-semibold text-[var(--primary)] flex-shrink-0">{index + 1}</div>
                  <p className="text-xs text-[var(--foreground)] leading-relaxed">{summary}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
        {/* Expiry watch — deep links into the Inventory filter */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-sm">Expiry Watch</h2>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">Variants expiring within 60 days or already expired — hidden from customers</p>
            </div>
            <Badge variant={dashboard.expiringVariants.length ? 'warning' : 'success'}>
              {dashboard.expiringVariants.length} flagged
            </Badge>
          </div>
          {dashboard.expiringVariants.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">No variants are near expiry or expired.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[var(--muted-foreground)]">
                    {['Product', 'Variant', 'Expiry', 'Status', 'Stock', ''].map(header => (
                      <th key={header} className="border-b border-[var(--border)] py-2 pr-3 whitespace-nowrap">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dashboard.expiringVariants.slice(0, 8).map((row: any) => (
                    <tr key={row.id} className="border-b border-[var(--border)] last:border-0">
                      <td className="py-2 pr-3 font-medium max-w-[220px] truncate">{row.product}</td>
                      <td className="py-2 pr-3 text-[var(--muted-foreground)]">{row.variant}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{row.expiryLabel}</td>
                      <td className="py-2 pr-3"><Badge variant={row.badge}>{row.status}</Badge></td>
                      <td className="py-2 pr-3 font-mono">{row.stock}</td>
                      <td className="py-2 text-right">
                        <Link
                          to={`/admin/inventory?filter=${row.filter}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline whitespace-nowrap"
                        >
                          Manage <ArrowUpRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {dashboard.expiringVariants.length > 8 && (
                <div className="mt-3 text-right">
                  <Link to="/admin/inventory?filter=near-expiry" className="text-xs font-semibold text-[var(--primary)] hover:underline">
                    View all {dashboard.expiringVariants.length} flagged variants
                  </Link>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </AdminSidebar>
  );
}
