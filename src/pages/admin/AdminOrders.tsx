import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast, ToastContainer } from '../../components/ui';
import { Button, Badge, DataTable, Modal, EmptyState, LoadingState } from '../../components/ui';
import AdminSidebar from '../../components/AdminSidebar';
import { supabase } from '../../lib/supabase';
import { hasModulePermission } from '../../lib/permissions';
import { safeImage } from '../../lib/image';

const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const statusVariants: Record<string, 'success' | 'warning' | 'info' | 'danger' | 'muted'> = {
  Pending: 'warning',
  Processing: 'info',
  Shipped: 'info',
  'Out for Delivery': 'info',
  Delivered: 'success',
  Cancelled: 'danger',
};

const STATUS_FILTERS: { label: string; value: string }[] = [
  { label: 'All', value: 'All' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Processing', value: 'Processing' },
  { label: 'Shipped', value: 'Shipped' },
  { label: 'Out for Delivery', value: 'Out for Delivery' },
  { label: 'Delivered', value: 'Delivered' },
  { label: 'Cancelled', value: 'Cancelled' },
];

export default function AdminOrders() {
  const { user } = useAuth();
  const { toasts, add: addToast, remove } = useToast();
  const navigate = useNavigate();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Processing' | 'Shipped' | 'Out for Delivery' | 'Delivered' | 'Cancelled'>('All');
  const [detail, setDetail] = useState<any>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

  const loadOrders = async (silent = false) => {
    if (!silent) { setLoading(true); setError(''); }
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('order_id, order_no, user_id, total_amount, subtotal, shipping_fee, tax, status, payment_method, payment_status, shipping_name, shipping_email, shipping_phone, shipping_address, shipping_city, shipping_zip, shipping_country, created_at, order_items(order_item_id, quantity, price_at_purchase, product_variants(id:variant_id, size, products(id:product_id, name, image, brands(name))))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setOrders((data || []).map((o: any) => ({
        ...o,
        total: Number(o.total_amount || 0),
      })));
    } catch (cause) {
      if (!silent) {
        setError(cause instanceof Error ? cause.message : 'Unable to load orders.');
        addToast('error', cause instanceof Error ? cause.message : 'Unable to load orders.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => { void loadOrders(); }, []);

  useEffect(() => {
    const channel = supabase
      .channel('admin-orders-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { void loadOrders(true); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  const filteredOrders = statusFilter === 'All'
    ? orders
    : orders.filter((o) => o.status === statusFilter);

  const canManage = user && hasModulePermission(user, 'orders', 'manage');

  const updateOrderStatus = async (orderId: string, nextStatus: string, orderNo?: string) => {
    if (!user) return;
    setUpdatingStatus(orderId);
    try {
      const { error: updateError } = await supabase.rpc('update_order_status', { p_order_id: orderId, p_status: nextStatus });
      if (updateError) throw updateError;
      addToast('success', `Order ${orderNo || orderId} updated to ${nextStatus}.`);
      setDetail(null);
      await loadOrders();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to update order status.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const viewDetail = (order: any) => { setDetail(order); };

  if (loading) return (
    <AdminSidebar>
      <LoadingState fullScreen message="Hang tight, loading orders…" />
    </AdminSidebar>
  );

  return (
    <AdminSidebar>
      {error ? (
        <p role="alert" className="text-sm text-[var(--danger-fg)] mb-4">{error}</p>
      ) : null}
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Online Orders</h1>
            <p className="text-sm text-[var(--muted-foreground)]">View, confirm, pack, and update order statuses.</p>
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="whitespace-nowrap text-sm font-medium text-[var(--muted-foreground)]">Filter by status:</span>
            <div className="overflow-x-auto">
              <div className="flex min-w-max gap-1">
                {STATUS_FILTERS.map((filter) => {
                  const label = filter.label;
                  const value = filter.value;
                  const active = statusFilter === value;
                  return (
                    <button
                      key={value}
                      onClick={() => setStatusFilter(value as typeof statusFilter)}
                      className={`px-3 py-1.5 rounded-[var(--radius)] text-sm font-medium border transition-colors ${
                        active
                          ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                          : 'border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState
              icon={<span className="text-[var(--muted-foreground)]">📦</span>}
              title="No orders found"
              description={statusFilter === 'All' ? 'There are no storefront orders yet.' : `No ${statusFilter} orders.`}
              action={
                statusFilter !== 'All' ? (
                  <Button variant="outline" onClick={() => setStatusFilter('All')}>Clear filter</Button>
                ) : null
              }
            />
          ) : (
            <DataTable
              data={filteredOrders as any}
              onRowClick={viewDetail}
              columns={[
                { key: 'order_id', label: 'Order #', render: (row: any) => <span className="font-mono text-sm">{row.order_no || row.order_id}</span> },
                { key: 'shipping_name', label: 'Customer', render: (row: any) => <span className="text-sm">{row.shipping_name || '—'}</span> },
                { key: 'shipping_city', label: 'City', render: (row: any) => <span className="text-sm text-[var(--muted-foreground)]">{row.shipping_city || '—'}</span> },
                { key: 'created_at', label: 'Date', render: (row: any) => <span className="text-sm text-[var(--muted-foreground)]">{new Date(row.created_at).toLocaleDateString('en-PH')}</span> },
                { key: 'total', label: 'Total', render: (row: any) => <span className="text-sm font-semibold">{peso(row.total)}</span> },
                { key: 'status', label: 'Status', sortable: false, render: (row: any) => (
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <Badge variant={statusVariants[row.status] || 'muted'}>{row.status}</Badge>
                    {canManage && (
                      <select
                        value={row.status}
                        onChange={(e) => void updateOrderStatus(row.order_id, e.target.value, row.order_no)}
                        disabled={updatingStatus === row.order_id}
                        className="text-xs border border-[var(--border)] rounded-[var(--radius)] px-2 py-1 bg-[var(--card)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      >
                        {['Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )},
                { key: 'view', label: '', sortable: false, render: (row: any) => (
                  <button onClick={(e) => { e.stopPropagation(); viewDetail(row); }} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors" aria-label={`View order ${row.order_no || row.order_id}`}>
                    <span className="sr-only">View order</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                )},
                { key: 'actions', label: '', sortable: false, render: (row: any) => (
                  <button onClick={(e) => { e.stopPropagation(); viewDetail(row); }} className="text-xs text-[var(--primary)] font-medium hover:underline">View details</button>
                )},
              ]}
            />
          )}
        </div>

        <Modal
          open={!!detail}
          onClose={() => setDetail(null)}
          title={`Order ${detail?.order_no || detail?.order_id || ''}`}
          size="xl"
        >
          {detail && (
            <div className="flex min-w-0 flex-col gap-6 overflow-x-hidden">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-semibold mb-3">Order Information</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Order #</span>
                      <span className="font-mono font-semibold text-right break-all min-w-0">{detail.order_no || detail.order_id}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Customer</span>
                      <span className="text-right break-words min-w-0">{detail.shipping_name || '—'}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Email</span>
                      <span className="text-right break-all min-w-0">{detail.shipping_email || '—'}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Phone</span>
                      <span className="text-right break-words min-w-0">{detail.shipping_phone || '—'}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Date</span>
                      <span>{new Date(detail.created_at).toLocaleString('en-PH')}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Payment</span>
                      <span>{detail.payment_method}</span>
                    </div>
                    <div className="flex justify-between border-b border-[var(--border)] py-2">
                      <span className="text-[var(--muted-foreground)]">Payment Status</span>
                      <Badge variant={detail.payment_status === 'Paid' ? 'success' : 'warning'}>{detail.payment_status}</Badge>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-3">Shipping Address</h3>
                  <div className="bg-[var(--secondary)] rounded-[var(--radius)] p-4 text-sm space-y-1">
                    <div className="break-words">{detail.shipping_address || '—'}</div>
                    <div className="break-words">{detail.shipping_city}, {detail.shipping_zip || '—'}</div>
                    <div className="break-words">{detail.shipping_country || 'Philippines'}</div>
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <span className="text-[var(--muted-foreground)] text-sm">Order Status:</span>
                    <Badge variant={statusVariants[detail.status] || 'muted'} className="text-sm">{detail.status}</Badge>
                  </div>
                  {canManage && (
                    <div className="mt-4">
                      <label className="text-xs font-medium text-[var(--muted-foreground)] block mb-1">Update Status</label>
                      <select
                        value={detail.status}
                        onChange={(e) => void updateOrderStatus(detail.order_id, e.target.value, detail.order_no)}
                        disabled={updatingStatus === detail.order_id}
                        className="w-full border border-[var(--border)] rounded-[var(--radius)] px-3 py-2 bg-[var(--card)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      >
                        {['Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      {updatingStatus === detail.order_id && <p className="text-xs text-[var(--muted-foreground)] mt-1">Saving…</p>}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--border)] pt-4">
                <h3 className="font-semibold mb-3">Items in this order</h3>
                <div className="flex max-h-64 flex-col gap-2 overflow-y-auto overflow-x-hidden pr-1 border border-[var(--border)] rounded-[var(--radius)] bg-[var(--card)]">
                  {(detail.order_items || []).map((item: any, index: number) => {
                    const variant = item.product_variants || {};
                    const product = variant.products || {};
                    const brand = product.brands || {};
                    return (
                      <div key={item.order_item_id} className="flex items-center gap-3 border-b border-[var(--border)]/50 pb-3 last:border-0 last:pb-0">
                        <img
                          src={safeImage(product.images?.[0] ?? product.image, product.name)}
                          alt={product.name}
                          className="w-12 h-12 object-cover rounded-[var(--radius)] bg-[var(--secondary)] flex-shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{product.name || 'Product'}</div>
                          <div className="text-xs text-[var(--muted-foreground)]">
                            {brand.name ? `${brand.name} · ` : ''}{variant.size ? `Size: ${variant.size}` : ''}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold">{peso(Number(item.price_at_purchase || 0) * Number(item.quantity || 0))}</div>
                          <div className="text-xs text-[var(--muted-foreground)]">{item.quantity} × {peso(Number(item.price_at_purchase || 0))}</div>
                        </div>
                      </div>
                    );
                  })}
                  {!detail.order_items?.length && <p className="text-xs text-[var(--muted-foreground)] py-4 text-center">No line items found.</p>}
                </div>
                <div className="mt-4 flex justify-between font-bold">
                  <span>Order Total</span>
                  <span>{peso(detail.total)}</span>
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminSidebar>
  );
}
