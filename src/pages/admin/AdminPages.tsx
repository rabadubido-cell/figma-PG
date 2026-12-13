import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast, ToastContainer } from '../../components/ui';
import { Plus, Edit2, Eye, FileDown, BarChart2, Brain, Lightbulb, Users, ShoppingCart, Truck, TrendingUp, AlertTriangle, CheckCircle, XCircle, Settings, Archive, Trash2, RotateCcw } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Button, Badge, DataTable, Modal, Input, Select, Card, EmptyState, Tabs, LoadingState } from '../../components/ui';
import AdminSidebar from '../../components/AdminSidebar';
import { createPurchaseOrder, createSupplierBrand, createSupplierCatalog, fetchAdminUsers, fetchCategoryOptions, fetchCustomers, fetchProductSales, fetchPurchaseCatalog, fetchPurchases, fetchRecommendationRules, fetchSuppliers, fetchTransactions, fetchSalesSummary, manageUser, deleteUser, changeUserPassword as changeUserPasswordApi, updateUserCredentials as updateUserCredentialsApi, receivePurchaseOrder, saveRecommendationRule, setCustomerAccountStatus, setSupplierStatus, upsertSupplier } from '../../lib/adminData';
import type { PurchaseCatalogProduct } from '../../lib/adminData';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { recommendProducts } from '../../lib/recommendations';
import { useCatalog } from '../../context/CatalogContext';
import { getFirstAdminRoute, hasModulePermission } from '../../lib/permissions';
import { safeImage } from '../../lib/image';
import SupplierCatalogFields, { emptySupplierProduct, validateSupplierCatalog } from '../../components/SupplierCatalogFields';
import type { SupplierCategoryOption, SupplierProductDraft } from '../../components/SupplierCatalogFields';

// ─── Suppliers ────────────────────────────────────────────────────────────────


export function AdminSuppliers() {
  const [view, setView] = useState<'list' | 'profile'>('list');
  const [selected, setSelected] = useState<any>(null);
  const [supplierList, setSupplierList] = useState<any[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [archiveSupplierId, setArchiveSupplierId] = useState<string | null>(null);
  const [permanentDeleteSupplierId, setPermanentDeleteSupplierId] = useState<string | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', contactName: '', email: '', phone: '', address: '' });
  const [brandName, setBrandName] = useState('');
  const [productDrafts, setProductDrafts] = useState<SupplierProductDraft[]>([emptySupplierProduct()]);
  const [categoryOptions, setCategoryOptions] = useState<SupplierCategoryOption[]>([]);
  const [brandSupplier, setBrandSupplier] = useState<any>(null);
  const [savingBrand, setSavingBrand] = useState(false);
  const { toasts, add: addToast, remove } = useToast();
  const setF = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setAddForm(p => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    void fetchSuppliers().then(setSupplierList).catch(error => addToast('error', error.message));
    void fetchCategoryOptions().then(setCategoryOptions).catch(error => addToast('error', error.message));
  }, []);

  const openAddSupplier = () => {
    setEditingSupplierId(null);
    setAddForm({ name: '', contactName: '', email: '', phone: '', address: '' });
    setBrandName('');
    setProductDrafts([emptySupplierProduct()]);
    setAddOpen(true);
  };

  const openEditSupplier = (supplier: any) => {
    setEditingSupplierId(supplier.id);
    setAddForm({ name: supplier.name, contactName: supplier.contact === 'N/A' ? '' : supplier.contact, email: supplier.email, phone: supplier.phone, address: supplier.address || '' });
    setAddOpen(true);
  };

  const openAddBrand = (supplier: any) => {
    setBrandSupplier(supplier);
    setBrandName('');
    setProductDrafts([emptySupplierProduct()]);
  };

  const closeAddBrand = () => {
    if (savingBrand) return;
    setBrandSupplier(null);
  };

  const saveBrand = async () => {
    if (!brandSupplier) return;
    const validationError = validateSupplierCatalog(brandName, productDrafts);
    if (validationError) { addToast('error', validationError); return; }
    setSavingBrand(true);
    try {
      await createSupplierBrand({ supplierId: brandSupplier.id, brandName, products: productDrafts });
      const refreshed = await fetchSuppliers();
      setSupplierList(refreshed);
      setSelected((current: any) => current ? refreshed.find(row => row.id === current.id) || current : current);
      addToast('success', `Brand "${brandName.trim()}" added to ${brandSupplier.name}.`);
      setBrandSupplier(null);
      setBrandName('');
      setProductDrafts([emptySupplierProduct()]);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to add brand.');
    } finally {
      setSavingBrand(false);
    }
  };

  const saveSupplier = async () => {
    if (!addForm.name.trim()) { addToast('error', 'Supplier name is required.'); return; }
    const validationError = editingSupplierId ? '' : validateSupplierCatalog(brandName, productDrafts);
    if (validationError) { addToast('error', validationError); return; }
    setSavingSupplier(true);
    try {
      if (editingSupplierId) {
        await upsertSupplier(addForm, editingSupplierId);
      } else {
        await createSupplierCatalog({
          supplier: addForm,
          brandName,
          products: productDrafts,
        });
      }
      setSupplierList(await fetchSuppliers());
      addToast('success', editingSupplierId ? 'Supplier updated.' : 'Supplier, brand, products, and variants added.');
      setAddOpen(false);
      setEditingSupplierId(null);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to save supplier.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const changeSupplierStatus = async (supplier: any) => {
    const status = supplier.status === 'Active' ? 'Inactive' : 'Active';
    if (status === 'Inactive' && !window.confirm(`Deactivate ${supplier.name}? Existing purchase orders will be kept.`)) return;
    try {
      await setSupplierStatus(supplier.id, status);
      setSupplierList(rows => rows.map(row => row.id === supplier.id ? { ...row, status } : row));
      addToast('success', `${supplier.name} ${status === 'Active' ? 'reactivated' : 'deactivated'}.`);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to update supplier status.');
    }
  };

  const archiveSupplier = async () => {
    if (!archiveSupplierId) return;
    const supplier = supplierList.find(row => row.id === archiveSupplierId);
    try {
      await setSupplierStatus(archiveSupplierId, 'Archived');
      setSupplierList(rows => rows.map(row => row.id === archiveSupplierId ? { ...row, status: 'Archived' } : row));
      addToast('info', `${supplier?.name || 'Supplier'} moved to Archived Suppliers.`);
      setArchiveSupplierId(null);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to archive supplier.');
    }
  };

  const restoreSupplier = async (supplier: any) => {
    try {
      await setSupplierStatus(supplier.id, 'Active');
      setSupplierList(rows => rows.map(row => row.id === supplier.id ? { ...row, status: 'Active' } : row));
      addToast('success', `${supplier.name} restored.`);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to restore supplier.');
    }
  };

  const permanentlyDeleteSupplier = async () => {
    if (!permanentDeleteSupplierId) return;
    const supplier = supplierList.find(row => row.id === permanentDeleteSupplierId);
    if (supplier?.purchaseOrders?.length) {
      addToast('error', 'Suppliers with purchase-order history cannot be permanently deleted.');
      setPermanentDeleteSupplierId(null);
      return;
    }
    try {
      // Deleting a supplier cascades its own catalogue (brands → products →
      // variants), but must never touch existing orders. So first refuse if any
      // of its products were ordered.
      const { data: brands } = await supabase.from('brands').select('brand_id').eq('supplier_id', permanentDeleteSupplierId);
      const brandIds = ((brands || []) as { brand_id: string }[]).map(b => b.brand_id);
      const productIds: string[] = [];
      if (brandIds.length) {
        const { data: products } = await supabase.from('products').select('product_id').in('brand_id', brandIds);
        productIds.push(...((products || []) as { product_id: string }[]).map(p => p.product_id));
      }
      const variantIds: string[] = [];
      if (productIds.length) {
        const { data: variants } = await supabase.from('product_variants').select('variant_id').in('product_id', productIds);
        variantIds.push(...((variants || []) as { variant_id: string }[]).map(v => v.variant_id));
      }
      if (variantIds.length) {
        const { count } = await supabase.from('order_items').select('order_item_id', { count: 'exact', head: true }).in('variant_id', variantIds);
        if (count && count > 0) {
          addToast('error', 'Cannot delete — some of this supplier\'s products appear in existing orders.');
          setPermanentDeleteSupplierId(null);
          return;
        }
        await supabase.from('cart_items').delete().in('variant_id', variantIds);
        await supabase.from('inventory_movements').delete().in('variant_id', variantIds);
        await supabase.from('inventory').delete().in('variant_id', variantIds);
      }
      if (productIds.length) {
        await supabase.from('wishlist_items').delete().in('product_id', productIds);
        await supabase.from('product_reviews').delete().in('product_id', productIds);
        await supabase.from('customer_product_interactions').delete().in('product_id', productIds);
        await supabase.from('recommendations').delete().in('product_id', productIds);
        await supabase.from('product_variants').delete().in('product_id', productIds);
        await supabase.from('products').delete().in('product_id', productIds);
      }
      if (brandIds.length) await supabase.from('brands').delete().in('brand_id', brandIds);
      const { error } = await supabase.from('suppliers').delete().eq('supplier_id', permanentDeleteSupplierId);
      if (error) throw error;
      setSupplierList(rows => rows.filter(row => row.id !== permanentDeleteSupplierId));
      addToast('info', 'Supplier permanently deleted.');
      setPermanentDeleteSupplierId(null);
    } catch (error) {
      addToast('error', error instanceof Error ? error.message : 'Unable to delete supplier.');
    }
  };

  if (view === 'profile' && selected) return (
    <AdminSidebar>
      <div className="animate-fade-in">
        <button onClick={() => setView('list')} className="text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-4 flex items-center gap-1">← Back to Suppliers</button>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-[var(--primary)]/20 flex items-center justify-center text-lg font-bold text-[var(--primary)]">{selected.name[0]}</div>
              <div className="flex-1">
                <h2 className="font-semibold">{selected.name}</h2>
                <Badge variant={selected.status === 'Active' ? 'success' : 'muted'}>{selected.status}</Badge>
              </div>
              {selected.status !== 'Archived' && (
                <Button variant="outline" onClick={() => openAddBrand(selected)}><Plus size={14} /> Add Brand</Button>
              )}
            </div>
            {[['Contact', selected.contact], ['Email', selected.email], ['Phone', selected.phone], ['Address', selected.address || 'N/A'], ['Product Count', String(selected.products || 0)], ['Products Supplied', (selected.productNames || []).join(', ') || 'None linked'], ['Brands Carried', (selected.brands || []).join(', ') || 'None'], ['Brand Count', String(selected.brandCount || 0)], ['Variants Available', String(selected.variantCount || 0)], ['Last Order', selected.lastOrder]].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2 border-b border-[var(--border)] last:border-0 text-sm">
                <span className="text-[var(--muted-foreground)]">{k}</span>
                <span className="font-medium">{v}</span>
              </div>
            ))}
          </div>
          <div className="lg:col-span-2 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
            <h3 className="font-semibold mb-4">Purchase Orders</h3>
            <DataTable
              data={(selected.purchaseOrders || []) as any}
              columns={[
                { key: 'po', label: 'PO Number' },
                { key: 'date', label: 'Date' },
                { key: 'items', label: 'Items' },
                { key: 'amount', label: 'Amount' },
                { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Received' ? 'success' : 'info'}>{row.status}</Badge> },
              ]}
            />
          </div>
        </div>
      </div>
    </AdminSidebar>
  );

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">{showArchived ? 'Archived Suppliers' : 'Suppliers'}</h1>
            <p className="text-sm text-[var(--muted-foreground)]">{showArchived ? `${supplierList.filter(supplier => supplier.status === 'Archived').length} archived suppliers` : `${supplierList.filter(supplier => supplier.status !== 'Archived').length} registered suppliers`}</p>
          </div>
          {showArchived ? (
            <Button variant="outline" onClick={() => setShowArchived(false)}>Back to Suppliers</Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setShowArchived(true)}>Archived ({supplierList.filter(supplier => supplier.status === 'Archived').length})</Button>
              <Button onClick={openAddSupplier}><Plus size={15} /> Add Supplier</Button>
            </div>
          )}
        </div>
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <DataTable
            data={supplierList.filter(supplier => showArchived ? supplier.status === 'Archived' : supplier.status !== 'Archived') as any}
            columns={[
              { key: 'name', label: 'Supplier', sortable: false, render: (row: any) => <span className="font-medium">{row.name}</span> },
              { key: 'contact', label: 'Contact', sortable: false },
              { key: 'email', label: 'Email', sortable: false },
              { key: 'products', label: 'Products', sortable: false },
              { key: 'brands', label: 'Brands', sortable: false, render: (row: any) => (
                <span className="text-sm" title={(row.brands || []).join(', ')}>{row.brandCount ? `${row.brandCount} brand${row.brandCount === 1 ? '' : 's'}` : '—'}</span>
              ) },
              { key: 'variants', label: 'Variants', sortable: false, render: (row: any) => (
                <span className="text-sm">{row.variantCount ? `${row.variantCount} variant${row.variantCount === 1 ? '' : 's'}` : '—'}</span>
              ) },
              { key: 'status', label: 'Status', sortable: false, render: (row: any) => <Badge variant={row.status === 'Active' ? 'success' : 'muted'}>{row.status}</Badge> },
              { key: 'lastOrder', label: 'Last Order', sortable: false },
              { key: 'actions', label: '', sortable: false, render: (row: any) => (
                <div className="flex items-center gap-1">
                  {showArchived ? (
                    <>
                      <button title="Restore supplier" aria-label={`Restore ${row.name}`} onClick={() => void restoreSupplier(row)} className="p-1.5 hover:bg-[var(--success-bg)]/20 rounded text-[var(--muted-foreground)] hover:text-[var(--success-fg)] transition-colors"><RotateCcw size={14} /></button>
                      <button title={row.purchaseOrders?.length ? 'Cannot delete supplier with purchase-order history' : 'Delete permanently'} aria-label={`Delete ${row.name} permanently`} disabled={Boolean(row.purchaseOrders?.length)} onClick={() => setPermanentDeleteSupplierId(row.id)} className="p-1.5 hover:bg-[var(--danger-bg)]/20 rounded text-[var(--muted-foreground)] hover:text-[var(--danger-fg)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"><Trash2 size={14} /></button>
                    </>
                  ) : (
                    <>
                      <button title="View supplier" aria-label={`View ${row.name}`} onClick={() => { setSelected(row as any); setView('profile'); }} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"><Eye size={14} /></button>
                      <button title="Add brand" aria-label={`Add brand to ${row.name}`} onClick={() => openAddBrand(row)} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"><Plus size={14} /></button>
                      <button title="Edit supplier" aria-label={`Edit ${row.name}`} onClick={() => openEditSupplier(row)} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"><Edit2 size={14} /></button>
                      <button title={row.status === 'Active' ? 'Deactivate supplier' : 'Reactivate supplier'} aria-label={`${row.status === 'Active' ? 'Deactivate' : 'Reactivate'} ${row.name}`} onClick={() => void changeSupplierStatus(row)} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors">{row.status === 'Active' ? <XCircle size={14} /> : <CheckCircle size={14} />}</button>
                      <button title="Archive supplier" aria-label={`Archive ${row.name}`} onClick={() => setArchiveSupplierId(row.id)} className="p-1.5 hover:bg-[var(--danger-bg)]/20 rounded text-[var(--muted-foreground)] hover:text-[var(--danger-fg)] transition-colors"><Archive size={14} /></button>
                    </>
                  )}
                </div>
              )},
            ]}
          />
        </div>
      </div>
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={editingSupplierId ? 'Edit Supplier' : 'Add Supplier'} size={editingSupplierId ? 'md' : 'lg'}>
        <div className="flex flex-col gap-4">
          <Input label="Supplier Name *" value={addForm.name} onChange={setF('name')} placeholder="e.g. P&G Distribution PH" />
          <Input label="Contact Person" value={addForm.contactName} onChange={setF('contactName')} placeholder="Ana Cruz" />
          <Input label="Email" type="email" value={addForm.email} onChange={setF('email')} placeholder="contact@supplier.com" />
          <Input label="Phone" value={addForm.phone} onChange={setF('phone')} placeholder="+63 2 8123 4567" />
          <Input label="Address" value={addForm.address} onChange={setF('address')} placeholder="Supplier address" />
          {editingSupplierId ? (
            <p className="text-xs text-[var(--muted-foreground)]">Brands, products, and variants are set when the supplier is added. Use Add Brand to extend this supplier.</p>
          ) : (
            <SupplierCatalogFields
              brandName={brandName}
              onBrandNameChange={setBrandName}
              products={productDrafts}
              setProducts={setProductDrafts}
              categories={categoryOptions}
            />
          )}
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={() => setAddOpen(false)} className="flex-1">Cancel</Button>
            <Button onClick={() => void saveSupplier()} loading={savingSupplier} className="flex-1">{editingSupplierId ? 'Save Changes' : 'Add Supplier'}</Button>
          </div>
        </div>
      </Modal>
      <Modal open={!!brandSupplier} onClose={closeAddBrand} title="Add Brand" size="lg">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[var(--muted-foreground)]">Adding a brand to <span className="font-semibold text-[var(--foreground)]">{brandSupplier?.name}</span>. Brand and product names must be new to the catalogue.</p>
          <SupplierCatalogFields
            brandName={brandName}
            onBrandNameChange={setBrandName}
            products={productDrafts}
            setProducts={setProductDrafts}
            categories={categoryOptions}
          />
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={closeAddBrand} className="flex-1">Cancel</Button>
            <Button onClick={() => void saveBrand()} loading={savingBrand} className="flex-1">Add Brand</Button>
          </div>
        </div>
      </Modal>
      <Modal open={!!archiveSupplierId} onClose={() => setArchiveSupplierId(null)} title="Archive Supplier" size="sm">
        <p className="text-sm text-[var(--muted-foreground)] mb-6">This supplier will be hidden from the active list and new purchase orders. Existing purchase orders will be kept. You can restore or permanently delete it from Archived Suppliers.</p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setArchiveSupplierId(null)} className="flex-1">Cancel</Button>
          <Button variant="danger" onClick={() => void archiveSupplier()} className="flex-1">Archive Supplier</Button>
        </div>
      </Modal>
      <Modal open={!!permanentDeleteSupplierId} onClose={() => setPermanentDeleteSupplierId(null)} title="Delete Supplier Permanently" size="sm">
        <p className="text-sm text-[var(--muted-foreground)] mb-6">This permanently deletes the supplier and cannot be undone. Suppliers with purchase-order history cannot be deleted.</p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setPermanentDeleteSupplierId(null)} className="flex-1">Cancel</Button>
          <Button variant="danger" onClick={() => void permanentlyDeleteSupplier()} className="flex-1">Delete Permanently</Button>
        </div>
      </Modal>
    </AdminSidebar>
  );
}

// ─── Purchases ────────────────────────────────────────────────────────────────
const statusSteps = ['Pending', 'Approved', 'Shipped', 'Received'];
// One line = one variant: supplier → brand → product → variant → quantity.
type PurchaseLineDraft = { brandId: string; productId: string; variantId: string; quantity: string };
const emptyLine = (): PurchaseLineDraft => ({ brandId: '', productId: '', variantId: '', quantity: '1' });
const isBlankLine = (line: PurchaseLineDraft) => !line.brandId && !line.productId && !line.variantId;
const isCompleteLine = (line: PurchaseLineDraft) =>
  Boolean(line.brandId && line.productId && line.variantId)
  && Number.isInteger(Number(line.quantity)) && Number(line.quantity) > 0;

export function AdminPurchases() {
  const [createOpen, setCreateOpen] = useState(false);
  const [purchaseList, setPurchaseList] = useState<any[]>([]);
  const [supplierList, setSupplierList] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<PurchaseCatalogProduct[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [expectedDelivery, setExpectedDelivery] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PurchaseLineDraft[]>([emptyLine()]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [poDetail, setPoDetail] = useState<any>(null);
  const [poDetailLoading, setPoDetailLoading] = useState(false);
  const { toasts, add: addToast, remove } = useToast();

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [purchases, suppliers, products] = await Promise.all([fetchPurchases(), fetchSuppliers(), fetchPurchaseCatalog()]);
      setPurchaseList(purchases);
      setSupplierList(suppliers);
      setCatalog(products);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load purchase order data.');
    } finally {
      if (!silent) setLoading(false);
    }
  };
  useEffect(() => { void loadData(); }, []);

  useEffect(() => {
    const channel = supabase
      .channel('admin-purchases-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_orders' }, () => { void loadData(true); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  // Editing a choice invalidates everything below it, and completing the last
  // line immediately opens a fresh one so a multi-line order is one click each.
  const updateItem = (index: number, patch: Partial<PurchaseLineDraft>) => {
    setItems(rows => {
      const next = rows.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const merged = { ...row, ...patch };
        if ('brandId' in patch) { merged.productId = ''; merged.variantId = ''; }
        if ('productId' in patch) merged.variantId = '';
        return merged;
      });
      const last = next[next.length - 1];
      if (next.length === index + 1 && isCompleteLine(last)) next.push(emptyLine());
      return next;
    });
  };

  const activeSuppliers = supplierList.filter(supplier => supplier.status === 'Active');
  const supplierProducts = catalog.filter(product => product.supplierId === supplierId);
  // Brands the selected supplier actually carries, derived from its products.
  const brandOptions = Array.from(new Map(supplierProducts.map(product => [product.brandId, product.brandName])).entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const lineProducts = (line: PurchaseLineDraft) => supplierProducts.filter(product => product.brandId === line.brandId);
  const lineVariants = (line: PurchaseLineDraft) => supplierProducts.find(product => product.id === line.productId)?.variants || [];

  // The unit cost is looked up from the catalog so this preview can show the
  // grand total only — it is never rendered per line and never posted.
  const total = items.reduce((sum, line) => {
    const variant = supplierProducts.find(product => product.id === line.productId)?.variants.find(v => v.id === line.variantId);
    return sum + (variant ? (Number(line.quantity) || 0) * variant.unitCost : 0);
  }, 0);
  // Lines become variants on the purchase order once product and variant are
  // picked; the blank spare row the form appends is not counted.
  const completeLineCount = items.filter(isCompleteLine).length;

  const resetForm = () => {
    setSupplierId('');
    setExpectedDelivery('');
    setPaymentTerms('');
    setNotes('');
    setItems([emptyLine()]);
  };

  const savePurchaseOrder = async () => {
    if (!supplierId) { addToast('error', 'Select a supplier.'); return; }

    // Fully empty rows are ignored; anything half-filled blocks the order so a
    // line is never silently dropped.
    const completeLines: PurchaseLineDraft[] = [];
    for (let i = 0; i < items.length; i++) {
      const line = items[i];
      if (isBlankLine(line)) continue;
      if (!line.brandId) { addToast('error', `Line ${i + 1}: choose a brand.`); return; }
      if (!line.productId) { addToast('error', `Line ${i + 1}: choose a product.`); return; }
      if (!line.variantId) { addToast('error', `Line ${i + 1}: choose a variant.`); return; }
      if (!Number.isInteger(Number(line.quantity)) || Number(line.quantity) <= 0) {
        addToast('error', `Line ${i + 1}: enter a whole-number quantity greater than zero.`); return;
      }
      completeLines.push(line);
    }
    if (!completeLines.length) { addToast('error', 'Add at least one variant to the purchase order.'); return; }

    setSaving(true);
    try {
      await createPurchaseOrder({
        supplierId,
        expectedDelivery,
        paymentTerms,
        notes,
        items: completeLines.map(line => ({
          productId: line.productId,
          variantId: line.variantId,
          quantity: Number(line.quantity),
        })),
      });
      addToast('success', 'Purchase order created.');
      setCreateOpen(false);
      resetForm();
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const markReceived = async (row: any) => {
    if (!row.purchaseOrderId) { addToast('error', 'This purchase order is missing its database id.'); return; }
    try {
      await receivePurchaseOrder(row.purchaseOrderId, `Delivery received from ${row.supplier || 'supplier'}`);
      addToast('success', `${row.id} marked as received — stock was increased and the movement was recorded.`);
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to receive this purchase order.');
    }
  };

  const viewPurchase = async (row: any) => {
    if (!row?.purchaseOrderId) return;
    setPoDetailLoading(true);
    setPoDetail({ ...row, purchase_order_items: [] });
    try {
      const { data, error } = await supabase
        .from('purchase_order_items')
        .select('quantity, unit_cost, products(name), product_variants(size)')
        .eq('purchase_order_id', row.purchaseOrderId);
      if (error) throw error;
      setPoDetail({ ...row, purchase_order_items: data || [] });
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to load purchase order.');
    } finally {
      setPoDetailLoading(false);
    }
  };

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div><h1 className="text-xl font-bold">Purchase Orders</h1><p className="text-sm text-[var(--muted-foreground)]">{purchaseList.length} purchase orders</p></div>
          <Button onClick={() => setCreateOpen(true)} disabled={!activeSuppliers.length || !catalog.length}><Plus size={15} /> Create PO</Button>
        </div>
        {error && <p role="alert" className="text-sm text-[var(--danger-fg)]">{error}</p>}
        {!loading && !error && (!activeSuppliers.length || !catalog.length) && <p className="text-sm text-[var(--muted-foreground)]">Add an active supplier and at least one active product before creating a purchase order.</p>}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <DataTable
            data={purchaseList as any}
            emptyMessage={loading ? <LoadingState message="Hang tight, loading purchase orders…" /> : 'No purchase orders yet.'}
            onRowClick={viewPurchase}
            columns={[
              { key: 'id', label: 'PO Number', render: (row: any) => <span className="font-mono text-sm">{row.id}</span> },
              { key: 'supplier', label: 'What was bought', render: (row: any) => <span className="text-sm text-[var(--foreground)]">{row.productSummary || row.supplier || '—'}</span> },
              { key: 'createdBy', label: 'Created By' },
              { key: 'date', label: 'Date' },
              { key: 'expectedDelivery', label: 'Expected Delivery' },
              { key: 'items', label: 'Items' },
              { key: 'total', label: 'Total' },
              { key: 'status', label: 'Status', render: (row: any) => (
                <Badge variant={row.status === 'Received' ? 'success' : row.status === 'Shipped' ? 'info' : row.status === 'Pending' ? 'warning' : row.status === 'Cancelled' ? 'danger' : 'muted'}>{row.status}</Badge>
              )},
              { key: 'tracker', label: 'Progress', sortable: false, render: (row: any) => {
                const idx = statusSteps.indexOf(row.status);
                if (row.status === 'Cancelled') return <span className="text-xs text-[var(--danger-fg)]">Cancelled</span>;
                const safeIdx = idx >= 0 ? idx : 0;
                return (
                  <div className="flex gap-0.5">
                    {statusSteps.map((_, i) => <div key={i} className={`h-1.5 w-4 rounded-full ${i <= safeIdx ? 'bg-[var(--primary)]' : 'bg-[var(--muted)]'}`} />)}
                  </div>
                );
              }},
              { key: 'actions', label: '', sortable: false, render: (row: any) => (
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => void viewPurchase(row)} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors" aria-label={`View ${row.id}`}><Eye size={14} /></button>
                  {row.status === 'Received' || row.status === 'Cancelled' ? null : (
                    <Button size="sm" variant="outline" onClick={() => void markReceived(row)}>Mark Received</Button>
                  )}
                </div>
              )},
            ]}
          />
        </div>
        <Modal open={!!poDetail} onClose={() => setPoDetail(null)} title={poDetail ? `Purchase Order ${poDetail.id}` : 'Purchase Order'} size="lg">
          {poDetail && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-2">
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Supplier</span><span className="font-medium">{poDetail.supplier}</span></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Created By</span><span>{poDetail.createdBy}</span></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Date</span><span>{poDetail.date}</span></div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Expected Delivery</span><span>{poDetail.expectedDelivery}</span></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Status</span><Badge variant={poDetail.status === 'Received' ? 'success' : poDetail.status === 'Shipped' ? 'info' : poDetail.status === 'Cancelled' ? 'danger' : 'warning'}>{poDetail.status}</Badge></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Total</span><span className="font-semibold">{poDetail.total}</span></div>
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] mb-2">Items</div>
                {poDetailLoading ? <LoadingState message="Loading items…" /> : (
                  <div className="flex flex-col divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {(poDetail.purchase_order_items || []).map((item: any, i: number) => (
                      <div key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{item.products?.name || 'Product'}</div>
                          {item.product_variants?.size && <div className="text-xs text-[var(--muted-foreground)]">Size: {item.product_variants.size}</div>}
                        </div>
                        <div className="text-right whitespace-nowrap text-[var(--muted-foreground)]">Qty {Number(item.quantity || 0)} × {peso(Number(item.unit_cost || 0))}</div>
                      </div>
                    ))}
                    {!poDetail.purchase_order_items?.length && <p className="text-xs text-[var(--muted-foreground)] py-3 text-center">No items listed.</p>}
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>
        <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order" size="lg">
          <div className="flex flex-col gap-4">
            <Select label="Supplier" value={supplierId} onChange={event => { setSupplierId(event.target.value); setItems([emptyLine()]); }} options={[{ value: '', label: 'Select supplier…' }, ...activeSuppliers.map(supplier => ({ value: supplier.id, label: supplier.name }))]} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Expected Delivery" type="date" value={expectedDelivery} onChange={event => setExpectedDelivery(event.target.value)} />
              <Input label="Payment Terms" value={paymentTerms} onChange={event => setPaymentTerms(event.target.value)} placeholder="e.g. Net 30" />
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Order Items{' '}
                  <span className="font-normal text-[var(--muted-foreground)]">— {completeLineCount} variant{completeLineCount === 1 ? '' : 's'} added</span>
                </h3>
                <Button size="sm" variant="outline" onClick={() => setItems(rows => [...rows, emptyLine()])}><Plus size={13} /> Add Line</Button>
              </div>
              <div className="flex flex-col gap-3">
                {items.map((item, index) => (
                  <div key={index} className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_88px_32px] items-end gap-2">
                    <Select
                      label={index === 0 ? 'Brand' : undefined}
                      value={item.brandId}
                      onChange={event => updateItem(index, { brandId: event.target.value })}
                      options={supplierId
                        ? [{ value: '', label: 'Select brand…' }, ...brandOptions.map(brand => ({ value: brand.id, label: brand.name }))]
                        : [{ value: '', label: 'Select supplier first…' }]}
                      disabled={!supplierId}
                      className="col-span-2 sm:col-span-1"
                    />
                    <Select
                      label={index === 0 ? 'Product' : undefined}
                      value={item.productId}
                      onChange={event => updateItem(index, { productId: event.target.value })}
                      options={item.brandId
                        ? [{ value: '', label: 'Select product…' }, ...lineProducts(item).map(product => ({ value: product.id, label: product.name }))]
                        : [{ value: '', label: 'Select brand first…' }]}
                      disabled={!item.brandId}
                      className="col-span-2 sm:col-span-1"
                    />
                    <Select
                      label={index === 0 ? 'Variant' : undefined}
                      value={item.variantId}
                      onChange={event => updateItem(index, { variantId: event.target.value })}
                      options={item.productId
                        ? [{ value: '', label: 'Select variant…' }, ...lineVariants(item).map(variant => ({ value: variant.id, label: variant.label }))]
                        : [{ value: '', label: 'Select product first…' }]}
                      disabled={!item.productId}
                      className="col-span-2 sm:col-span-1"
                    />
                    <Input label={index === 0 ? 'Qty' : undefined} type="number" min="1" step="1" value={item.quantity} onChange={event => updateItem(index, { quantity: event.target.value })} />
                    <button type="button" title="Remove line" aria-label={`Remove variant line ${index + 1}`} disabled={items.length === 1} onClick={() => setItems(rows => rows.filter((_, rowIndex) => rowIndex !== index))} className="mb-2 p-1.5 rounded text-[var(--muted-foreground)] hover:bg-[var(--secondary)] disabled:opacity-40"><XCircle size={16} /></button>
                  </div>
                ))}
              </div>
              {!supplierId && <p className="mt-2 text-xs text-[var(--muted-foreground)]">Choose a supplier first — the brands, products, and variants below come from its catalogue.</p>}
            </div>
            <Input label="Notes" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional notes…" />
            <div className="flex justify-end border-t border-[var(--border)] pt-3 text-sm font-semibold">Total: ₱{total.toFixed(2)}</div>
          </div>
          <div className="flex gap-3 mt-6">
            <Button variant="outline" onClick={() => setCreateOpen(false)} className="flex-1">Cancel</Button>
            <Button className="flex-1" onClick={() => void savePurchaseOrder()} loading={saving}>Create Purchase Order</Button>
          </div>
        </Modal>
      </div>
    </AdminSidebar>
  );
}

// ─── Customers ────────────────────────────────────────────────────────────────
const customers: any[] = [];

export function AdminCustomers() {
  const { user } = useAuth();
  const [view, setView] = useState<'list' | 'profile'>('list');
  const [selected, setSelected] = useState<any>(null);
  const [customerList, setCustomerList] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<any>(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const { toasts, add: addToast, remove } = useToast();
  const loadCustomers = async () => {
    try {
      setCustomerList(await fetchCustomers());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load customers.');
    }
  };
  useEffect(() => { void loadCustomers(); }, []);

  const toggleCustomerStatus = async (customer: any) => {
    const status = customer.accountStatus === 'Active' ? 'Inactive' : 'Active';
    setUpdatingStatus(customer.id);
    try {
      await setCustomerAccountStatus(customer.id, status);
      setCustomerList(rows => rows.map(row => row.id === customer.id ? { ...row, accountStatus: status } : row));
      if (selected?.id === customer.id) setSelected((row: any) => ({ ...row, accountStatus: status }));
      addToast('success', `${customer.name}'s account is now ${status.toLowerCase()}.`);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to update customer status.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const viewOrder = async (row: any) => {
    if (!row?.orderId) return;
    setOrderDetailLoading(true);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('order_id, order_no, created_at, status, total_amount, payment_method, payment_status, shipping_name, shipping_email, shipping_phone, shipping_address, shipping_city, shipping_zip, shipping_country, order_items(quantity, price_at_purchase, product_variants(size, products(name, image)))')
        .eq('order_id', row.orderId)
        .single();
      if (error) throw error;
      setOrderDetail(data);
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to load order.');
    } finally {
      setOrderDetailLoading(false);
    }
  };

  if (view === 'profile' && selected) return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="animate-fade-in">
        <button onClick={() => setView('list')} className="text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-4 flex items-center gap-1">← Back to Customers</button>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-[var(--primary)]/20 flex items-center justify-center text-lg font-bold text-[var(--primary)]">{selected.name.split(' ').map((n: string) => n[0]).join('')}</div>
              <div>
                <h2 className="font-semibold">{selected.name}</h2>
                <Badge variant={selected.segment === 'VIP' ? 'rose' : selected.segment === 'New' ? 'info' : 'default'}>{selected.segment}</Badge>
              </div>
            </div>
            {[['Email', selected.email], ['Phone', selected.phone], ['Member Since', selected.joined], ['Total Orders', selected.orders], ['Total Spend', selected.total]].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2 border-b border-[var(--border)] last:border-0 text-sm">
                <span className="text-[var(--muted-foreground)]">{k}</span><span className="font-medium">{v}</span>
              </div>
            ))}
            <div className="mt-4">
              <div className="text-xs font-semibold text-[var(--muted-foreground)] uppercase mb-2">Skin Profile</div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(selected.skinProfile || {}).length > 0
                  ? Object.entries(selected.skinProfile).map(([key, value]) => <Badge key={key} variant="muted">{key}: {String(value)}</Badge>)
                  : <span className="text-xs text-[var(--muted-foreground)]">No skin profile recorded.</span>}
              </div>
            </div>
          </div>
          <div className="lg:col-span-2 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
            <h3 className="font-semibold mb-4">Purchase History</h3>
            <DataTable
              data={(selected.orderHistory || []).map((order: any) => ({
                orderId: order.id,
                order: order.order_no || order.id,
                date: new Date(order.created_at).toLocaleDateString(),
                total: `₱${Number(order.total_amount || 0).toFixed(2)}`,
                status: order.status,
              })) as any}
              onRowClick={viewOrder}
              columns={[
                { key: 'order', label: 'Order ID' },
                { key: 'date', label: 'Date' },
                { key: 'total', label: 'Total' },
                { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Delivered' ? 'success' : row.status === 'Cancelled' ? 'danger' : 'warning'}>{row.status}</Badge> },
                { key: 'view', label: '', sortable: false, render: (row: any) => (
                  <button onClick={(e) => { e.stopPropagation(); void viewOrder(row); }} className="text-xs text-[var(--primary)] font-medium hover:underline">View details</button>
                )},
              ]}
            />
          </div>
        </div>

        <Modal open={orderDetailLoading || !!orderDetail} onClose={() => setOrderDetail(null)} title={orderDetail ? `Order ${orderDetail.order_no || orderDetail.order_id}` : 'Order'} size="lg">
          {orderDetailLoading && <LoadingState message="Loading order…" />}
          {orderDetail && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Date</span><span>{new Date(orderDetail.created_at).toLocaleString('en-PH')}</span></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Status</span><Badge variant={orderDetail.status === 'Delivered' ? 'success' : orderDetail.status === 'Cancelled' ? 'danger' : 'warning'}>{orderDetail.status}</Badge></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Payment</span><span>{orderDetail.payment_method || '—'}</span></div>
                  <div className="flex justify-between border-b border-[var(--border)] py-1"><span className="text-[var(--muted-foreground)]">Payment Status</span><span>{orderDetail.payment_status || '—'}</span></div>
                </div>
                <div className="bg-[var(--secondary)] rounded-[var(--radius)] p-3 text-sm space-y-1">
                  <div className="font-medium">{orderDetail.shipping_name || '—'}</div>
                  <div className="text-[var(--muted-foreground)]">{orderDetail.shipping_address}</div>
                  <div className="text-[var(--muted-foreground)]">{[orderDetail.shipping_city, orderDetail.shipping_zip, orderDetail.shipping_country].filter(Boolean).join(', ')}</div>
                  {orderDetail.shipping_phone && <div className="text-[var(--muted-foreground)]">{orderDetail.shipping_phone}</div>}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] mb-2">Items</div>
                <div className="flex flex-col divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {(orderDetail.order_items || []).map((item: any, i: number) => (
                    <div key={i} className="flex items-center gap-3 py-2">
                      <img src={safeImage(item.product_variants?.products?.image, item.product_variants?.products?.name)} alt="" className="w-10 h-10 object-cover rounded-[var(--radius)] bg-[var(--secondary)] flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{item.product_variants?.products?.name || 'Product'}</div>
                        <div className="text-xs text-[var(--muted-foreground)]">{item.product_variants?.size ? `Size: ${item.product_variants.size} · ` : ''}Qty: {item.quantity}</div>
                      </div>
                      <span className="text-sm font-semibold">{peso(Number(item.price_at_purchase || 0) * Number(item.quantity || 0))}</span>
                    </div>
                  ))}
                  {!orderDetail.order_items?.length && <p className="text-xs text-[var(--muted-foreground)] py-3 text-center">No line items found.</p>}
                </div>
                <div className="mt-3 flex justify-between font-bold"><span>Order Total</span><span>{peso(Number(orderDetail.total_amount || 0))}</span></div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminSidebar>
  );

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div><h1 className="text-xl font-bold">Customers</h1><p className="text-sm text-[var(--muted-foreground)]">{customerList.length} registered customers</p></div>
        </div>
        {error && <div className="rounded-[var(--radius)] border border-[var(--danger-fg)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger-fg)]">Customer data error: {error}</div>}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <DataTable
            data={customerList as any}
            columns={[
              { key: 'name', label: 'Customer', render: (row: any) => (
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-[var(--primary)]/20 flex items-center justify-center text-xs font-bold text-[var(--primary)]">{row.name.split(' ').map((n: string) => n[0]).join('')}</div>
                  <span className="font-medium text-sm">{row.name}</span>
                </div>
              )},
              { key: 'email', label: 'Email' },
              { key: 'joined', label: 'Joined' },
              { key: 'orders', label: 'Orders' },
              { key: 'total', label: 'Total Spend' },
              { key: 'segment', label: 'Segment', render: (row: any) => <Badge variant={row.segment === 'VIP' ? 'rose' : row.segment === 'New' ? 'info' : 'default'}>{row.segment}</Badge> },
              { key: 'accountStatus', label: 'Account Status', render: (row: any) => (
                <button
                  type="button"
                  disabled={updatingStatus === row.id || !hasModulePermission(user, 'customers', 'manage')}
                  onClick={() => void toggleCustomerStatus(row)}
                  aria-pressed={row.accountStatus === 'Active'}
                  aria-label={`${row.accountStatus === 'Active' ? 'Deactivate' : 'Activate'} ${row.name}`}
                  className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium transition disabled:cursor-wait disabled:opacity-60 ${row.accountStatus === 'Active' ? 'bg-[var(--success-bg)] text-[var(--success-fg)]' : 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'}`}
                >
                  <span className={`relative h-4 w-7 rounded-full transition-colors ${row.accountStatus === 'Active' ? 'bg-[var(--success-fg)]' : 'bg-[var(--danger-fg)]'}`}>
                    <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-[var(--card)] transition-all ${row.accountStatus === 'Active' ? 'left-3.5' : 'left-0.5'}`} />
                  </span>
                  {updatingStatus === row.id ? 'Saving…' : row.accountStatus}
                </button>
              )},
              { key: 'actions', label: '', sortable: false, render: (row: any) => (
                <button onClick={() => { setSelected(row as any); setView('profile'); }} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"><Eye size={14} /></button>
              )},
            ]}
          />
        </div>
      </div>
    </AdminSidebar>
  );
}

// ─── Sales ────────────────────────────────────────────────────────────────────
const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function AdminSales() {
  const [detail, setDetail] = useState<any>(null);
  const [transactionList, setTransactionList] = useState<any[]>([]);
  const [summary, setSummary] = useState({ todaySales: 0, monthSales: 0, avgOrderValue: 0, returnRate: 0 });
  const [transactionsError, setTransactionsError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('All');
  useEffect(() => {
    let active = true;
    void fetchTransactions()
      .then(rows => { if (active) setTransactionList(rows); })
      .catch(error => { if (active) setTransactionsError(error instanceof Error ? error.message : 'Unable to load transactions.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    void fetchSalesSummary()
      .then(value => { if (active) setSummary(value); })
      .catch(error => { if (active) setSummaryError(error instanceof Error ? error.message : 'Unable to load the sales summary.'); });
    return () => { active = false; };
  }, []);
  const statusOptions = ['All', ...Array.from(new Set(transactionList.map((t: any) => t.status).filter(Boolean)))];
  const paymentOptions = ['All', ...Array.from(new Set(transactionList.map((t: any) => t.payment).filter(Boolean)))];
  const paymentStatusOptions = ['All', ...Array.from(new Set(transactionList.map((t: any) => t.paymentStatus).filter(Boolean)))];
  const paymentLabel = (m: string) => m === 'card' ? 'Card' : m === 'cash_on_delivery' ? 'Cash on Delivery' : m;
  const filteredTransactions = transactionList.filter((t: any) =>
    (statusFilter === 'All' || t.status === statusFilter) &&
    (paymentFilter === 'All' || t.payment === paymentFilter) &&
    (paymentStatusFilter === 'All' || t.paymentStatus === paymentStatusFilter)
  );
  const filtersActive = statusFilter !== 'All' || paymentFilter !== 'All' || paymentStatusFilter !== 'All';
  const cards = [
    { l: 'Today\'s Sales', v: peso(summary.todaySales) },
    { l: 'This Month', v: peso(summary.monthSales) },
    { l: 'Avg. Order Value', v: peso(summary.avgOrderValue) },
    { l: 'Return Rate', v: `${summary.returnRate.toFixed(1)}%` },
  ];
  return (
    <AdminSidebar>
      <div className="flex flex-col gap-6 animate-fade-in">
        <div><h1 className="text-xl font-bold">Sales Transactions</h1><p className="text-sm text-[var(--muted-foreground)]">All sales and transaction records</p></div>
        {summaryError && <p role="alert" className="text-sm text-[var(--danger-fg)]">Unable to load sales totals: {summaryError}</p>}
        {transactionsError && <p role="alert" className="text-sm text-[var(--danger-fg)]">Unable to load transactions: {transactionsError}</p>}
        <div className="grid grid-cols-4 gap-4">
          {cards.map(k => (
            <div key={k.l} className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-4 text-center">
              <div className="text-2xl font-bold">{k.v}</div>
              <div className="text-xs text-[var(--muted-foreground)] mt-1">{k.l}</div>
            </div>
          ))}
        </div>
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Select
              label="Status"
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
              options={statusOptions.map(value => ({ value, label: value === 'All' ? 'All statuses' : value }))}
            />
            <Select
              label="Payment Method"
              value={paymentFilter}
              onChange={event => setPaymentFilter(event.target.value)}
              options={paymentOptions.map(value => ({ value, label: value === 'All' ? 'All methods' : paymentLabel(value) }))}
            />
            <Select
              label="Payment Status"
              value={paymentStatusFilter}
              onChange={event => setPaymentStatusFilter(event.target.value)}
              options={paymentStatusOptions.map(value => ({ value, label: value === 'All' ? 'All payment statuses' : value }))}
            />
            {filtersActive && (
              <Button variant="outline" size="sm" onClick={() => { setStatusFilter('All'); setPaymentFilter('All'); setPaymentStatusFilter('All'); }}>Clear filters</Button>
            )}
            <span className="ml-auto text-xs text-[var(--muted-foreground)]">{filteredTransactions.length} of {transactionList.length} transactions</span>
          </div>
          <DataTable
            data={filteredTransactions as any}
            columns={[
              { key: 'id', label: 'Transaction ID', render: (row: any) => <span className="font-mono text-sm">{row.id}</span> },
              { key: 'customer', label: 'Customer' },
              { key: 'date', label: 'Date' },
              { key: 'items', label: 'Items' },
              { key: 'total', label: 'Total' },
              { key: 'payment', label: 'Payment' },
              { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Delivered' ? 'success' : row.status === 'Cancelled' ? 'danger' : 'warning'}>{row.status}</Badge> },
              { key: 'view', label: '', sortable: false, render: (row: any) => <button onClick={() => setDetail(row as any)} className="p-1.5 hover:bg-[var(--secondary)] rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"><Eye size={14} /></button> },
            ]}
          />
        </div>
        <Modal open={!!detail} onClose={() => setDetail(null)} title={`Order ${detail?.id}`}>
          {detail && (
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex flex-col">
                {[['Customer', detail.customer], ['Date', detail.date], ['Items', detail.items], ['Order Total', detail.total], ['Payment Method', detail.payment], ['Payment Status', detail.paymentStatus || '—'], ['Status', detail.status]].map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-[var(--border)] py-2 last:border-0">
                    <span className="text-[var(--muted-foreground)]">{k}</span>
                    <span className="font-medium">{v}</span>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Products in this order</h3>
                <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
                  {(detail.orderItems || []).map((item: any, index: number) => (
                    <div key={index} className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] p-2">
                      <img src={safeImage(item.productImage, item.productName)} alt="" className="h-11 w-11 flex-shrink-0 rounded bg-[var(--secondary)] object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.productName}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">{item.quantity} × {peso(Number(item.priceAtPurchase || 0))}</p>
                      </div>
                      <span className="font-semibold">{peso(Number(item.priceAtPurchase || 0) * Number(item.quantity || 0))}</span>
                    </div>
                  ))}
                  {!detail.orderItems?.length && <p className="text-xs text-[var(--muted-foreground)]">No line items were returned for this order.</p>}
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminSidebar>
  );
}

// ─── Recommendations ──────────────────────────────────────────────────────────
export function AdminRecommendations() {
  const { toasts, add: addToast, remove } = useToast();
  const [endpointOpen, setEndpointOpen] = useState(false);
  const [endpoint, setEndpoint] = useState('https://api.pgbeauty.ai/v1/recommend');
  const [apiKey, setApiKey] = useState('');
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [addRuleOpen, setAddRuleOpen] = useState(false);
  const [rules, setRules] = useState<any[]>([]);
  const [newRule, setNewRule] = useState({ name: '', desc: '', priority: 'Medium' });
  const { products } = useCatalog();
  useEffect(() => {
    void fetchRecommendationRules().then(setRules).catch(error => addToast('error', error.message));
    void supabase.from('store_settings').select('setting_key, setting_value').in('setting_key', ['recommendation_endpoint', 'recommendation_api_key']).then(({ data }) => {
      const byKey = (data || []).reduce((acc: Record<string, string>, row: any) => {
        acc[row.setting_key] = row.setting_value;
        return acc;
      }, {});
      setEndpoint(byKey.recommendation_endpoint || 'https://api.pgbeauty.ai/v1/recommend');
      setApiKey(byKey.recommendation_api_key || '');
      setLoadingConfig(false);
    }).then(undefined, () => setLoadingConfig(false));
  }, []);

  const testConnection = async () => {
    setTesting(true); setTestResult('idle');
    try {
      const recommendations = await recommendProducts(null, products);
      setTestResult('ok');
      addToast('success', `Recommendation engine returned ${recommendations.length} scored products.`);
    } catch (error) {
      setTestResult('fail');
      addToast('error', error instanceof Error ? error.message : 'Recommendation engine failed.');
    } finally { setTesting(false); }
  };

  const saveEndpointConfig = async () => {
    try {
      await supabase.from('store_settings').upsert(
        { setting_key: 'recommendation_endpoint', setting_value: endpoint, updated_at: new Date().toISOString() },
        { onConflict: 'setting_key' }
      );
      await supabase.from('store_settings').upsert(
        { setting_key: 'recommendation_api_key', setting_value: apiKey, updated_at: new Date().toISOString() },
        { onConflict: 'setting_key' }
      );
      setEndpointOpen(false);
      addToast('success', 'Endpoint configuration saved.');
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to save endpoint configuration.');
    }
  };

  const addRule = () => {
    if (!newRule.name) { addToast('error', 'Rule name is required.'); return; }
    void saveRecommendationRule(newRule).then(() => {
      setRules(prev => [...prev, { ...newRule, active: true }]);
      addToast('success', 'Recommendation rule added!');
      setAddRuleOpen(false); setNewRule({ name: '', desc: '', priority: 'Medium' });
    }).catch(error => addToast('error', error.message));
  };

  const activeRulesCount = rules.filter(r => r.active).length;
  const totalRules = rules.length;

  return (
    <AdminSidebar>
      <div className="flex flex-col gap-6 animate-fade-in">
        <div><h1 className="text-xl font-bold">Recommendation Engine</h1><p className="text-sm text-[var(--muted-foreground)]">Manage recommendation rules and catalog ranking logic</p></div>

        {/* Model status */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: 'Active Rules', value: String(activeRulesCount), status: `${totalRules - activeRulesCount} pending`, color: 'amber' },
            { label: 'Total Rules', value: String(totalRules), status: 'configured', color: 'blue' },
            { label: 'Endpoint', value: loadingConfig ? '—' : (endpoint.split('/')[2] || 'not set'), status: endpoint ? 'configured' : 'not set', color: endpoint ? 'emerald' : 'rose' },
          ].map(s => (
            <div key={s.label} className={`bg-[var(--card)] border rounded-[var(--radius-xl)] p-4 border-${s.color}-200`}>
              <div className="text-2xl font-bold">{s.value}</div>
              <div className="text-sm font-medium mt-0.5">{s.label}</div>
              <div className={`text-xs mt-1 text-${s.color}-600`}>{s.status}</div>
            </div>
          ))}
        </div>

        {/* Recommendation Integration */}
        <div className="border-2 border-dashed border-[var(--primary)]/30 rounded-[var(--radius-xl)] p-6 bg-[var(--rose-light)]/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--primary)]/20 flex items-center justify-center flex-shrink-0">
              <Brain size={20} className="text-[var(--primary)]" />
            </div>
            <div>
              <h3 className="font-semibold text-[var(--foreground)]">Recommendation Integration</h3>
              <p className="text-sm text-[var(--muted-foreground)] mt-1">
                This panel connects to the local recommendation ranking logic and can be configured for a hosted scoring endpoint when needed.
              </p>
              <div className="mt-3 p-3 bg-[var(--slate-admin)] rounded-[var(--radius-lg)] font-mono text-xs text-emerald-400 overflow-x-auto">
                <div className="text-white/40">// Recommendation API Endpoint</div>
                <div>POST {endpoint}</div>
                <div className="text-white/40 mt-1">// Request payload: customer_id, product_ids, profile_signals</div>
                <div className="text-white/40">// Response: &#123; products: [&#123; id, score, reason &#125;] &#125;</div>
              </div>
              <div className="flex gap-2 mt-3">
                <Button size="sm" variant="outline" className="border-[var(--primary)] text-[var(--primary)]" onClick={() => setEndpointOpen(true)}>Configure Endpoint</Button>
                <Button size="sm" onClick={testConnection} loading={testing}>{testResult === 'ok' ? '✓ Connected' : 'Test Connection'}</Button>
              </div>
            </div>
          </div>
        </div>

        {/* Active rules */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <ToastContainer toasts={toasts} onRemove={remove} />
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-sm">Active Recommendation Rules</h2>
            <Button size="sm" onClick={() => setAddRuleOpen(true)}><Plus size={13} /> Add Rule</Button>
          </div>
          <div className="flex flex-col gap-2">
            {rules.map((rule, i) => (
              <div key={rule.name + i} className="flex items-center gap-4 p-4 border border-[var(--border)] rounded-[var(--radius-lg)] hover:bg-[var(--secondary)] transition-colors">
                <button
                  onClick={() => {
                    const nextActive = !rule.active;
                    void supabase.from('recommendation_rules').update({ is_active: nextActive }).eq('rule_id', rule.id);
                    setRules(prev => prev.map((r, j) => j === i ? { ...r, active: nextActive } : r));
                  }}
                  className={`w-8 h-4 rounded-full flex-shrink-0 cursor-pointer transition-colors relative ${rule.active ? 'bg-[var(--primary)]' : 'bg-[var(--muted)]'}`}
                >
                  <div className={`w-3 h-3 bg-[var(--card)] rounded-full absolute top-0.5 transition-all shadow-sm ${rule.active ? 'left-4' : 'left-0.5'}`} />
                </button>
                <div className="flex-1">
                  <div className="text-sm font-medium">{rule.name}</div>
                  <div className="text-xs text-[var(--muted-foreground)]">{rule.desc}</div>
                </div>
                <Badge variant={rule.priority === 'High' ? 'danger' : rule.priority === 'Medium' ? 'warning' : 'muted'}>{rule.priority}</Badge>
                <button className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] p-1" onClick={() => addToast('info', `Editing rule: ${rule.name}`)}><Edit2 size={13} /></button>
              </div>
            ))}
            {rules.length === 0 && <p className="text-xs text-[var(--muted-foreground)] text-center py-4">No recommendation rules configured yet.</p>}
          </div>
        </div>
      </div>
      <Modal open={endpointOpen} onClose={() => setEndpointOpen(false)} title="Configure Recommendation Endpoint">
        <div className="flex flex-col gap-4">
          <Input label="API Endpoint URL" value={endpoint} onChange={e => setEndpoint(e.target.value)} />
          <Input label="API Key (Bearer Token)" type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-••••••••••••••••" />
          <p className="text-xs text-[var(--muted-foreground)]">Stored in the database and read by the recommendation engine at runtime.</p>
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={() => setEndpointOpen(false)} className="flex-1">Cancel</Button>
            <Button onClick={() => void saveEndpointConfig()} className="flex-1">Save Configuration</Button>
          </div>
        </div>
      </Modal>
      <Modal open={addRuleOpen} onClose={() => setAddRuleOpen(false)} title="Add Recommendation Rule">
        <div className="flex flex-col gap-4">
          <Input label="Rule Name *" value={newRule.name} onChange={e => setNewRule(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Brand Loyalty Boost" />
          <Input label="Description" value={newRule.desc} onChange={e => setNewRule(p => ({ ...p, desc: e.target.value }))} placeholder="Describe what this rule does…" />
          <Select label="Priority" value={newRule.priority} onChange={e => setNewRule(p => ({ ...p, priority: e.target.value }))} options={[{ value: 'High', label: 'High' }, { value: 'Medium', label: 'Medium' }, { value: 'Low', label: 'Low' }]} />
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={() => setAddRuleOpen(false)} className="flex-1">Cancel</Button>
            <Button onClick={addRule} className="flex-1">Add Rule</Button>
          </div>
        </div>
      </Modal>
    </AdminSidebar>
  );
}

// ─── Reports ──────────────────────────────────────────────────────────────────
const reportTypes = [
  { name: 'Product Report', key: 'products', desc: 'Full product catalog with prices and status', icon: '📦', color: 'bg-[var(--info-bg)] text-[var(--info-fg)]' },
  { name: 'Inventory Report', key: 'inventory', desc: 'Current stock levels and movement summary', icon: '🏪', color: 'bg-[var(--success-bg)] text-[var(--success-fg)]' },
  { name: 'Low Stock Alert Report', key: 'low-stock', desc: 'Products below reorder threshold', icon: '⚠️', color: 'bg-[var(--warning-bg)] text-[var(--warning-fg)]' },
  { name: 'Sales Report', key: 'sales', desc: 'Transaction history and revenue summary', icon: '📈', color: 'bg-[var(--rose-light)] text-[var(--primary)]' },
  { name: 'Purchase Report', key: 'purchase', desc: 'All purchase orders by supplier', icon: '🛒', color: 'bg-purple-50 text-purple-600' },
  { name: 'Supplier Report', key: 'supplier', desc: 'Supplier performance and spend summary', icon: '🚚', color: 'bg-indigo-50 text-indigo-600' },
  { name: 'Customer Report', key: 'customer', desc: 'Customer demographics and purchase behavior', icon: '👥', color: 'bg-teal-50 text-teal-600' },
  { name: 'User Activity Report', key: 'activity', desc: 'Admin user login and action logs', icon: '🔐', color: 'bg-gray-50 text-gray-600' },
];

const formatCurrency = (value: number) => `₱${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function getReportData(reportKey: string, products: any[]) {
  const productRows = (products || []).map((product: any) => ({
    name: product.name,
    category: product.category || 'General',
    price: formatCurrency(Number(product.price || 0)),
    stock: Number(product.stock || 0),
    status: Number(product.stock || 0) > 0 ? 'In Stock' : 'Out of Stock',
    reorder: Math.max(5, Math.ceil((Number(product.stock || 0) || 0) * 0.25) || 5),
  }));

  const inventoryRows = productRows.map(product => ({
    product: product.name,
    stock: product.stock,
    reserved: Math.max(0, Math.ceil(product.stock * 0.2)),
    reorder: product.reorder,
    movement: product.stock > 20 ? 'Healthy' : 'Watch',
  }));

  const lowStockRows = inventoryRows.filter(row => row.stock < row.reorder + 3);

  const reportMap: Record<string, { title: string; summary: { label: string; value: string; tone: string }[]; columns: any[]; rows: any[] }> = {
    products: {
      title: 'Product Report',
      summary: [
        { label: 'Active Products', value: String(productRows.length), tone: 'text-blue-600' },
        { label: 'In Stock', value: String(productRows.filter(p => p.status === 'In Stock').length), tone: 'text-[var(--success-fg)]' },
        { label: 'Out of Stock', value: String(productRows.filter(p => p.status !== 'In Stock').length), tone: 'text-amber-600' },
      ],
      columns: [
        { key: 'name', label: 'Product' },
        { key: 'category', label: 'Category' },
        { key: 'price', label: 'Price' },
        { key: 'stock', label: 'Stock' },
        { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'In Stock' ? 'success' : 'warning'}>{row.status}</Badge> },
      ],
      rows: productRows,
    },
    inventory: {
      title: 'Inventory Report',
      summary: [
        { label: 'Total Units', value: String(inventoryRows.reduce((sum, row) => sum + row.stock, 0)), tone: 'text-[var(--success-fg)]' },
        { label: 'Reserved', value: String(inventoryRows.reduce((sum, row) => sum + row.reserved, 0)), tone: 'text-violet-600' },
        { label: 'Watch List', value: String(inventoryRows.filter(r => r.movement === 'Watch').length), tone: 'text-amber-600' },
      ],
      columns: [
        { key: 'product', label: 'Product' },
        { key: 'stock', label: 'On Hand' },
        { key: 'reserved', label: 'Reserved' },
        { key: 'reorder', label: 'Reorder Threshold' },
        { key: 'movement', label: 'Movement', render: (row: any) => <Badge variant={row.movement === 'Healthy' ? 'success' : 'warning'}>{row.movement}</Badge> },
      ],
      rows: inventoryRows,
    },
    'low-stock': {
      title: 'Low Stock Alert Report',
      summary: [
        { label: 'Low Stock Items', value: String(lowStockRows.length), tone: 'text-amber-600' },
        { label: 'Reorder Needed', value: String(lowStockRows.reduce((sum, row) => sum + Math.max(0, row.reorder - row.stock), 0)), tone: 'text-[var(--danger-fg)]' },
        { label: 'Critical Alerts', value: String(lowStockRows.filter(r => r.stock <= 5).length), tone: 'text-red-700' },
      ],
      columns: [
        { key: 'product', label: 'Product' },
        { key: 'stock', label: 'Current Stock' },
        { key: 'reorder', label: 'Threshold' },
        { key: 'movement', label: 'Status', render: (row: any) => <Badge variant={row.stock <= 5 ? 'danger' : 'warning'}>{row.stock <= 5 ? 'Critical' : 'Low'}</Badge> },
      ],
      rows: lowStockRows,
    },
  };

  return reportMap[reportKey] || reportMap.products;
}

async function fetchReportData(reportKey: string, products: any[]): Promise<{ title: string; summary: { label: string; value: string; tone: string }[]; columns: any[]; rows: any[] }> {
  const [ordersResult, purchaseOrdersResult, suppliersResult, profilesResult, activityResult] = await Promise.all([
    supabase.from('orders').select('order_no, created_at, total_amount, payment_status, status, profiles(first_name, last_name)'),
    supabase.from('purchase_orders').select('po_no, created_at, total_cost, status, suppliers(name)'),
    supabase.from('suppliers').select('name, status, created_at'),
    supabase.from('profiles').select('first_name, last_name, email, role, account_status, created_at, document_number').eq('role', 'customer'),
    supabase.from('user_activity_log').select('action, created_at, details, profiles(first_name, last_name, role)').order('created_at', { ascending: false }).limit(50),
  ]);

  const salesRows = (ordersResult.data || []).map((row: any) => ({
    order: row.order_no || row.id,
    customer: `${row.profiles?.first_name || ''} ${row.profiles?.last_name || ''}`.trim() || 'Customer',
    date: row.created_at ? new Date(row.created_at).toLocaleDateString() : '—',
    total: formatCurrency(Number(row.total_amount || 0)),
    status: row.payment_status === 'Paid' ? 'Paid' : row.status,
  }));

  const purchaseRows = (purchaseOrdersResult.data || []).map((row: any) => ({
    po: row.po_no || row.id,
    supplier: row.suppliers?.name || 'Supplier',
    date: row.created_at ? new Date(row.created_at).toLocaleDateString() : '—',
    total: formatCurrency(Number(row.total_cost || 0)),
    status: row.status,
  }));

  const supplierRows = (suppliersResult.data || []).map((row: any) => ({
    supplier: row.name,
    orders: 0,
    spend: formatCurrency(0),
    rating: '—',
  }));

  const customerRows = (profilesResult.data || []).map((row: any) => ({
    customer: `${row.first_name || ''} ${row.last_name || ''}`.trim() || 'Customer',
    segment: 'Regular',
    orders: 0,
    spend: formatCurrency(0),
    lastOrder: row.created_at ? new Date(row.created_at).toLocaleDateString() : '—',
  }));

  const activityRows = (activityResult.data || []).map((row: any) => ({
    user: `${row.profiles?.first_name || ''} ${row.profiles?.last_name || ''}`.trim() || row.profiles?.role || 'Unknown',
    action: row.action,
    time: row.created_at ? new Date(row.created_at).toLocaleDateString() : '—',
  }));

  const parseMoney = (val: string) => Number(val.replace(/[₱,]/g, '') || 0);

  const reportMap: Record<string, { title: string; summary: { label: string; value: string; tone: string }[]; columns: any[]; rows: any[] }> = {
    sales: {
      title: 'Sales Report',
      summary: [
        { label: 'Revenue', value: formatCurrency(salesRows.reduce((sum, row) => sum + parseMoney(row.total), 0)), tone: 'text-[var(--primary)]' },
        { label: 'Orders', value: String(salesRows.length), tone: 'text-[var(--success-fg)]' },
        { label: 'Avg. Basket', value: salesRows.length ? formatCurrency(salesRows.reduce((sum, row) => sum + parseMoney(row.total), 0) / salesRows.length) : formatCurrency(0), tone: 'text-blue-600' },
      ],
      columns: [
        { key: 'order', label: 'Order' },
        { key: 'customer', label: 'Customer' },
        { key: 'date', label: 'Date' },
        { key: 'total', label: 'Total' },
        { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Paid' ? 'success' : 'warning'}>{row.status}</Badge> },
      ],
      rows: salesRows,
    },
    purchase: {
      title: 'Purchase Report',
      summary: [
        { label: 'Open POs', value: String(purchaseRows.filter(r => r.status === 'Pending').length), tone: 'text-purple-600' },
        { label: 'Total Spend', value: formatCurrency(purchaseRows.reduce((sum, row) => sum + parseMoney(row.total), 0)), tone: 'text-indigo-600' },
        { label: 'Received', value: String(purchaseRows.filter(r => r.status === 'Received').length), tone: 'text-[var(--success-fg)]' },
      ],
      columns: [
        { key: 'po', label: 'PO Number' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'date', label: 'Date' },
        { key: 'total', label: 'Order Total' },
        { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Received' ? 'success' : row.status === 'Shipped' ? 'info' : 'warning'}>{row.status}</Badge> },
      ],
      rows: purchaseRows,
    },
    supplier: {
      title: 'Supplier Report',
      summary: [
        { label: 'Suppliers', value: String(supplierRows.length), tone: 'text-indigo-600' },
        { label: 'Total Spend', value: formatCurrency(supplierRows.reduce((sum, row) => sum + parseMoney(row.spend), 0)), tone: 'text-violet-600' },
        { label: 'Avg. Rating', value: '—', tone: 'text-[var(--success-fg)]' },
      ],
      columns: [
        { key: 'supplier', label: 'Supplier' },
        { key: 'orders', label: 'Orders' },
        { key: 'spend', label: 'Total Spend' },
        { key: 'rating', label: 'Rating' },
      ],
      rows: supplierRows,
    },
    customer: {
      title: 'Customer Report',
      summary: [
        { label: 'Total Customers', value: String(customerRows.length), tone: 'text-teal-600' },
        { label: 'VIP Customers', value: String(customerRows.filter(r => r.segment === 'VIP').length), tone: 'text-rose-600' },
        { label: 'Avg. Spend', value: customerRows.length ? formatCurrency(customerRows.reduce((sum, row) => sum + parseMoney(row.spend), 0) / customerRows.length) : formatCurrency(0), tone: 'text-blue-600' },
      ],
      columns: [
        { key: 'customer', label: 'Customer' },
        { key: 'segment', label: 'Segment', render: (row: any) => <Badge variant={row.segment === 'VIP' ? 'rose' : row.segment === 'New' ? 'info' : 'default'}>{row.segment}</Badge> },
        { key: 'orders', label: 'Orders' },
        { key: 'spend', label: 'Spend' },
        { key: 'lastOrder', label: 'Last Order' },
      ],
      rows: customerRows,
    },
    activity: {
      title: 'User Activity Report',
      summary: [
        { label: 'Actions Logged', value: String(activityRows.length), tone: 'text-slate-600' },
        { label: 'Admins', value: String(new Set(activityRows.map(r => r.user)).size), tone: 'text-primary' },
        { label: 'Recent Activity', value: activityRows.length ? activityRows[0].time : '—', tone: 'text-[var(--success-fg)]' },
      ],
      columns: [
        { key: 'user', label: 'User' },
        { key: 'action', label: 'Action' },
        { key: 'time', label: 'Time' },
      ],
      rows: activityRows,
    },
  };

  return reportMap[reportKey] || reportMap.sales;
}

export function AdminReports() {
  const { products } = useCatalog();
  const { toasts, add, remove } = useToast();
  const [selectedReport, setSelectedReport] = useState('Product Report');
  const [activeReport, setActiveReport] = useState<{ title: string; summary: { label: string; value: string; tone: string }[]; columns: any[]; rows: any[] } | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    let active = true;
    const loadReport = async () => {
      setReportLoading(true);
      setReportError('');
      try {
        const key = reportTypes.find(report => report.name === selectedReport)?.key || 'products';
        const data = key === 'products' || key === 'inventory' || key === 'low-stock'
          ? getReportData(key, products)
          : await fetchReportData(key, products);
        if (active) setActiveReport(data);
      } catch (cause) {
        if (active) setReportError(cause instanceof Error ? cause.message : 'Unable to load report data.');
      } finally {
        if (active) setReportLoading(false);
      }
    };
    void loadReport();
    return () => { active = false; };
  }, [selectedReport, products]);

  const exportReport = async (reportName: string) => {
    setReportLoading(true);
    try {
      const key = reportTypes.find(report => report.name === reportName)?.key || 'products';
      const report = key === 'products' || key === 'inventory' || key === 'low-stock'
        ? getReportData(key, products)
        : await fetchReportData(key, products);
      const csvRows = [report.columns.map((column: any) => column.label).join(',')];

      report.rows.forEach((row: any) => {
        const values = report.columns.map((column: any) => {
          const value = column.render ? column.render(row) : row[column.key];
          const plainText = typeof value === 'string' ? value : (value?.props?.children ?? '');
          return `"${String(plainText).replace(/"/g, '""')}"`;
        });
        csvRows.push(values.join(','));
      });

      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${reportName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      add('success', `${reportName} exported as CSV.`);
    } catch (cause) {
      add('error', cause instanceof Error ? cause.message : 'Unable to export report.');
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div><h1 className="text-xl font-bold">Reports Hub</h1><p className="text-sm text-[var(--muted-foreground)]">Generate and export business intelligence reports</p></div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {reportTypes.map(report => (
            <div key={report.name} className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5 flex flex-col gap-3 hover:shadow-md transition-shadow">
              <div className={`w-10 h-10 rounded-[var(--radius)] flex items-center justify-center text-xl ${report.color}`}>{report.icon}</div>
              <div>
                <div className="font-semibold text-sm">{report.name}</div>
                <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{report.desc}</div>
              </div>
              <div className="flex gap-2 mt-auto">
                <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => setSelectedReport(report.name)}>Preview</Button>
                <Button size="sm" className="flex-1 text-xs" onClick={() => void exportReport(report.name)} disabled={reportLoading}><FileDown size={12} /> Export</Button>
              </div>
            </div>
          ))}

          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5 flex flex-col gap-3 hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-[var(--radius)] flex items-center justify-center text-xl bg-slate-100 text-slate-700">💬</div>
            <div>
              <div className="font-semibold text-sm">Contact Us Report</div>
              <div className="text-xs text-[var(--muted-foreground)] mt-0.5">Customer messages and support conversations</div>
            </div>
            <div className="flex gap-2 mt-auto">
              <Button size="sm" className="flex-1 text-xs" onClick={() => window.location.assign('/admin/reports/contact-us')}>Open</Button>
            </div>
          </div>
        </div>

        {reportLoading && <LoadingState message="Loading report data…" />}
        {reportError && <p role="alert" className="text-sm text-[var(--danger-fg)]">{reportError}</p>}
        {!reportLoading && !reportError && activeReport && (
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted-foreground)]">Selected report</p>
                <h2 className="text-xl font-bold">{activeReport.title}</h2>
              </div>
              <Button size="sm" variant="outline" onClick={() => void exportReport(selectedReport)} disabled={reportLoading}>Export CSV</Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
              {activeReport.summary.map((metric: any) => (
                <div key={metric.label} className="bg-[var(--secondary)] border border-[var(--border)] rounded-[var(--radius-xl)] p-4">
                  <div className={`text-2xl font-bold ${metric.tone}`}>{metric.value}</div>
                  <div className="text-xs uppercase tracking-[0.12em] text-[var(--muted-foreground)] mt-1">{metric.label}</div>
                </div>
              ))}
            </div>

            <DataTable
              data={activeReport.rows as any}
              columns={activeReport.columns}
              emptyMessage={`No data available for ${activeReport.title}`}
            />
          </div>
        )}
      </div>
    </AdminSidebar>
  );
}

async function fetchSupportInquiries() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured, so support inquiries cannot be loaded.');
  }

  const { data, error } = await supabase.from('support_inquiries').select('id:inquiry_id, customer_name, email, subject, status, channel, last_reply, sentiment, message, support_reply, created_at, user_id').order('created_at', { ascending: false });
  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    customer: row.customer_name || row.customer || 'Customer',
    email: row.email || 'customer@example.com',
    subject: row.subject || 'Support inquiry',
    status: row.status || 'Open',
    channel: row.channel || 'Chat',
    lastReply: row.last_reply || 'Just now',
    sentiment: row.sentiment || 'Needs review',
    message: row.message || '',
    supportReply: row.support_reply || '',
  }));
}

async function sendSupportReply(payload: {
  inquiry_id: string;
  reply_text: string;
  customer_email: string;
  customer_name: string;
  subject: string;
}) {
  const { error } = await supabase.functions.invoke('send-support-reply', { body: payload });
  if (error) {
    const context = 'context' in error ? error.context : undefined;
    if (context instanceof Response) {
      const body = await context.clone().json().catch(() => null) as { error?: unknown } | null;
      if (typeof body?.error === 'string') throw new Error(body.error);
    }
    throw new Error(error.message || 'Unable to send support reply.');
  }
}

export function ContactUsReportPage() {
  const { add, remove, toasts } = useToast();
  const [messages, setMessages] = useState<any[]>([]);
  const [loadError, setLoadError] = useState('');
  const [replyOpen, setReplyOpen] = useState(false);
  const [selectedInquiry, setSelectedInquiry] = useState<any>(null);
  const [replyText, setReplyText] = useState('Hi there, thanks for reaching out. We have reviewed your concern and will follow up shortly with a resolution.');

  useEffect(() => {
    let active = true;
    void fetchSupportInquiries().then((rows) => {
      if (active) {
        setMessages(rows);
        setLoadError('');
      }
    }).catch(error => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load support inquiries.');
    });
    return () => { active = false; };
  }, []);

  const openReply = (row: any) => {
    setSelectedInquiry(row);
    setReplyText(row.supportReply || `Hi ${row.customer.split(' ')[0]},\n\nThank you for contacting us about "${row.subject}". We have reviewed your message and will help with this concern shortly.\n\nBest,\nCustomer Support Team`);
    setReplyOpen(true);
  };

  const sendReply = async () => {
    if (!selectedInquiry) return;

    const subject = `Re: ${selectedInquiry.subject}`;

    setMessages(prev => prev.map(item => item.id === selectedInquiry.id
      ? {
          ...item,
          status: 'Resolved',
          lastReply: 'Just now',
          sentiment: 'Positive',
          supportReply: replyText,
        }
      : item));

    try {
      await sendSupportReply({
        inquiry_id: selectedInquiry.id,
        reply_text: replyText,
        customer_email: selectedInquiry.email,
        customer_name: selectedInquiry.customer,
        subject,
      });
      setReplyOpen(false);
      setSelectedInquiry(null);
      add('success', `Reply sent to ${selectedInquiry.email}.`);
    } catch (cause) {
      add('error', cause instanceof Error ? cause.message : 'Unable to send reply. Check Brevo configuration.');
    }
  };

  const summaryCards = [
    {
      label: 'Open Tickets',
      value: String(messages.filter((item) => ['Open', 'Pending', 'New'].includes(item.status)).length),
      tone: 'text-amber-600',
    },
    {
      label: 'Resolved',
      value: String(messages.filter((item) => item.status === 'Resolved').length),
      tone: 'text-[var(--success-fg)]',
    },
    {
      label: 'Total Messages',
      value: String(messages.length),
      tone: 'text-blue-600',
    },
  ];

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Contact Us Report</h1>
            <p className="text-sm text-[var(--muted-foreground)]">Customer support conversations and message health</p>
          </div>
        </div>
        {loadError && <p role="alert" className="text-sm text-[var(--danger-fg)]">Unable to load support inquiries: {loadError}</p>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {summaryCards.map((item) => (
            <div key={item.label} className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-4">
              <div className={`text-3xl font-bold ${item.tone}`}>{item.value}</div>
              <div className="text-xs uppercase tracking-[0.12em] text-[var(--muted-foreground)] mt-1">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <DataTable
            data={messages as any}
            columns={[
              { key: 'customer', label: 'Customer', render: (row: any) => <span className="font-medium">{row.customer}</span> },
              { key: 'subject', label: 'Subject' },
              { key: 'message', label: 'Message', render: (row: any) => <span className="block max-w-[280px] truncate" title={row.message}>{row.message || '—'}</span> },
              { key: 'channel', label: 'Channel' },
              { key: 'status', label: 'Status', render: (row: any) => <Badge variant={row.status === 'Resolved' ? 'success' : row.status === 'Pending' ? 'warning' : row.status === 'New' ? 'info' : 'default'}>{row.status}</Badge> },
              { key: 'sentiment', label: 'Sentiment' },
              { key: 'lastReply', label: 'Last Reply' },
              { key: 'actions', label: 'Reply', sortable: false, render: (row: any) => (
                <Button size="sm" variant="outline" onClick={() => openReply(row)}>Reply</Button>
              ) },
            ]}
          />
        </div>
      </div>

      <Modal open={replyOpen} onClose={() => setReplyOpen(false)} title={`Reply to ${selectedInquiry?.customer ?? 'customer'}`} size="lg">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input label="To" value={selectedInquiry?.email ?? ''} readOnly />
            <Input label="Subject" value={selectedInquiry ? `Re: ${selectedInquiry.subject}` : ''} readOnly />
          </div>
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--secondary)]/50 p-3">
            <div className="mb-1 text-xs font-semibold uppercase text-[var(--muted-foreground)]">Customer message</div>
            <p className="whitespace-pre-wrap text-sm">{selectedInquiry?.message || 'No message provided.'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">Email response</label>
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              rows={10}
              className="w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setReplyOpen(false)}>Cancel</Button>
            <Button onClick={sendReply}>Send Reply</Button>
          </div>
        </div>
      </Modal>
    </AdminSidebar>
  );
}

// ─── User Management / User And Roles ──────────────────────────────────────────────────────────
export function AdminUsers() {
  const { user } = useAuth();
  const { toasts, add: addToast, remove } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [userList, setUserList] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', role: 'beauty_staff' });
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ targetId: '', newPassword: '' });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', role: 'beauty_staff' });
  const roleOptions = [
    { value: 'beauty_staff', label: 'Beauty Staff' },
    { value: 'beauty_admin', label: 'Beauty Administrator' },
    { value: 'super_admin', label: 'P&G Super Administrator' },
  ];

  const loadData = async () => {
    try {
      const users = await fetchAdminUsers();
      setUserList(users);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load users and activity.');
    }
  };
  useEffect(() => { void loadData(); }, []);

  const inviteUser = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      addToast('error', 'First name, last name, and email are required.');
      return;
    }
    setSaving(true);
    try {
      await manageUser({ action: 'invite', first_name: form.firstName.trim(), last_name: form.lastName.trim(), email: form.email.trim(), role: form.role });
      addToast('success', 'Invitation sent.');
      setModalOpen(false);
      setForm({ firstName: '', lastName: '', email: '', role: 'beauty_staff' });
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to invite user.');
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (target: any, role: string) => {
    if (target.id === user?.id || target.role === role) return;
    try {
      await manageUser({ action: 'role', id: target.id, role });
      addToast('success', 'User role updated.');
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to update user role.');
    }
  };

  const changeAccountStatus = async (target: any, status: 'Active' | 'Inactive') => {
    if (target.id === user?.id || target.accountStatus === status) return;
    const verb = status === 'Active' ? 'activate' : 'archive';
    if (!window.confirm(`Are you sure you want to ${verb} ${target.name}? ${status === 'Inactive' ? 'They will no longer be able to sign in.' : 'They will regain access.'}`)) return;
    try {
      await manageUser({ action: 'status', id: target.id, status });
      addToast('success', status === 'Active' ? `${target.name} was activated.` : `${target.name} was archived.`);
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : `Unable to ${verb} this user.`);
    }
  };

  const deleteUserAccount = async (target: any) => {
    if (target.id === user?.id) {
      addToast('error', 'You cannot delete your own account.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ${target.name}? This action cannot be undone.`)) return;
    try {
      await deleteUser(target.id);
      addToast('success', `${target.name} was deleted.`);
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to delete this user.');
    }
  };

  const changeUserPassword = async (target: any) => {
    if (target.id === user?.id) {
      addToast('error', 'You cannot change your own password here.');
      return;
    }
    setPasswordForm({ targetId: target.id, newPassword: '' });
    setPasswordModalOpen(true);
  };

  const submitPasswordChange = async () => {
    if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) {
      addToast('error', 'Password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    try {
      await changeUserPasswordApi(passwordForm.targetId, passwordForm.newPassword);
      addToast('success', 'Password changed successfully.');
      setPasswordModalOpen(false);
      setPasswordForm({ targetId: '', newPassword: '' });
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  const updateUserCredentials = async (target: any) => {
    if (!editForm.name.trim() || !editForm.email.trim()) {
      addToast('error', 'Name and email are required.');
      return;
    }
    setSaving(true);
    try {
      await updateUserCredentialsApi(target.id, {
        email: editForm.email.trim(),
        first_name: editForm.name.trim().split(' ')[0] || '',
        last_name: editForm.name.trim().split(' ').slice(1).join(' ') || '',
        role: editForm.role,
      });
      addToast('success', `${target.name} was updated.`);
      setEditingUserId(null);
      await loadData();
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to update user.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div><h1 className="text-xl font-bold">Users and Roles</h1><p className="text-sm text-[var(--muted-foreground)]">Staff and administrator accounts only — customers are not listed here</p></div>
          <Button onClick={() => setModalOpen(true)}><Plus size={15} /> Add User</Button>
        </div>
        {error && <p role="alert" className="text-sm text-[var(--danger-fg)]">{error}</p>}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5">
          <DataTable
            data={userList as any}
            columns={[
              { key: 'name', label: 'Name', sortable: false, render: (row: any) => {
                const isEditing = editingUserId === row.id;
                if (isEditing) {
                  return (
                    <Input
                      value={editForm.name}
                      onChange={event => setEditForm({ ...editForm, name: event.target.value })}
                      className="w-full rounded border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  );
                }
                return <span className="font-medium">{row.name}</span>;
              } },
              { key: 'email', label: 'Email', sortable: false, render: (row: any) => {
                const isEditing = editingUserId === row.id;
                if (isEditing) {
                  return (
                    <Input
                      type="email"
                      value={editForm.email}
                      onChange={event => setEditForm({ ...editForm, email: event.target.value })}
                      className="w-full rounded border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  );
                }
                return <span className="text-sm text-[var(--muted-foreground)]">{row.email}</span>;
              } },
              { key: 'role', label: 'Role', sortable: false, render: (row: any) => (
                <select
                  value={row.role}
                  disabled={row.id === user?.id}
                  onChange={event => void changeRole(row, event.target.value)}
                  aria-label={`Role for ${row.name}`}
                      className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs disabled:bg-[var(--secondary)]"
                >
                  {roleOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              )},
              { key: 'createdAt', label: 'Created', render: (row: any) => new Date(row.createdAt).toLocaleDateString() },
              { key: 'accountStatus', label: 'Status', render: (row: any) => (
                <Badge variant={row.accountStatus === 'Active' ? 'success' : 'muted'}>{row.accountStatus || 'Active'}</Badge>
              )},
              { key: 'actions', label: 'Actions', sortable: false, render: (row: any) => {
                const isSelf = row.id === user?.id;
                return (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSelf || row.accountStatus !== 'Active'}
                      onClick={() => void changeAccountStatus(row, 'Inactive')}
                      title={isSelf ? 'You cannot archive your own account' : `Archive ${row.name}`}
                      aria-label={`Archive ${row.name}`}
                      className="p-1.5 rounded text-[var(--muted-foreground)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)] disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <Archive size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={isSelf || row.accountStatus === 'Active'}
                      onClick={() => void changeAccountStatus(row, 'Active')}
                      title={isSelf ? 'You cannot change your own account' : `Activate ${row.name}`}
                      aria-label={`Activate ${row.name}`}
                      className="p-1.5 rounded text-[var(--muted-foreground)] transition-colors hover:bg-emerald-50 hover:text-[var(--success-fg)] disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={isSelf || row.accountStatus !== 'Active'}
                      onClick={() => void deleteUserAccount(row)}
                      title={isSelf ? 'You cannot delete your own account' : `Delete ${row.name}`}
                      aria-label={`Delete ${row.name}`}
                      className="p-1.5 rounded text-[var(--muted-foreground)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)] disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <Trash2 size={14} />
                    </button>
                    {(user?.role === 'super_admin' || user?.role === 'beauty_admin') && (
                      <button
                        type="button"
                        disabled={isSelf || row.accountStatus !== 'Active'}
                        onClick={() => void changeUserPassword(row)}
                        title={isSelf ? 'You cannot change your own password' : `Change ${row.name}\u2019s password`}
                        aria-label={`Change ${row.name}\u2019s password`}
                        className="p-1.5 rounded text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)] disabled:opacity-40 disabled:hover:bg-transparent"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                  </div>
                );
              }},
            ]}
          />
        </div>

        {editingUserId && (
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={() => setEditingUserId(null)} className="flex-1">Cancel</Button>
            <Button className="flex-1" loading={saving} onClick={updateUserCredentials}>Save Changes</Button>
          </div>
        )}
        <>
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Invite User">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={form.firstName} onChange={event => setForm(previous => ({ ...previous, firstName: event.target.value }))} autoComplete="given-name" />
              <Input label="Last Name" value={form.lastName} onChange={event => setForm(previous => ({ ...previous, lastName: event.target.value }))} autoComplete="family-name" />
            </div>
            <Input label="Email" type="email" value={form.email} onChange={event => setForm(previous => ({ ...previous, email: event.target.value }))} autoComplete="email" />
            <label className="text-sm font-medium">Role
              <select value={form.role} onChange={event => setForm(previous => ({ ...previous, role: event.target.value }))} className="mt-1.5 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">
                {roleOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <p className="text-xs text-[var(--muted-foreground)]">Supabase Auth will send the account invitation email.</p>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)} className="flex-1">Cancel</Button>
              <Button className="flex-1" loading={saving} onClick={() => void inviteUser()}>Send Invitation</Button>
            </div>
          </div>
        </Modal>

        <Modal open={passwordModalOpen} onClose={() => setPasswordModalOpen(false)} title="Change Password">
          <div className="flex flex-col gap-4">
            <Input
              type="password"
              label="New Password"
              value={passwordForm.newPassword}
              onChange={event => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
              placeholder="Enter new password (8+ characters)"
              className="w-full"
            />
            <div className="flex gap-3 mt-2">
              <Button variant="outline" onClick={() => setPasswordModalOpen(false)} className="flex-1">Cancel</Button>
              <Button className="flex-1" loading={saving} onClick={submitPasswordChange}>Change Password</Button>
            </div>
          </div>
        </Modal>
        <Modal open={passwordModalOpen} onClose={() => setPasswordModalOpen(false)} title="Change Password">
          <div className="flex flex-col gap-4">
            <Input
              type="password"
              label="New Password"
              value={passwordForm.newPassword}
              onChange={event => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
              placeholder="Enter new password (8+ characters)"
              className="w-full"
            />
            <div className="flex gap-3 mt-2">
              <Button variant="outline" onClick={() => setPasswordModalOpen(false)} className="flex-1">Cancel</Button>
              <Button className="flex-1" loading={saving} onClick={submitPasswordChange}>Change Password</Button>
            </div>
          </div>
        </Modal>
        );
        </>

      </div>
    </AdminSidebar>
  );
}

export function AdminSettings() {
  const [tab, setTab] = useState('General');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toasts, add: addToast, remove } = useToast();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  const DEFAULT_SETTINGS: Record<string, string> = {
    store_name: 'P&G Beauty PH',
    store_email: 'store@pgbeauty.com',
    currency: 'PHP',
    timezone: 'Asia/Manila',
    low_stock_threshold: '20',
  };

  useEffect(() => {
    let active = true;
    void supabase.from('store_settings').select('setting_key, setting_value').then(({ data, error }) => {
      if (active) {
        if (error) {
          console.error('Unable to load settings:', error.message);
        }
        const loaded = (data || []).reduce((acc: Record<string, string>, row: any) => {
          acc[row.setting_key] = row.setting_value;
          return acc;
        }, { ...DEFAULT_SETTINGS });
        setSettings(loaded);
        setLoading(false);
      }
    }).then(undefined, () => {
      if (active) {
        setSettings({ ...DEFAULT_SETTINGS });
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, []);

  const saveSettings = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const upserts = Object.entries(settings).map(([key, value]) =>
        supabase.from('store_settings').upsert(
          { setting_key: key, setting_value: value, updated_at: new Date().toISOString() },
          { onConflict: 'setting_key' }
        )
      );
      await Promise.all(upserts);
      addToast('success', 'Settings saved.');
    } catch (cause) {
      addToast('error', cause instanceof Error ? cause.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSidebar>
      <ToastContainer toasts={toasts} onRemove={remove} />
      <div className="flex flex-col gap-6 animate-fade-in">
        <div><h1 className="text-xl font-bold">Settings</h1><p className="text-sm text-[var(--muted-foreground)]">System configuration and preferences</p></div>
        <Tabs tabs={['General', 'Notifications', 'Security', 'Integrations']} active={tab} onChange={setTab} />
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
          {tab === 'General' && (
            <div className="flex flex-col gap-5 max-w-lg">
              <Input
                label="Store Name"
                value={settings.store_name || DEFAULT_SETTINGS.store_name}
                onChange={e => setSettings({ ...settings, store_name: e.target.value })}
              />
              <Input
                label="Store Email"
                type="email"
                value={settings.store_email || DEFAULT_SETTINGS.store_email}
                onChange={e => setSettings({ ...settings, store_email: e.target.value })}
              />
              <Select
                label="Currency"
                value={settings.currency || DEFAULT_SETTINGS.currency}
                onChange={e => setSettings({ ...settings, currency: e.target.value })}
                options={[{ value: 'PHP', label: '₱ Philippine Peso (PHP)' }, { value: 'USD', label: '$ US Dollar (USD)' }]}
              />
              <Select
                label="Time Zone"
                value={settings.timezone || DEFAULT_SETTINGS.timezone}
                onChange={e => setSettings({ ...settings, timezone: e.target.value })}
                options={[{ value: 'Asia/Manila', label: 'Asia/Manila (UTC+8)' }]}
              />
              <Input
                label="Low Stock Threshold"
                type="number"
                value={settings.low_stock_threshold || DEFAULT_SETTINGS.low_stock_threshold}
                onChange={e => setSettings({ ...settings, low_stock_threshold: e.target.value })}
                hint="Alert when product stock falls below this number"
              />
              <Select
                label="Theme"
                value={theme}
                onChange={e => setTheme(e.target.value as 'light' | 'dark' | 'system')}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
              <Button disabled={saving || loading} onClick={() => void saveSettings()} loading={saving}>Save Settings</Button>
            </div>
          )}
          {tab === 'Notifications' && (
            <div className="flex flex-col gap-4 max-w-lg">
              {[
                { label: 'Low stock alerts', desc: 'Get notified when products are running low' },
                { label: 'New order notifications', desc: 'Alert on every new customer order' },
                { label: 'Recommendation refresh', desc: 'Notify when the recommendation ranking refresh completes' },
                { label: 'Weekly sales summary', desc: 'Receive weekly email digest of sales performance' },
              ].map(n => (
                <div key={n.label} className="flex items-center justify-between p-4 border border-[var(--border)] rounded-[var(--radius-lg)]">
                  <div>
                    <div className="text-sm font-medium">{n.label}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">{n.desc}</div>
                  </div>
                  <div className="w-10 h-5 bg-[var(--primary)] rounded-full relative cursor-pointer flex-shrink-0">
                    <div className="w-4 h-4 bg-[var(--card)] rounded-full absolute top-0.5 right-0.5 shadow-sm" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab !== 'General' && tab !== 'Notifications' && (
            <div className="text-center py-12 text-[var(--muted-foreground)] text-sm">
              <Settings size={40} className="mx-auto opacity-20 mb-3" />
              <p>{tab} settings are available in the full implementation.</p>
            </div>
          )}
        </div>
      </div>
    </AdminSidebar>
  );
}

// ─── Admin Login ──────────────────────────────────────────────────────────────
export function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { setError('Please enter email and password.'); return; }
    setLoading(true); setError('');
    try {
      const result = await login(email, password, 'admin');
      if (result.ok) navigate(getFirstAdminRoute(result.user ?? null) ?? '/admin/dashboard');
      else setError(result.error || 'Login failed. Check your admin credentials.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Login failed. Check your admin credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--slate-admin)] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-[var(--card)] rounded-[var(--radius-xl)] shadow-2xl p-8">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-8 h-8 rounded-full bg-[var(--primary)] flex items-center justify-center"><Brain size={16} className="text-white" /></div>
          <div>
            <div className="font-semibold text-sm text-[var(--foreground)]">P&G Beauty</div>
            <div className="text-[10px] text-[var(--muted-foreground)] font-mono">Admin MIS Portal</div>
          </div>
        </div>
        <h1 className="font-display text-2xl mb-1">Admin Sign In</h1>
        <p className="text-sm text-[var(--muted-foreground)] mb-4">Access restricted to authorized staff only.</p>
        {error && (
          <div className="mb-4 px-4 py-3 bg-[var(--danger-bg)] border border-[var(--danger-fg)]/30 rounded-[var(--radius)] text-sm text-[var(--danger-fg)]">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@pgbeauty.com" />
          <Input label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
          <Button type="submit" size="lg" className="w-full mt-2" loading={loading}>Sign In to MIS</Button>
        </form>
      </div>
    </div>
  );
}
