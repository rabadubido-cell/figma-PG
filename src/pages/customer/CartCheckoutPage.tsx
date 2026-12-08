import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ShoppingBag, Check, CreditCard, MapPin, Package } from 'lucide-react';
import { useCart } from '../../context/AppContext';
import { useCatalog } from '../../context/CatalogContext';
import { Button, Input, Select, Stepper, Breadcrumb } from '../../components/ui';
import CustomerNav from '../../components/CustomerNav';
import { useAuth } from '../../context/AuthContext';
import { createOrder, FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, VAT_RATE } from '../../lib/catalog';
import { safeImage } from '../../lib/image';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

const STEPS = ['Shipping', 'Payment', 'Confirmation'];

const peso = (amount: number) => `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function deliveryWindow() {
  const format = (date: Date) => date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  const start = new Date();
  start.setDate(start.getDate() + 2);
  const end = new Date();
  end.setDate(end.getDate() + 5);
  return `${format(start)} – ${format(end)}`;
}

type SavedAddress = {
  id: string;
  label: string;
  name: string;
  line1: string;
  city: string;
  zip: string;
  phone: string;
  isDefault: boolean;
};

type SavedPaymentMethod = {
  id: string;
  type: 'gcash' | 'paymaya' | 'credit' | 'debit';
  label: string;
  detail: string;
  isDefault: boolean;
};

function readStoredAddresses(): SavedAddress[] {
  try {
    const raw = localStorage.getItem('pgbeauty-addresses');
    return raw ? (JSON.parse(raw) as SavedAddress[]) : [];
  } catch {
    return [];
  }
}

function readStoredPaymentMethods(): SavedPaymentMethod[] {
  try {
    const raw = localStorage.getItem('pgbeauty-payment-methods');
    return raw ? (JSON.parse(raw) as SavedPaymentMethod[]) : [];
  } catch {
    return [];
  }
}

export default function CartCheckoutPage() {
  const [view, setView] = useState<'cart' | 'checkout'>('cart');
  const [step, setStep] = useState(0);
  const { cart, clearCart, removeFromCart, updateQty, cartTotal, cartCount } = useCart();
  const { products, loading: catalogLoading } = useCatalog();
  const { user } = useAuth();

  const [shipping, setShipping] = useState({ name: '', email: '', phone: '', address: '', region: '', province: '', city: '', barangay: '', zip: '', country: 'Philippines' });
  const [payment, setPayment] = useState({ card: '', expiry: '', cvv: '', name: '' });
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash_on_delivery'>('card');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderNumber, setOrderNumber] = useState('');

  // Philippine address reference data (loaded from Supabase tables).
  const [regions, setRegions] = useState<{ region_code: string; name: string }[]>([]);
  const [provinces, setProvinces] = useState<{ province_code: string; name: string; region_code: string }[]>([]);
  const [cities, setCities] = useState<{ city_code: string; name: string; zip_code: string }[]>([]);
  const [barangays, setBarangays] = useState<{ barangay_code: string; name: string; zip_code?: string }[]>([]);

  // Saved addresses from customer profile for checkout selection
  type SavedAddress = {
    id: string;
    label: string;
    full_name: string;
    line1: string;
    region: string;
    province: string;
    city: string;
    barangay: string;
    zip: string;
    phone: string;
    is_default: boolean;
  };
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);

  const shippingFee = cartTotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const tax = cartTotal * VAT_RATE;
  const grandTotal = cartTotal + shippingFee + tax;

  useEffect(() => {
    let active = true;
    void supabase
      .from('philippine_regions')
      .select('region_code, name')
      .order('name')
      .then(({ data, fetchError }) => {
        if (!active) return;
        if (fetchError) throw fetchError;
        setRegions((data || []).map((r: any) => ({ region_code: r.region_code, name: r.name })));
      })
      .catch((cause) => {
        if (active) console.error('Unable to load regions:', cause);
      });
    return () => { active = false; };
  }, []);

  // Load saved addresses from customer profile
  useEffect(() => {
    let active = true;
    if (!user) return;
    void supabase
      .from('user_addresses')
      .select('id:address_id, label, full_name, line1, city, zip, phone, is_default, region, province, barangay')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, fetchError }) => {
        if (!active) return;
        if (fetchError) throw fetchError;
        setSavedAddresses((data || []).map((a: any) => ({
          id: a.id,
          label: a.label,
          full_name: a.full_name,
          line1: a.line1,
          city: a.city,
          zip: a.zip,
          phone: a.phone || '',
          region: a.region || '',
          province: a.province || '',
          barangay: a.barangay || '',
          is_default: a.is_default,
        })));
      })
      .catch((cause) => console.error('Unable to load saved addresses:', cause));
    return () => { active = false; };
  }, [user?.id]);

  const handleRegionChange = (value: string) => {
    setShipping((p) => ({ ...p, region: value, province: '', city: '', barangay: '', zip: '' }));
    setProvinces([]);
    setCities([]);
    setBarangays([]);
    if (!value) return;
    void supabase
      .from('philippine_provinces')
      .select('province_code, name, region_code')
      .eq('region_code', value)
      .order('name')
      .then(({ data, fetchError }) => {
        if (fetchError) throw fetchError;
        setProvinces((data || []).map((p: any) => ({ province_code: p.province_code, name: p.name, region_code: p.region_code })));
      })
      .catch((cause) => console.error('Unable to load provinces:', cause));
  };

  const handleProvinceChange = (value: string) => {
    setShipping((p) => ({ ...p, province: value, city: '', barangay: '', zip: '' }));
    setCities([]);
    setBarangays([]);
    if (!value) return;
    void supabase
      .from('philippine_cities_municipalities')
      .select('city_code, name, zip_code')
      .eq('province_code', value)
      .order('name')
      .then(({ data, fetchError }) => {
        if (fetchError) throw fetchError;
        setCities((data || []).map((c: any) => ({ city_code: c.city_code, name: c.name, zip_code: c.zip_code })));
      })
      .catch((cause) => console.error('Unable to load cities:', cause));
  };

  const handleCityChange = (value: string) => {
    const city = cities.find((c) => c.city_code === value);
    setShipping((p) => ({ ...p, city: value, barangay: '', zip: city?.zip_code || '' }));
    setBarangays([]);
    if (!value) return;
    void supabase
      .from('philippine_barangays')
      .select('barangay_code, name, zip_code')
      .eq('city_code', value)
      .order('name')
      .then(({ data, fetchError }) => {
        if (fetchError) throw fetchError;
        setBarangays((data || []).map((b: any) => ({ barangay_code: b.barangay_code, name: b.name, zip_code: b.zip_code })));
      })
      .catch((cause) => console.error('Unable to load barangays:', cause));
  };

  const handleBarangayChange = (value: string) => {
    const barangay = barangays.find((b) => b.barangay_code === value);
    setShipping((p) => ({ ...p, barangay: value, zip: barangay?.zip_code || p.zip }));
  };

  const selectSavedAddress = (address: SavedAddress) => {
    setSelectedAddressId(address.id);
    setShipping((prev) => ({
      ...prev,
      name: address.full_name,
      address: address.line1,
      region: address.region,
      province: address.province,
      city: address.city,
      barangay: address.barangay,
      zip: address.zip,
      phone: address.phone,
    }));
    // Load provinces for the selected region
    if (address.region) {
      void supabase
        .from('philippine_provinces')
        .select('province_code, name, region_code')
        .eq('region_code', address.region)
        .order('name')
        .then(({ data, fetchError }) => {
          if (fetchError) throw fetchError;
          setProvinces((data || []).map((p: any) => ({ province_code: p.province_code, name: p.name, region_code: p.region_code })));
        })
        .catch((cause) => console.error('Unable to load provinces:', cause));
    }
    // Load cities for the selected province
    if (address.province) {
      void supabase
        .from('philippine_cities_municipalities')
        .select('city_code, name, zip_code')
        .eq('province_code', address.province)
        .order('name')
        .then(({ data, fetchError }) => {
          if (fetchError) throw fetchError;
          setCities((data || []).map((c: any) => ({ city_code: c.city_code, name: c.name, zip_code: c.zip_code })));
        })
        .catch((cause) => console.error('Unable to load cities:', cause));
    }
    // Load barangays for the selected city
    if (address.city) {
      void supabase
        .from('philippine_barangays')
        .select('barangay_code, name, zip_code')
        .eq('city_code', address.city)
        .order('name')
        .then(({ data, fetchError }) => {
          if (fetchError) throw fetchError;
          setBarangays((data || []).map((b: any) => ({ barangay_code: b.barangay_code, name: b.name, zip_code: b.zip_code })));
        })
        .catch((cause) => console.error('Unable to load barangays:', cause));
    }
  };

  const selectNewAddress = () => {
    setSelectedAddressId(null);
    setShipping((prev) => ({ ...prev, region: '', province: '', city: '', barangay: '', zip: '' }));
    setProvinces([]);
    setCities([]);
    setBarangays([]);
  };

  // A cart built before a variant expired/was archived still points at the old
  // SKU. Validate every line against the live catalog (which already hides
  // near-expiry and expired variants) and block checkout until it is removed.
  const cartIssues = !catalogLoading && products.length
    ? cart.flatMap(item => {
        const product = products.find(candidate => candidate.id === item.id);
        const option = product?.variantOptions?.find(candidate => candidate.id === item.variantId);
        if (!item.variantId) return [{ key: item.key, message: `${item.name}: choose a variant again.` }];
        if (!product || !option) return [{ key: item.key, message: `${item.name}: this variant is no longer available.` }];
        if (option.expiryStatus === 'Expired' || option.expiryStatus === 'Near Expiry') {
          return [{ key: item.key, message: `${item.name}: ${option.label} is expired or near expiry.` }];
        }
        if (option.stock < item.qty) {
          return [{ key: item.key, message: `${item.name}: only ${option.stock} left in stock.` }];
        }
        return [];
      })
    : [];

  useEffect(() => {
    const savedAddresses = readStoredAddresses();
    const defaultAddress = savedAddresses.find(address => address.isDefault) ?? savedAddresses[0];
    const customerName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : defaultAddress?.name || '';

    setShipping(prev => ({
      ...prev,
      name: customerName || prev.name || '',
      email: user?.email || prev.email || '',
      phone: user?.phone || defaultAddress?.phone || prev.phone || '',
      address: defaultAddress?.line1 || prev.address || '',
      city: defaultAddress?.city || prev.city || '',
      zip: defaultAddress?.zip || prev.zip || '',
      country: prev.country || 'Philippines',
    }));

    const savedMethods = readStoredPaymentMethods();
    const defaultMethod = savedMethods.find(method => method.isDefault) ?? savedMethods[0];
    if (defaultMethod) {
      const checkoutType: 'card' | 'cash_on_delivery' = defaultMethod.type === 'credit' || defaultMethod.type === 'debit' ? 'card' : 'cash_on_delivery';
      setPaymentMethod(checkoutType);
      setPayment(prev => ({
        ...prev,
        name: customerName || prev.name || '',
      }));
    }
  }, [user?.id, user?.email, user?.phone, user?.firstName, user?.lastName]);

  const placeOrder = async () => {
    if (!user || cart.length === 0) return;
    if (cartIssues.length > 0) {
      setError('Remove or fix the flagged cart items before placing the order.');
      return;
    }
    if (!shipping.name || !shipping.email || !shipping.address || !shipping.region || !shipping.province || !shipping.city || !shipping.barangay || !shipping.zip) {
      setError('Complete your shipping information before continuing.');
      return;
    }
    if (paymentMethod === 'card' && (!payment.name || !payment.card || !payment.expiry || !payment.cvv)) {
      setError('Complete the card details before placing the order.');
      return;
    }
    setSubmitting(true); setError('');
    try {
      const selectedAddress = savedAddresses.find(a => a.id === selectedAddressId);
      const order = await createOrder({
        customerId: user.id,
        items: cart.map(item => ({ productId: item.id, quantity: item.qty, unitPrice: item.price, variant: item.variantId })),
        shipping: {
          name: selectedAddress?.full_name || shipping.name,
          email: shipping.email,
          phone: selectedAddress?.phone || shipping.phone,
          address: selectedAddress
            ? `${selectedAddress.line1}, ${selectedAddress.barangay}, ${selectedAddress.city}, ${selectedAddress.province}, ${selectedAddress.region}`
            : `${shipping.address}, ${shipping.barangay}, ${shipping.city}, ${shipping.province}, ${shipping.region}`,
          city: selectedAddress?.city || shipping.city,
          zip: selectedAddress?.zip || shipping.zip,
          country: shipping.country,
        },
        paymentMethod,
      });
      // The order went through: empty the cart (place_order also clears the
      // server-side cart rows for this customer).
      clearCart();
      setOrderNumber(order.order_number || order.order_no || 'N/A');
      setStep(2);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (view === 'cart') return (
    <div className="min-h-screen bg-[var(--background)]">
      <CustomerNav />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Cart' }]} />
        <h1 className="font-display text-3xl mt-4 mb-8">Shopping Cart</h1>
        {cartIssues.length > 0 && (
          <div className="mb-6 rounded-[var(--radius-lg)] border border-[var(--warning-fg)]/30 bg-[var(--warning-bg)] p-4">
            <p className="text-sm font-semibold text-[var(--warning-fg)] mb-2">Some items can't be checked out</p>
            <ul className="flex flex-col gap-2">
              {cartIssues.map(issue => (
                <li key={issue.key} className="flex items-center justify-between gap-3 text-xs text-[var(--warning-fg)]">
                  <span>{issue.message}</span>
                  <button onClick={() => removeFromCart(issue.key)} className="font-semibold underline flex-shrink-0">Remove</button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {cart.length === 0 ? (
          <div className="text-center py-20">
            <ShoppingBag size={56} className="mx-auto text-[var(--muted-foreground)] opacity-30 mb-4" />
            <h2 className="font-semibold text-lg mb-2">Your cart is empty</h2>
            <p className="text-[var(--muted-foreground)] text-sm mb-6">Add some products to get started.</p>
            <Link to="/"><Button>Continue Shopping</Button></Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 flex flex-col gap-3">
              {cart.map(item => (
                <div key={item.key} className="flex items-center gap-4 bg-[var(--card)] p-4 rounded-[var(--radius-xl)] border border-[var(--border)]">
                  <img src={safeImage(item.image, item.name)} alt={item.name} className="w-20 h-20 object-cover rounded-[var(--radius-lg)] bg-[var(--secondary)] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-[var(--muted-foreground)] mb-0.5">{item.brand}</div>
                    <div className="text-sm font-semibold line-clamp-2">{item.name}</div>
                    {item.variantLabel && <div className="text-xs text-[var(--muted-foreground)] mt-0.5">{item.variantLabel}</div>}
                    <div className="flex items-center justify-between mt-3">
                      <div className="flex items-center border border-[var(--border)] rounded-[var(--radius)] overflow-hidden">
                        <button onClick={() => updateQty(item.key, item.qty - 1)} className="w-7 h-7 flex items-center justify-center hover:bg-[var(--secondary)] text-sm font-medium">−</button>
                        <span className="w-8 text-center text-sm">{item.qty}</span>
                        <button onClick={() => updateQty(item.key, item.qty + 1)} className="w-7 h-7 flex items-center justify-center hover:bg-[var(--secondary)] text-sm font-medium">+</button>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold">{peso(item.price * item.qty)}</span>
                        <button onClick={() => removeFromCart(item.key)} className="text-[var(--muted-foreground)] hover:text-red-500 transition-colors"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-5 h-fit sticky top-24">
              <h2 className="font-semibold mb-4">Order Summary</h2>
              <div className="flex flex-col gap-2 text-sm mb-4">
                <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">Subtotal ({cartCount} items)</span><span>{peso(cartTotal)}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">Shipping</span><span className="text-[var(--success-fg)]">{shippingFee === 0 ? 'Free' : peso(shippingFee)}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">VAT (12%)</span><span>{peso(tax)}</span></div>
              </div>
              <div className="border-t border-[var(--border)] pt-3 mb-4">
                <div className="flex justify-between font-bold text-base"><span>Total</span><span>{peso(grandTotal)}</span></div>
              </div>
              {shippingFee > 0 && <p className="text-xs text-[var(--muted-foreground)] mb-3">Add {peso(FREE_SHIPPING_THRESHOLD - cartTotal)} more for free shipping!</p>}
              <Button className="w-full" size="lg" disabled={submitting || cartIssues.length > 0} onClick={() => setView('checkout')}>{submitting ? 'Proceeding...' : 'Proceed to Checkout'}</Button>
              <div className="mt-3 flex items-center justify-center gap-2 text-xs text-[var(--muted-foreground)]">
                <CreditCard size={12} /> Secure checkout
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // Checkout flow
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <CustomerNav />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="font-display text-3xl mb-8">Checkout</h1>
        <Stepper steps={STEPS} current={step} />
        {error && <div className="mt-4 px-4 py-3 bg-[var(--danger-bg)] border border-[var(--danger-fg)]/30 rounded-[var(--radius)] text-sm text-[var(--danger-fg)]">{error}</div>}

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            {step === 0 && (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
                <h2 className="font-semibold mb-4 flex items-center gap-2"><MapPin size={16} className="text-[var(--primary)]" /> Shipping Information</h2>
                {savedAddresses.length > 0 ? (
                  <div className="mb-4 p-4 bg-[var(--secondary)] rounded-[var(--radius-lg)] border border-[var(--border)]">
                    <h3 className="font-semibold mb-3">Select a saved address</h3>
                    <div className="flex flex-col gap-2">
                      {savedAddresses.map(addr => (
                        <button
                          key={addr.id}
                          onClick={() => selectSavedAddress(addr)}
                          className={`flex items-center gap-3 px-4 py-3 rounded-[var(--radius)] border transition-colors ${
                            selectedAddressId === addr.id
                              ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                              : 'border-[var(--border)] hover:bg-[var(--secondary)]'
                          }`}
                        >
                          <div className="flex-1">
                            <div className="font-medium text-[var(--foreground)]">{addr.label}</div>
                            <div className="text-sm text-[var(--muted-foreground)]">
                              {addr.full_name} · {addr.line1}, {addr.barangay}, {addr.city}, {addr.province}, {addr.region}
                            </div>
                            <div className="text-xs text-[var(--muted-foreground)] mt-1">{addr.zip} · {addr.phone}</div>
                          </div>
                          <div className="w-5 h-5 rounded-full border-2 flex-shrink-0 ${
                            selectedAddressId === addr.id
                              ? 'border-[var(--primary)] bg-[var(--primary)]'
                              : 'border-[var(--border)] bg-[var(--card)]'
                          }" />
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)] mt-2">
                      The selected address will be used for this order.
                    </p>
                  </div>
                ) : (
                  <div className="mb-4 p-4 bg-[var(--secondary)] rounded-[var(--radius-lg)] border border-[var(--border)]">
                    <p className="text-sm text-[var(--muted-foreground)]">
                      No saved addresses found. Please add one in your account first, then return to checkout.
                    </p>
                  </div>
                )}
                <Button className="mt-6 w-full" onClick={() => setStep(1)} disabled={!selectedAddressId}>Continue to Payment</Button>
              </div>
            )}

            {step === 1 && (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-6">
                <h2 className="font-semibold mb-4 flex items-center gap-2"><CreditCard size={16} className="text-[var(--primary)]" /> Payment Details</h2>
                <div className="flex gap-2 mb-4">
                  <button type="button" onClick={() => setPaymentMethod('card')} className={`flex-1 border rounded-[var(--radius)] px-3 py-2 text-sm ${paymentMethod === 'card' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-[var(--border)]'}`}>Card payment</button>
                  <button type="button" onClick={() => setPaymentMethod('cash_on_delivery')} className={`flex-1 border rounded-[var(--radius)] px-3 py-2 text-sm ${paymentMethod === 'cash_on_delivery' ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-[var(--border)]'}`}>Cash on delivery</button>
                </div>
                <div className="flex flex-col gap-4">
                  {paymentMethod === 'card' && <>
                    <p className="text-xs text-[var(--muted-foreground)]">Card details are sent to the payment provider and are never stored in P&G Beauty.</p>
                    <Input label="Cardholder Name" placeholder="Maria Santos" value={payment.name} onChange={e => setPayment(p => ({ ...p, name: e.target.value }))} />
                    <Input label="Card Number" placeholder="1234 5678 9012 3456" value={payment.card} onChange={e => setPayment(p => ({ ...p, card: e.target.value }))} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input label="Expiry" placeholder="MM / YY" value={payment.expiry} onChange={e => setPayment(p => ({ ...p, expiry: e.target.value }))} />
                      <Input label="CVV" placeholder="123" value={payment.cvv} onChange={e => setPayment(p => ({ ...p, cvv: e.target.value }))} />
                    </div>
                  </>}
                  <div className="flex gap-3">
                    <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
                    <Button className="flex-1" onClick={placeOrder} disabled={submitting || cartIssues.length > 0}>{submitting ? 'Placing Order...' : 'Place Order'}</Button>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-[var(--success-bg)] flex items-center justify-center mx-auto mb-4">
                  <Check size={32} className="text-[var(--success-fg)]" />
                </div>
                <h2 className="font-display text-2xl mb-2">Order Confirmed!</h2>
                <p className="text-[var(--muted-foreground)] text-sm mb-1">Order #{orderNumber}</p>
                <p className="text-[var(--muted-foreground)] text-sm mb-6">A confirmation email has been sent to {shipping.email || 'your email'}.</p>
                <div className="bg-[var(--secondary)] rounded-[var(--radius-lg)] p-4 mb-6 text-left">
                  <div className="flex items-center gap-2 text-sm font-medium mb-2"><Package size={14} className="text-[var(--primary)]" /> Estimated Delivery</div>
                  <p className="text-sm text-[var(--muted-foreground)]">{deliveryWindow()}</p>
                  <p className="text-xs text-[var(--muted-foreground)] mt-1">Shipping to {shipping.address || 'your address'}</p>
                </div>
                <div className="flex gap-3">
                  <Link to="/orders" className="flex-1"><Button variant="outline" className="w-full">Track Order</Button></Link>
                  <Link to="/" className="flex-1"><Button className="w-full">Continue Shopping</Button></Link>
                </div>
              </div>
            )}
          </div>

          {/* Order summary */}
          <div className="lg:col-span-2">
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] p-4">
              <h3 className="font-semibold text-sm mb-3">Order Summary</h3>
              <div className="flex flex-col gap-2 mb-3">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center gap-2 text-xs">
                    <img src={safeImage(item.image, item.name)} alt="" className="w-8 h-8 object-cover rounded bg-[var(--secondary)] flex-shrink-0" />
                    <span className="flex-1 truncate">{item.name}</span>
                    <span className="font-medium flex-shrink-0">{peso(item.price * item.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-[var(--border)] pt-3 text-sm">
                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">Subtotal</span><span>{peso(cartTotal)}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">Shipping</span><span className="text-[var(--success-fg)]">{shippingFee === 0 ? 'Free' : peso(shippingFee)}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--muted-foreground)]">VAT (12%)</span><span>{peso(tax)}</span></div>
                </div>
                <div className="flex justify-between font-bold mt-3 pt-3 border-t border-[var(--border)]"><span>Total</span><span>{peso(grandTotal)}</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
