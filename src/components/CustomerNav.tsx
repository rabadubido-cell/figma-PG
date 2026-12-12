import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Heart, User, Search, Menu, X, Bell } from 'lucide-react';
import { useCart } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../context/CatalogContext';
import { ThemeToggle } from './ThemeToggle';
import { fetchSearchSuggestions, type SearchSuggestion } from '../lib/searchSuggestions';
import { safeImage } from '../lib/image';
import { fetchNotifications, markNotificationRead, markAllNotificationsRead, type AppNotification } from '../lib/adminData';
import { supabase } from '../lib/supabase';

export default function CustomerNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const { cartCount } = useCart();
  const { user } = useAuth();
  const { products, loading: catalogLoading } = useCatalog();
  const navigate = useNavigate();

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    setSuggestionsLoading(true);
    fetchSearchSuggestions(5)
      .then(next => { if (active) setSuggestions(next); })
      .catch(() => { if (active) setSuggestions([]); })
      .finally(() => { if (active) setSuggestionsLoading(false); });
    return () => { active = false; };
  }, [searchOpen, user?.id]);

  useEffect(() => {
    if (!user) { setNotifs([]); return; }
    let active = true;
    void fetchNotifications()
      .then(rows => { console.debug('[notifications] customer fetched', rows.length, 'for', user.id); if (active) setNotifs(rows); })
      .catch(err => console.error('[notifications] customer fetch failed:', err));
    const channel = supabase
      .channel('customer-notifications:' + user.id)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => setNotifs(prev => [payload.new as AppNotification, ...prev].slice(0, 50)),
      )
      .subscribe((status) => { console.debug('[notifications] customer realtime', status); });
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
    navigate('/orders');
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

  const searchQuery = searchQ.trim().toLowerCase();

  const matchingProducts = useMemo(() => {
    if (!searchQuery) return [];
    return products
      .filter(product => (product.status ?? 'Active') === 'Active')
      .filter(product => [
        product.name,
        product.brand,
        product.category,
        ...(product.tags || []),
      ].some(value => value.toLowerCase().includes(searchQuery)))
      .slice(0, 8);
  }, [products, searchQuery]);

  const frequentSuggestions = suggestions.filter(suggestion => suggestion.section === 'frequent').slice(0, 5);
  const topSellingSuggestions = suggestions.filter(suggestion => suggestion.section === 'top_selling').slice(0, 5);

  const openSuggestion = (productId: string) => {
    navigate(`/product/${productId}`);
    setSearchOpen(false);
    setSearchQ('');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (catalogLoading) return;
    if (searchQ.trim()) { navigate(`/search?q=${encodeURIComponent(searchQ)}`); setSearchOpen(false); setSearchQ(''); }
  };

  const navLinks = [
    { label: 'Skin Care', href: '/category/skin-care' },
    { label: 'Hair Care', href: '/category/hair-care' },
    { label: 'Personal & Body Care', href: '/category/personal-body-care' },
    { label: 'For You', href: '/for-you' },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 bg-[var(--card)]/95 backdrop-blur-md border-b border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 flex-shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--primary)] font-display text-lg font-bold text-white">
                P
              </div>
              <span className="font-display text-xl text-[var(--foreground)]">P&G Beauty</span>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-6">
              {navLinks.map(l => (
                <Link key={l.href} to={l.href} className="text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors">
                  {l.label}
                </Link>
              ))}
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-1">
              <button aria-label="Search products" title={catalogLoading ? 'Catalog is still loading…' : 'Search products'} disabled={catalogLoading} onClick={() => setSearchOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:opacity-40 disabled:cursor-not-allowed">
                <Search size={18} />
              </button>
              <Link aria-label="Wishlist" to="/wishlist" className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                <Heart size={18} />
              </Link>
              <Link aria-label="Account" to="/account" className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                <User size={18} />
              </Link>
              <Link aria-label={`Shopping bag${cartCount > 0 ? `, ${cartCount} items` : ''}`} to="/cart" className="relative flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                <ShoppingBag size={18} />
                {cartCount > 0 && (
                  <span key={cartCount} className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--primary)] text-white text-[10px] font-bold flex items-center justify-center animate-fade-in">{cartCount}</span>
                )}
              </Link>
              <ThemeToggle />
              {user && (
                <div className="relative">
                  <button aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`} onClick={() => setNotifOpen(o => !o)} className="relative flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                    <Bell size={18} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--primary)] text-white text-[10px] font-bold flex items-center justify-center">{unreadCount > 9 ? '9+' : unreadCount}</span>
                    )}
                  </button>
                  {notifOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                      <div className="absolute right-0 top-12 z-40 w-72 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-xl)] shadow-xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                          <span className="font-semibold text-sm">Notifications</span>
                          <button onClick={markAllRead} disabled={unreadCount === 0} className="text-xs text-[var(--primary)] font-medium hover:underline disabled:opacity-40 disabled:no-underline">Mark all read</button>
                        </div>
                        <div className="max-h-80 overflow-y-auto">
                          {notifs.length === 0 ? (
                            <p className="px-4 py-6 text-center text-xs text-[var(--muted-foreground)]">No notifications yet.</p>
                          ) : notifs.map(n => (
                            <button key={n.notification_id} onClick={() => openNotification(n)} className={`w-full flex items-start gap-3 px-4 py-3 border-b border-[var(--border)] last:border-0 hover:bg-[var(--secondary)] transition-colors text-left ${n.read ? '' : 'bg-[var(--secondary)]/40'}`}>
                              <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0 bg-[var(--primary)]" />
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
              )}
              <button aria-label="Open menu" onClick={() => setMenuOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] md:hidden">
                <Menu size={18} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Search overlay */}
      {searchOpen && (
        <div className="fixed inset-0 z-[110] bg-black/40 backdrop-blur-sm flex items-start justify-center pt-20 px-4">
          <form onSubmit={handleSearch} className="w-full max-w-xl bg-[var(--card)] rounded-[var(--radius-xl)] shadow-2xl p-4 animate-fade-in">
            <div className="flex items-center gap-3">
              <Search size={18} className="text-[var(--muted-foreground)] flex-shrink-0" />
              <input
                autoFocus
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                placeholder="Search products, brands, tags…"
                className="flex-1 text-base outline-none bg-transparent"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="text-[var(--muted-foreground)] hover:text-[var(--foreground)]"><X size={18} /></button>
            </div>
            <div className="mt-3 pt-3 border-t border-[var(--border)] max-h-[56vh] overflow-y-auto">
              {suggestionsLoading && !searchQuery ? (
                <p className="px-2 py-4 text-sm text-[var(--muted-foreground)]">Loading suggestions...</p>
              ) : (
                <div className="space-y-4">
                  {searchQuery ? (
                    matchingProducts.length > 0 ? (
                      <div>
                        <p className="px-2 text-xs font-semibold uppercase tracking-wide text-[var(--foreground)]">Matching Products</p>
                        <p className="px-2 text-xs text-[var(--muted-foreground)]">Matched by name, brand, category, or tag</p>
                        <div className="mt-2 space-y-1">
                          {matchingProducts.map(product => {
                            const matchedTags = (product.tags || []).filter(tag =>
                              tag.includes(searchQuery)
                            );
                            return (
                              <button key={product.id} type="button" onClick={() => openSuggestion(product.id)} className="flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2 text-left transition-colors hover:bg-[var(--secondary)]">
                                <img src={safeImage(product.image, product.name)} alt="" className="h-10 w-10 flex-shrink-0 rounded object-cover" />
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium text-[var(--foreground)]">{product.name}</span>
                                  <span className="block truncate text-xs text-[var(--muted-foreground)]">{product.brand}</span>
                                  {matchedTags.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {matchedTags.map(tag => (
                                        <span key={tag} className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--secondary)] px-2 py-0.5 text-[10px] text-[var(--foreground)]">
                                          {tag}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="px-2 py-4 text-sm text-[var(--muted-foreground)]">No matching products. Press Enter to search all products.</p>
                    )
                  ) : (
                    <>
                      {frequentSuggestions.length > 0 && (
                        <div>
                          <p className="px-2 text-xs font-semibold uppercase tracking-wide text-[var(--foreground)]">Frequently Interacted-With Products</p>
                          <p className="px-2 text-xs text-[var(--muted-foreground)]">Based on your recent activity</p>
                          <div className="mt-2 space-y-1">
                            {frequentSuggestions.map(suggestion => (
                              <button key={`frequent-${suggestion.product_id}`} type="button" onClick={() => openSuggestion(suggestion.product_id)} className="flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2 text-left transition-colors hover:bg-[var(--secondary)]">
                                <img src={safeImage(suggestion.image, suggestion.name)} alt="" className="h-10 w-10 flex-shrink-0 rounded object-cover" />
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium text-[var(--foreground)]">{suggestion.name}</span>
                                  {suggestion.brand_name && <span className="block truncate text-xs text-[var(--muted-foreground)]">{suggestion.brand_name}</span>}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {topSellingSuggestions.length > 0 && (
                        <div>
                          <p className="px-2 text-xs font-semibold uppercase tracking-wide text-[var(--foreground)]">Top-Selling Beauty Products</p>
                          <p className="px-2 text-xs text-[var(--muted-foreground)]">What shoppers are buying most</p>
                          <div className="mt-2 space-y-1">
                            {topSellingSuggestions.map(suggestion => (
                              <button key={`top-${suggestion.product_id}`} type="button" onClick={() => openSuggestion(suggestion.product_id)} className="flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2 text-left transition-colors hover:bg-[var(--secondary)]">
                                <img src={safeImage(suggestion.image, suggestion.name)} alt="" className="h-10 w-10 flex-shrink-0 rounded object-cover" />
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium text-[var(--foreground)]">{suggestion.name}</span>
                                  {suggestion.brand_name && <span className="block truncate text-xs text-[var(--muted-foreground)]">{suggestion.brand_name}</span>}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {frequentSuggestions.length === 0 && topSellingSuggestions.length === 0 && (
                        <p className="px-2 py-4 text-sm text-[var(--muted-foreground)]">No suggestions yet. Press Enter to search all products.</p>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            {searchQ.trim() && (
              <button type="submit" className="mt-3 w-full rounded-[var(--radius)] bg-[var(--primary)] px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">
                Search all products for "{searchQ.trim()}"
              </button>
            )}
          </form>
        </div>
      )}

      {/* Mobile menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-[110] flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="relative w-72 bg-[var(--card)] h-full shadow-2xl flex flex-col p-6 animate-slide-in">
            <button onClick={() => setMenuOpen(false)} className="self-end mb-6 text-[var(--muted-foreground)]"><X size={20} /></button>
            <nav className="flex flex-col gap-1">
              {navLinks.map(l => (
                <Link key={l.href} to={l.href} onClick={() => setMenuOpen(false)} className="px-3 py-3 rounded-[var(--radius)] text-[var(--foreground)] font-medium hover:bg-[var(--secondary)] transition-colors">
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-auto pt-6 border-t border-[var(--border)] flex flex-col gap-2">
              <Link to="/account" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"><User size={16} />My Account</Link>
              <Link to="/orders" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"><ShoppingBag size={16} />Orders</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
