import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingBag, 
  Users, 
  Settings, 
  LogOut, 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  Download, 
  CheckCircle, 
  AlertTriangle, 
  Eye, 
  RotateCcw, 
  X, 
  Save, 
  ExternalLink,
  Shield,
  FileText,
  Clock,
  ArrowUpRight,
  Palette,
  Printer
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { Product } from '../../types/product';
import { FulfilmentStatus, Order, PaymentStatus } from '../../types/order';
import { BulkEnquiry, EnquiryStatus } from '../../types/enquiry';
import { SiteSettings } from '../../types/settings';
import { getDiscountInfo, computeFixedPrice, computeSellingPrice } from '../../utils/pricing';

export const AdminDashboardPage: React.FC = () => {
  const { 
    products, 
    categories, 
    orders, 
    enquiries, 
    settings, 
    refreshOrders,
    refreshEnquiries,
    refreshProducts,
    saveProduct, 
    deleteProduct, 
    updateOrderStatus, 
    updateEnquiryStatus, 
    saveSettings, 
    resetSeedData 
  } = useStore();

  const { adminUser, logout } = useAdminAuth();

  useEffect(() => {
    // When authorized admin mounts the dashboard, fetch privileged records
    refreshOrders();
    refreshEnquiries();
    refreshProducts();
  }, [refreshOrders, refreshEnquiries, refreshProducts]);

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders' | 'enquiries' | 'settings'>('overview');

  // Product modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [discountInput, setDiscountInput] = useState<string>('');
  const [newSpecKey, setNewSpecKey] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [newVariantPriceAdj, setNewVariantPriceAdj] = useState<number>(0);
  const [newVariantImage, setNewVariantImage] = useState('');

  // Order detail modal state
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // Enquiry detail modal state
  const [viewingEnquiry, setViewingEnquiry] = useState<BulkEnquiry | null>(null);

  // Search & Filters state
  const [productSearch, setProductSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<string>('all');

  // Toast / feedback message
  const [toastMsg, setToastMsg] = useState('');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // ==========================================
  // EXPORT TO CSV HELPERS
  // ==========================================
  const exportOrdersCSV = () => {
    const headers = ['Order Number', 'Date', 'Customer Name', 'Phone', 'Email', 'City', 'State', 'Items & Selected Variants', 'Total (INR)', 'Payment Status', 'Fulfilment Status', 'Items Count'];
    const rows = orders.map((o) => [
      o.order_number,
      new Date(o.created_at).toLocaleDateString(),
      `"${o.customer.name}"`,
      o.customer.phone,
      o.customer.email,
      `"${o.shipping_address.city}"`,
      `"${o.shipping_address.state}"`,
      `"${o.items
        .map(
          (it) =>
            `${it.product.name}${it.selected_variant ? ` (${it.selected_variant.variant_name}: ${it.selected_variant.option_label})` : ''} x${it.quantity}`
        )
        .join(' | ')
        .replace(/"/g, '""')}"`,
      o.total,
      o.payment_status,
      o.fulfilment_status,
      o.items.length,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GE_Industries_Orders_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Orders exported to CSV successfully.');
  };

  const exportEnquiriesCSV = () => {
    const headers = ['Date', 'Full Name', 'Company', 'Phone', 'Email', 'City', 'State', 'Type', 'Quantity', 'Status', 'Message'];
    const rows = enquiries.map((e) => [
      new Date(e.created_at).toLocaleDateString(),
      `"${e.full_name}"`,
      `"${e.company_name || 'N/A'}"`,
      e.phone,
      e.email,
      `"${e.city}"`,
      `"${e.state}"`,
      `"${e.requirement_type}"`,
      `"${e.estimated_quantity}"`,
      e.status,
      `"${e.message.replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GE_Industries_Enquiries_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Enquiries exported to CSV successfully.');
  };

  // ==========================================
  // METRICS CALCULATIONS
  // ==========================================
  const totalRevenue = orders.reduce((sum, o) => sum + (o.payment_status === 'paid' ? o.total : 0), 0);
  const pendingOrdersCount = orders.filter((o) => o.fulfilment_status === 'processing' || o.fulfilment_status === 'unfulfilled').length;
  const newEnquiriesCount = enquiries.filter((e) => e.status === 'new').length;
  const demoProductsCount = products.filter((p) => p.is_demo).length;

  // ==========================================
  // PRODUCT EDIT / CREATE HANDLERS
  // ==========================================
  const handleOpenCreateProduct = () => {
    setDiscountInput('');
    setNewSpecKey('');
    setNewSpecValue('');
    setNewVariantLabel('');
    setNewVariantPriceAdj(0);
    setNewVariantImage('');
    setEditingProduct({
      id: '',
      name: '',
      slug: '',
      sku: '',
      model: '',
      category_id: categories[0]?.id || 'cat-treadmills',
      price: 0,
      sale_price: undefined,
      short_description: '',
      description: '',
      images: ['/images/products/dojo-manual-treadmill-white.jpg'],
      specifications: {
        'Type': '',
        'Frame': '',
      },
      variants: [],
      stock_quantity: 10,
      availability: 'in_stock',
      warranty: '1 Year Structural Warranty',
      is_demo: false, // new products can be marked real/approved
      is_published: true,
      created_at: '',
      updated_at: '',
    });
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    const { discountPercent } = getDiscountInfo(prod.price, prod.sale_price);
    setDiscountInput(discountPercent > 0 ? String(discountPercent) : '');
    setNewSpecKey('');
    setNewSpecValue('');
    setNewVariantLabel('');
    setNewVariantPriceAdj(0);
    setNewVariantImage('');
    setEditingProduct({
      ...prod,
      images: [...prod.images],
      specifications: { ...prod.specifications },
      variants: prod.variants ? prod.variants.map((v) => ({ ...v, options: v.options.map((o) => ({ ...o })) })) : [],
    });
    setIsProductModalOpen(true);
  };

  const handleSellingPriceChange = (rawValue: string) => {
    if (!editingProduct) return;
    const newSelling = rawValue === '' ? 0 : Math.max(0, Number(rawValue));
    const currentFixed = editingProduct.sale_price;
    const pct = Number(discountInput);

    if (currentFixed && currentFixed > newSelling) {
      const nextPct = Math.round(((currentFixed - newSelling) / currentFixed) * 100);
      setDiscountInput(nextPct > 0 ? String(nextPct) : '');
      setEditingProduct({ ...editingProduct, price: newSelling });
      return;
    }

    if (!currentFixed && pct > 0 && pct < 100 && newSelling > 0) {
      const nextFixed = computeFixedPrice(newSelling, pct);
      setEditingProduct({ ...editingProduct, price: newSelling, sale_price: nextFixed });
      return;
    }

    setDiscountInput('');
    setEditingProduct({ ...editingProduct, price: newSelling });
  };

  const handleFixedPriceChange = (rawValue: string) => {
    if (!editingProduct) return;
    const newFixed = rawValue === '' ? undefined : Math.max(0, Number(rawValue));
    const pct = Number(discountInput);

    if (newFixed && editingProduct.price > 0 && newFixed > editingProduct.price) {
      const nextPct = Math.round(((newFixed - editingProduct.price) / newFixed) * 100);
      setDiscountInput(nextPct > 0 ? String(nextPct) : '');
      setEditingProduct({ ...editingProduct, sale_price: newFixed });
      return;
    }

    if (newFixed && newFixed > 0 && (!editingProduct.price || editingProduct.price === 0) && pct > 0 && pct < 100) {
      const nextSelling = computeSellingPrice(newFixed, pct);
      setEditingProduct({ ...editingProduct, price: nextSelling, sale_price: newFixed });
      return;
    }

    setDiscountInput('');
    setEditingProduct({ ...editingProduct, sale_price: newFixed && newFixed > 0 ? newFixed : undefined });
  };

  const handleDiscountPercentChange = (rawValue: string) => {
    if (!editingProduct) return;
    if (rawValue === '') {
      setDiscountInput('');
      return;
    }

    const clamped = Math.max(0, Math.min(99, Math.round(Number(rawValue))));
    setDiscountInput(String(clamped));

    if (clamped === 0) {
      setEditingProduct({ ...editingProduct, sale_price: undefined });
      return;
    }

    if (editingProduct.sale_price && editingProduct.sale_price > 0) {
      const nextSelling = computeSellingPrice(editingProduct.sale_price, clamped);
      setEditingProduct({ ...editingProduct, price: nextSelling });
    } else if (editingProduct.price > 0) {
      const nextFixed = computeFixedPrice(editingProduct.price, clamped);
      setEditingProduct({ ...editingProduct, sale_price: nextFixed });
    }
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    if (!editingProduct.name.trim()) {
      alert('Product name is required.');
      return;
    }

    const slug = editingProduct.slug || editingProduct.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const toSave: Product = {
      ...editingProduct,
      slug,
      sku: editingProduct.sku || `GE-MOD-${Date.now().toString().slice(-4)}`,
    };

    await saveProduct(toSave);
    setIsProductModalOpen(false);
    setEditingProduct(null);
    triggerToast(`Product "${toSave.name}" saved successfully.`);
  };

  const handleDeleteProductConfirm = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete "${name}" from the catalogue?`)) {
      await deleteProduct(id);
      triggerToast(`Product "${name}" deleted.`);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E1726] text-white flex flex-col">
      {/* Top Admin Header Bar */}
      <header className="bg-[#121E36] border-b border-brand-royal/30 px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <img src="/brand/logo.png" alt="GE Industries" className="h-8 w-auto" />
            <div>
              <span className="font-display font-black text-base text-white uppercase tracking-wider block">
                GE INDUSTRIES
              </span>
              <span className="text-[9px] font-mono font-bold text-brand-accent uppercase tracking-widest block">
                Factory Admin Panel
              </span>
            </div>
          </Link>
          <span className="hidden sm:inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
            DEMO MODE ACTIVE
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            target="_blank"
            className="hidden md:inline-flex items-center gap-1 text-xs text-steel-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 border border-white/10"
          >
            <span>View Live Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <div className="text-right hidden sm:block">
            <p className="text-xs font-semibold text-white">{adminUser?.email}</p>
            <p className="text-[10px] text-brand-accent uppercase font-mono tracking-wider">{adminUser?.role || 'Admin'} Clearance</p>
          </div>

          <button
            onClick={logout}
            className="p-2 text-steel-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"
            title="Log out of Admin Portal"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Admin Content Layout */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Sidebar Nav */}
        <aside className="w-full md:w-64 bg-[#101B30] border-r border-brand-royal/20 p-4 flex-shrink-0 space-y-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all text-left ${
              activeTab === 'overview'
                ? 'bg-brand-royal text-white shadow-md'
                : 'text-steel-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 text-brand-accent" />
            <span>Overview & Metrics</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all text-left ${
              activeTab === 'products'
                ? 'bg-brand-royal text-white shadow-md'
                : 'text-steel-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Package className="w-4 h-4 text-brand-accent" />
              <span>Products Catalog</span>
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white">
              {products.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all text-left ${
              activeTab === 'orders'
                ? 'bg-brand-royal text-white shadow-md'
                : 'text-steel-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <ShoppingBag className="w-4 h-4 text-brand-accent" />
              <span>Orders Management</span>
            </span>
            {pendingOrdersCount > 0 && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500 text-brand-dark">
                {pendingOrdersCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('enquiries')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all text-left ${
              activeTab === 'enquiries'
                ? 'bg-brand-royal text-white shadow-md'
                : 'text-steel-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Users className="w-4 h-4 text-brand-accent" />
              <span>Commercial Enquiries</span>
            </span>
            {newEnquiriesCount > 0 && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                {newEnquiriesCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all text-left ${
              activeTab === 'settings'
                ? 'bg-brand-royal text-white shadow-md'
                : 'text-steel-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 text-brand-accent" />
            <span>Site Content & CMS</span>
          </button>

          <div className="pt-6 mt-6 border-t border-white/10 space-y-2">
            <button
              onClick={async () => {
                if (window.confirm('Reset all demo products, initial orders, enquiries, and factory settings to default demo state?')) {
                  await resetSeedData();
                  triggerToast('Store reset to initial demo seeds.');
                }
              }}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/10 rounded-xl transition-colors border border-amber-500/30 text-left"
            >
              <RotateCcw className="w-4 h-4 flex-shrink-0" />
              <span>Reset Demo Seed Data</span>
            </button>
          </div>
        </aside>

        {/* Content Pane */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {/* Toast Alert */}
          {toastMsg && (
            <div className="mb-6 p-4 bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 rounded-2xl flex items-center gap-2 text-xs font-medium shadow-lg animate-fadeIn">
              <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 1: OVERVIEW & METRICS                                             */}
          {/* ===================================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div>
                <h1 className="text-2xl font-display font-black uppercase tracking-wider">
                  Factory Operations Overview
                </h1>
                <p className="text-xs text-steel-400 mt-1">
                  Key metrics, active demo orders, and commercial fitness requests for GE Industries.
                </p>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-[#14233D] border border-brand-royal/30">
                  <span className="text-[10px] font-mono font-bold uppercase text-steel-400">
                    Simulated Revenue
                  </span>
                  <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                    ₹{totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </p>
                  <span className="text-[10px] text-steel-400 mt-1 block">From verified demo checkouts</span>
                </div>

                <div className="p-5 rounded-2xl bg-[#14233D] border border-brand-royal/30">
                  <span className="text-[10px] font-mono font-bold uppercase text-steel-400">
                    Total Orders
                  </span>
                  <p className="text-2xl font-bold font-mono text-white mt-1">
                    {orders.length}
                  </p>
                  <span className="text-[10px] text-amber-300 mt-1 block">
                    {pendingOrdersCount} pending fulfillment
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-[#14233D] border border-brand-royal/30">
                  <span className="text-[10px] font-mono font-bold uppercase text-steel-400">
                    Commercial Enquiries
                  </span>
                  <p className="text-2xl font-bold font-mono text-brand-accent mt-1">
                    {enquiries.length}
                  </p>
                  <span className="text-[10px] text-emerald-300 mt-1 block">
                    {newEnquiriesCount} new unread submissions
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-[#14233D] border border-brand-royal/30">
                  <span className="text-[10px] font-mono font-bold uppercase text-steel-400">
                    Catalogue Equipment
                  </span>
                  <p className="text-2xl font-bold font-mono text-white mt-1">
                    {products.length}
                  </p>
                  <span className="text-[10px] text-amber-400 mt-1 block">
                    {demoProductsCount} demo concepts active
                  </span>
                </div>
              </div>

              {/* Recent Orders Snapshot */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    Recent Customer Orders
                  </h3>
                  <button
                    onClick={() => setActiveTab('orders')}
                    className="text-xs text-brand-accent hover:underline font-semibold"
                  >
                    View All Orders →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-steel-400 uppercase font-mono border-b border-white/10">
                      <tr>
                        <th className="pb-3">Order Number</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Location</th>
                        <th className="pb-3 text-right">Amount</th>
                        <th className="pb-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-medium">
                      {orders.slice(0, 5).map((ord) => (
                        <tr key={ord.id} className="hover:bg-white/5 cursor-pointer" onClick={() => { setViewingOrder(ord); setActiveTab('orders'); }}>
                          <td className="py-3 font-mono text-brand-accent font-bold">{ord.order_number}</td>
                          <td className="py-3">
                            <span className="font-semibold text-white">{ord.customer.name}</span>
                            <div className="text-[10px] text-steel-400 mt-0.5 line-clamp-1">
                              {ord.items.map((it) => `${it.product.name}${it.selected_variant ? ` (${it.selected_variant.option_label})` : ''} ×${it.quantity}`).join(', ')}
                            </div>
                          </td>
                          <td className="py-3 text-steel-300">{ord.shipping_address.city}, {ord.shipping_address.state}</td>
                          <td className="py-3 text-right font-mono font-bold">₹{ord.total.toLocaleString('en-IN')}</td>
                          <td className="py-3 text-center">
                            <span className="px-2 py-0.5 rounded text-[10px] uppercase font-mono font-bold bg-brand-royal text-white">
                              {ord.fulfilment_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Commercial Enquiries Snapshot */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    Recent Bulk & Commercial Inquiries
                  </h3>
                  <button
                    onClick={() => setActiveTab('enquiries')}
                    className="text-xs text-brand-accent hover:underline font-semibold"
                  >
                    Manage Enquiries →
                  </button>
                </div>

                <div className="space-y-3">
                  {enquiries.slice(0, 3).map((enq) => (
                    <div
                      key={enq.id}
                      onClick={() => { setViewingEnquiry(enq); setActiveTab('enquiries'); }}
                      className="p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 cursor-pointer transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm">{enq.full_name}</span>
                          {enq.company_name && (
                            <span className="text-xs text-steel-400">({enq.company_name})</span>
                          )}
                          <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-brand-royal/40 text-brand-accent font-mono">
                            {enq.requirement_type}
                          </span>
                        </div>
                        <p className="text-xs text-steel-300 line-clamp-1 mt-1">
                          {enq.message}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-steel-400">
                        {enq.city}, {enq.state}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 2: PRODUCTS CATALOG MANAGER                                       */}
          {/* ===================================================================== */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-display font-black uppercase tracking-wider">
                    Gym Equipment Catalogue
                  </h1>
                  <p className="text-xs text-steel-400 mt-0.5">
                    Manage specifications, pricing, stock quantities, and replace demo content with real manufacturing specs.
                  </p>
                </div>

                <button
                  onClick={handleOpenCreateProduct}
                  className="px-4 py-2.5 bg-brand-royal hover:bg-brand-accent text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-colors shadow-md flex items-center gap-2 self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Manufactured Model</span>
                </button>
              </div>

              {/* Search bar */}
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-steel-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search products by model or name..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-[#14233D] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                />
              </div>

              {/* Products Table */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-steel-400 uppercase font-mono border-b border-white/10 bg-white/5">
                      <tr>
                        <th className="py-3.5 px-4">Model &amp; Name</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Pricing &amp; Offer (Incl. GST &amp; Freight)</th>
                        <th className="py-3.5 px-4">Stock</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-medium">
                      {products
                        .filter((p) =>
                          p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
                          p.model.toLowerCase().includes(productSearch.toLowerCase())
                        )
                        .map((product) => {
                          const catName = categories.find((c) => c.id === product.category_id)?.name || 'General';
                          const discount = getDiscountInfo(product.price, product.sale_price);
                          return (
                            <tr key={product.id} className="hover:bg-white/5">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={product.images[0]}
                                    alt={product.name}
                                    className="w-10 h-10 object-contain rounded bg-white p-1"
                                  />
                                  <div>
                                    <p className="font-bold text-white">{product.name}</p>
                                    <p className="text-[11px] font-mono text-steel-400">
                                      Model: {product.model} • SKU: {product.sku}
                                    </p>
                                    {product.variants && product.variants.length > 0 && product.variants[0].options.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        {product.variants[0].options.map((opt) => (
                                          <span
                                            key={opt.value}
                                            className="px-1.5 py-0.5 rounded bg-brand-royal/30 text-sky-200 border border-brand-accent/30 text-[10px] font-mono"
                                          >
                                            {product.variants![0].name}: {opt.label}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-steel-300">{catName}</td>
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap items-baseline gap-2 font-mono">
                                  <span className={`font-bold ${discount.hasDiscount ? 'text-emerald-400' : 'text-white'}`}>
                                    ₹{product.price.toLocaleString('en-IN')}
                                  </span>
                                  {discount.hasDiscount && discount.fixedPrice && (
                                    <>
                                      <span className="text-[11px] text-steel-400/80 line-through">
                                        ₹{discount.fixedPrice.toLocaleString('en-IN')}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[10px] font-bold">
                                        {discount.discountPercent}% OFF
                                      </span>
                                    </>
                                  )}
                                </div>
                                <span className="text-[10px] text-steel-400 block mt-0.5">Incl. of GST &amp; Freight</span>
                              </td>
                              <td className="py-3 px-4 font-mono">{product.stock_quantity} units</td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5">
                                  {product.is_demo ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                      DEMO
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                      APPROVED
                                    </span>
                                  )}
                                  {product.is_published ? (
                                    <span className="text-[10px] text-steel-400">Published</span>
                                  ) : (
                                    <span className="text-[10px] text-red-400 font-bold">Draft</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleOpenEditProduct(product)}
                                    className="p-1.5 rounded-lg text-steel-300 hover:text-white hover:bg-white/10 transition-colors"
                                    title="Edit specifications and pricing"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteProductConfirm(product.id, product.name)}
                                    className="p-1.5 rounded-lg text-steel-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                    title="Delete product"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 3: ORDERS MANAGEMENT                                              */}
          {/* ===================================================================== */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-display font-black uppercase tracking-wider">
                    Factory Orders Ledger
                  </h1>
                  <p className="text-xs text-steel-400 mt-0.5">
                    Track incoming equipment orders, update fulfillment and road freight dispatch statuses.
                  </p>
                </div>

                <button
                  onClick={exportOrdersCSV}
                  className="px-4 py-2.5 bg-brand-royal hover:bg-brand-accent text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-colors shadow-md flex items-center gap-2 self-start sm:self-auto"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Orders (CSV)</span>
                </button>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-steel-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Search by order #, customer, city..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-[#14233D] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                  />
                </div>

                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-[#14233D] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                >
                  <option value="all">All Fulfillment Statuses</option>
                  <option value="processing">Processing</option>
                  <option value="unfulfilled">Unfulfilled</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {/* Orders Table */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-steel-400 uppercase font-mono border-b border-white/10 bg-white/5">
                      <tr>
                        <th className="py-3.5 px-4">Order #</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Items & Color Variant</th>
                        <th className="py-3.5 px-4">Destination</th>
                        <th className="py-3.5 px-4 text-right">Total</th>
                        <th className="py-3.5 px-4">Payment</th>
                        <th className="py-3.5 px-4">Fulfillment Status</th>
                        <th className="py-3.5 px-4 text-right">Pack / View</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-medium">
                      {orders
                        .filter((o) => {
                          const matchesSearch =
                            o.order_number.toLowerCase().includes(orderSearch.toLowerCase()) ||
                            o.customer.name.toLowerCase().includes(orderSearch.toLowerCase()) ||
                            o.shipping_address.city.toLowerCase().includes(orderSearch.toLowerCase());
                          const matchesStatus = orderStatusFilter === 'all' || o.fulfilment_status === orderStatusFilter;
                          return matchesSearch && matchesStatus;
                        })
                        .map((order) => (
                          <tr key={order.id} className="hover:bg-white/5">
                            <td className="py-3 px-4 font-mono font-bold text-brand-accent">
                              {order.order_number}
                              {order.is_demo && (
                                <span className="block text-[9px] text-amber-400 font-mono">DEMO ORDER</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-steel-400">
                              {new Date(order.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-white">{order.customer.name}</p>
                              <p className="text-[11px] text-steel-400">{order.customer.phone}</p>
                            </td>
                            <td className="py-3 px-4">
                              <div className="space-y-1">
                                {order.items.map((it) => (
                                  <div key={it.id} className="text-[11px]">
                                    <span className="font-semibold text-white">{it.product.name}</span>
                                    <span className="text-steel-400 font-mono"> × {it.quantity}</span>
                                    {it.selected_variant && (
                                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-brand-accent/20 text-sky-200 border border-brand-accent/40 text-[10px] font-mono font-bold">
                                        {it.selected_variant.variant_name}: {it.selected_variant.option_label}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-steel-300">
                              {order.shipping_address.city}, {order.shipping_address.state}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-white text-right">
                              ₹{order.total.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] uppercase font-mono font-bold ${
                                  order.payment_status === 'paid'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-amber-500/20 text-amber-400'
                                }`}
                              >
                                {order.payment_status}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={order.fulfilment_status}
                                onChange={async (e) => {
                                  const newStatus = e.target.value as FulfilmentStatus;
                                  await updateOrderStatus(order.id, newStatus, order.payment_status);
                                  triggerToast(`Order ${order.order_number} status updated to ${newStatus}.`);
                                }}
                                className="bg-[#0E1726] border border-steel-700 text-white rounded-lg px-2 py-1 text-xs"
                              >
                                <option value="unfulfilled">Unfulfilled</option>
                                <option value="processing">Processing</option>
                                <option value="shipped">Shipped</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setViewingOrder(order)}
                                className="p-1.5 rounded-lg text-steel-300 hover:text-white hover:bg-white/10"
                                title="View full order invoice"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 4: COMMERCIAL ENQUIRIES                                           */}
          {/* ===================================================================== */}
          {activeTab === 'enquiries' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-display font-black uppercase tracking-wider">
                    Commercial & Bulk Enquiries
                  </h1>
                  <p className="text-xs text-steel-400 mt-0.5">
                    Direct inquiries from gym owners, dealers, and fitness centers across India.
                  </p>
                </div>

                <button
                  onClick={exportEnquiriesCSV}
                  className="px-4 py-2.5 bg-brand-royal hover:bg-brand-accent text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-colors shadow-md flex items-center gap-2 self-start sm:self-auto"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Enquiries (CSV)</span>
                </button>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-steel-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Search by contact name, company, city..."
                    value={enquirySearch}
                    onChange={(e) => setEnquirySearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-[#14233D] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                  />
                </div>

                <select
                  value={enquiryStatusFilter}
                  onChange={(e) => setEnquiryStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-[#14233D] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                >
                  <option value="all">All Enquiry Statuses</option>
                  <option value="new">New</option>
                  <option value="in_review">In Review</option>
                  <option value="contacted">Contacted</option>
                  <option value="quoted">Quoted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              {/* Enquiries Table */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-steel-400 uppercase font-mono border-b border-white/10 bg-white/5">
                      <tr>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4">Contact & Business</th>
                        <th className="py-3.5 px-4">Type</th>
                        <th className="py-3.5 px-4">Location</th>
                        <th className="py-3.5 px-4">Quantity</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-medium">
                      {enquiries
                        .filter((e) => {
                          const matches =
                            e.full_name.toLowerCase().includes(enquirySearch.toLowerCase()) ||
                            (e.company_name && e.company_name.toLowerCase().includes(enquirySearch.toLowerCase())) ||
                            e.city.toLowerCase().includes(enquirySearch.toLowerCase());
                          const statusMatch = enquiryStatusFilter === 'all' || e.status === enquiryStatusFilter;
                          return matches && statusMatch;
                        })
                        .map((enq) => (
                          <tr key={enq.id} className="hover:bg-white/5">
                            <td className="py-3 px-4 text-steel-400">
                              {new Date(enq.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-white">{enq.full_name}</p>
                              {enq.company_name && (
                                <p className="text-[11px] text-brand-accent">{enq.company_name}</p>
                              )}
                              <p className="text-[10px] text-steel-400">{enq.phone} • {enq.email}</p>
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-brand-royal/40 text-brand-accent">
                                {enq.requirement_type}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-steel-300">
                              {enq.city}, {enq.state}
                            </td>
                            <td className="py-3 px-4 font-mono text-steel-300">
                              {enq.estimated_quantity}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={enq.status}
                                onChange={async (e) => {
                                  const next = e.target.value as EnquiryStatus;
                                  await updateEnquiryStatus(enq.id, next);
                                  triggerToast(`Enquiry status updated to ${next}.`);
                                }}
                                className="bg-[#0E1726] border border-steel-700 text-white rounded-lg px-2 py-1 text-xs"
                              >
                                <option value="new">New</option>
                                <option value="in_review">In Review</option>
                                <option value="contacted">Contacted</option>
                                <option value="quoted">Quoted</option>
                                <option value="closed">Closed</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setViewingEnquiry(enq)}
                                className="p-1.5 rounded-lg text-steel-300 hover:text-white hover:bg-white/10"
                                title="View inquiry message & internal notes"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 5: SITE SETTINGS & CONTENT CMS                                    */}
          {/* ===================================================================== */}
          {activeTab === 'settings' && (
            <div className="space-y-8 max-w-4xl">
              <div>
                <h1 className="text-2xl font-display font-black uppercase tracking-wider">
                  Website Content & Settings (CMS)
                </h1>
                <p className="text-xs text-steel-400 mt-0.5">
                  Update headlines, brochure brand messages, contact phone numbers, and fiscal parameters.
                </p>
              </div>

              {/* Announcement Bar Settings */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
                  Top Announcement Bar
                </h3>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-steel-300">
                    <input
                      type="checkbox"
                      checked={settings.announcement_bar.enabled}
                      onChange={(e) => {
                        saveSettings({
                          ...settings,
                          announcement_bar: { ...settings.announcement_bar, enabled: e.target.checked },
                        });
                        triggerToast('Announcement bar status updated.');
                      }}
                      className="rounded text-brand-accent focus:ring-brand-accent"
                    />
                    <span>Enable Announcement Bar on Storefront</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">
                      Announcement Banner Copy
                    </label>
                    <input
                      type="text"
                      value={settings.announcement_bar.text}
                      onChange={(e) => {
                        saveSettings({
                          ...settings,
                          announcement_bar: { ...settings.announcement_bar, text: e.target.value },
                        });
                      }}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Hero Section Copy */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
                  Homepage Hero Messaging
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">
                      Primary Headline
                    </label>
                    <input
                      type="text"
                      value={settings.hero_content.headline}
                      onChange={(e) => {
                        saveSettings({
                          ...settings,
                          hero_content: { ...settings.hero_content, headline: e.target.value },
                        });
                      }}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">
                      Supporting Headline
                    </label>
                    <input
                      type="text"
                      value={settings.hero_content.supporting_headline}
                      onChange={(e) => {
                        saveSettings({
                          ...settings,
                          hero_content: { ...settings.hero_content, supporting_headline: e.target.value },
                        });
                      }}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">
                      Hero Paragraph Description
                    </label>
                    <textarea
                      rows={3}
                      value={settings.hero_content.description}
                      onChange={(e) => {
                        saveSettings({
                          ...settings,
                          hero_content: { ...settings.hero_content, description: e.target.value },
                        });
                      }}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 focus:outline-none focus:border-brand-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Contact & Legal Factory Information */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
                  Company Identity & Official Details
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Primary Phone</label>
                    <input
                      type="text"
                      value={settings.phone_primary}
                      onChange={(e) => saveSettings({ ...settings, phone_primary: e.target.value })}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Secondary Phone</label>
                    <input
                      type="text"
                      value={settings.phone_secondary}
                      onChange={(e) => saveSettings({ ...settings, phone_secondary: e.target.value })}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Email Desk</label>
                    <input
                      type="email"
                      value={settings.email}
                      onChange={(e) => saveSettings({ ...settings, email: e.target.value })}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">GSTIN Number</label>
                    <input
                      type="text"
                      value={settings.gstin}
                      onChange={(e) => saveSettings({ ...settings, gstin: e.target.value })}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Manufacturing Address</label>
                    <textarea
                      rows={2}
                      value={settings.address}
                      onChange={(e) => saveSettings({ ...settings, address: e.target.value })}
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700"
                    />
                  </div>
                </div>
              </div>

              {/* Fiscal & E-Commerce Settings */}
              <div className="bg-[#14233D] rounded-2xl border border-brand-royal/30 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    E-Commerce & Heavy Freight Rates
                  </h3>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                    Storefront prices: Inclusive of GST &amp; Freight
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">GST Rate (%)</label>
                    <input
                      type="number"
                      value={settings.ecommerce.tax_rate_percentage}
                      onChange={(e) =>
                        saveSettings({
                          ...settings,
                          ecommerce: { ...settings.ecommerce, tax_rate_percentage: Number(e.target.value) },
                        })
                      }
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Flat Freight Charge (₹)</label>
                    <input
                      type="number"
                      value={settings.ecommerce.shipping_flat_rate}
                      onChange={(e) =>
                        saveSettings({
                          ...settings,
                          ecommerce: { ...settings.ecommerce, shipping_flat_rate: Number(e.target.value) },
                        })
                      }
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-steel-400 mb-1">Free Freight Threshold (₹)</label>
                    <input
                      type="number"
                      value={settings.ecommerce.free_shipping_threshold}
                      onChange={(e) =>
                        saveSettings({
                          ...settings,
                          ecommerce: { ...settings.ecommerce, free_shipping_threshold: Number(e.target.value) },
                        })
                      }
                      className="w-full px-3.5 py-2 bg-[#0E1726] text-white text-xs rounded-xl border border-steel-700 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* PRODUCT CREATE / EDIT MODAL                                               */}
      {/* ========================================================================= */}
      {isProductModalOpen && editingProduct && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl bg-[#14233D] rounded-3xl border border-brand-royal/50 shadow-2xl overflow-hidden z-10 text-white my-8">
            <div className="p-6 bg-[#101B30] border-b border-brand-royal/30 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold uppercase tracking-wider text-white">
                  {editingProduct.id ? `Edit: ${editingProduct.name}` : 'Create New Manufactured Equipment'}
                </h3>
                <p className="text-xs text-steel-400">
                  Update mild steel specifications, load capacity, prices, and imagery.
                </p>
              </div>
              <button
                onClick={() => setIsProductModalOpen(false)}
                className="p-1.5 text-steel-400 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductForm} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Product Title *</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Model Code *</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.model}
                    onChange={(e) => setEditingProduct({ ...editingProduct, model: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white font-mono"
                  />
                </div>
              </div>

              {/* Category, Stock, Availability & SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Category</label>
                  <select
                    value={editingProduct.category_id}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category_id: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">SKU</label>
                  <input
                    type="text"
                    value={editingProduct.sku}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white font-mono"
                  />
                </div>
              </div>

              {/* Pricing, Fixed Price & Discount Percentage */}
              {(() => {
                const preview = getDiscountInfo(editingProduct.price, editingProduct.sale_price);
                const pctNum = Number(discountInput);
                const canCalcFixed = editingProduct.price > 0 && pctNum > 0 && pctNum < 100;
                const canCalcSelling = Boolean(editingProduct.sale_price && editingProduct.sale_price > 0 && pctNum > 0 && pctNum < 100);

                return (
                  <div className="p-4 bg-[#0E1726] rounded-2xl border border-brand-royal/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-brand-accent text-[11px]">
                        Pricing &amp; Offer Controls (Incl. of GST &amp; Freight)
                      </span>
                      <span className="text-[10px] text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full font-semibold">
                        Inclusive of GST &amp; Freight
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold text-steel-300 mb-1">
                          Selling Price (₹ INR) *
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={editingProduct.price}
                          onChange={(e) => handleSellingPriceChange(e.target.value)}
                          placeholder="e.g. 5999"
                          className="w-full px-3 py-2 bg-[#14233D] rounded-xl border border-steel-700 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-steel-300 mb-1">
                          Fixed Price / Dimmed MRP (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editingProduct.sale_price || ''}
                          onChange={(e) => handleFixedPriceChange(e.target.value)}
                          placeholder="e.g. 11998"
                          className="w-full px-3 py-2 bg-[#14233D] rounded-xl border border-steel-700 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-steel-300 mb-1">
                          Discount Percentage (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={discountInput}
                          onChange={(e) => handleDiscountPercentChange(e.target.value)}
                          placeholder="e.g. 50"
                          className="w-full px-3 py-2 bg-[#14233D] rounded-xl border border-steel-700 text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-steel-400 text-[11px]">Storefront Preview:</span>
                        <span className={`font-mono font-bold text-sm ${preview.hasDiscount ? 'text-emerald-400' : 'text-white'}`}>
                          ₹{editingProduct.price.toLocaleString('en-IN')}
                        </span>
                        {preview.hasDiscount && preview.fixedPrice && (
                          <>
                            <span className="text-steel-400/80 line-through font-mono">
                              ₹{preview.fixedPrice.toLocaleString('en-IN')}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-black uppercase">
                              {preview.discountPercent}% OFF
                            </span>
                          </>
                        )}
                        <span className="text-[10px] text-steel-400">• Incl. of GST &amp; Freight</span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {canCalcFixed && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextFixed = computeFixedPrice(editingProduct.price, pctNum);
                              if (nextFixed) {
                                setEditingProduct({ ...editingProduct, sale_price: nextFixed });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-sky-200 transition-colors"
                          >
                            Calc Fixed from Selling &amp; %
                          </button>
                        )}
                        {canCalcSelling && (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingProduct.sale_price) {
                                const nextSelling = computeSellingPrice(editingProduct.sale_price, pctNum);
                                setEditingProduct({ ...editingProduct, price: nextSelling });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-emerald-200 transition-colors"
                          >
                            Calc Selling from Fixed &amp; %
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    value={editingProduct.stock_quantity}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stock_quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Availability</label>
                  <select
                    value={editingProduct.availability}
                    onChange={(e) => setEditingProduct({ ...editingProduct, availability: e.target.value as any })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                  >
                    <option value="in_stock">In Stock</option>
                    <option value="made_to_order">Made to Order</option>
                    <option value="out_of_stock">Out of Stock</option>
                  </select>
                </div>
              </div>

              {/* Image Manager with File Upload & Gallery */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <label className="font-bold uppercase tracking-wider text-brand-accent">
                    Product Photography & Gallery ({editingProduct.images.length} images)
                  </label>
                  <label className="cursor-pointer px-3 py-1.5 bg-brand-royal hover:bg-brand-accent text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 shadow">
                    <span>+ Upload Photo from Computer</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            if (typeof reader.result === 'string') {
                              setEditingProduct((prev) =>
                                prev ? { ...prev, images: [reader.result as string, ...prev.images] } : null
                              );
                              triggerToast('Photo uploaded from device and added to gallery.');
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Thumbnails list with delete & primary indicators */}
                <div className="flex flex-wrap gap-3 p-3 bg-[#0E1726] rounded-xl border border-steel-700 min-h-[90px] items-center">
                  {editingProduct.images.map((img, idx) => (
                    <div key={idx} className="relative group w-20 h-20 bg-white rounded-lg p-1 border border-steel-600 flex items-center justify-center overflow-hidden">
                      <img src={img} alt={`Preview ${idx}`} className="max-h-full max-w-full object-contain" />
                      {idx === 0 && (
                        <span className="absolute bottom-0 inset-x-0 bg-brand-navy/90 text-brand-accent text-[8px] font-bold text-center py-0.5 uppercase tracking-tighter">
                          Main Photo
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const filtered = editingProduct.images.filter((_, i) => i !== idx);
                          setEditingProduct({ ...editingProduct, images: filtered.length > 0 ? filtered : ['/brand/logo.png'] });
                        }}
                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  <div className="flex-1 min-w-[200px]">
                    <p className="text-[11px] text-steel-400">
                      Upload from your device or paste an image URL / path below:
                    </p>
                    <div className="flex gap-2 mt-1.5">
                      <input
                        type="text"
                        placeholder="/images/products/custom-model.png or https://..."
                        id="new-img-input"
                        className="flex-1 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const input = document.getElementById('new-img-input') as HTMLInputElement;
                          if (input && input.value.trim()) {
                            setEditingProduct({
                              ...editingProduct,
                              images: [...editingProduct.images, input.value.trim()],
                            });
                            input.value = '';
                          }
                        }}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold"
                      >
                        Add URL
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-steel-300 mb-1">Short Summary (1–2 lines on card)</label>
                <input
                  type="text"
                  value={editingProduct.short_description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, short_description: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Full Engineering Description</label>
                  <textarea
                    rows={3}
                    value={editingProduct.description}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-steel-300 mb-1">Warranty Details</label>
                  <textarea
                    rows={3}
                    value={editingProduct.warranty || ''}
                    placeholder="e.g. 1 Year Structural Warranty on Mild Steel Frame..."
                    onChange={(e) => setEditingProduct({ ...editingProduct, warranty: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
                  />
                </div>
              </div>

              {/* Color / Variant Options Editor */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="font-bold uppercase tracking-wider text-brand-accent flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5" />
                    <span>Color & Variant Options</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-steel-400">Variant Label:</span>
                    <input
                      type="text"
                      placeholder="e.g. Color"
                      value={editingProduct.variants?.[0]?.name || 'Color'}
                      onChange={(e) => {
                        const existing = editingProduct.variants?.[0];
                        setEditingProduct({
                          ...editingProduct,
                          variants: [
                            {
                              id: existing?.id || 'var-color',
                              name: e.target.value,
                              options: existing?.options || [],
                            },
                          ],
                        });
                      }}
                      className="px-2.5 py-1 bg-[#0E1726] rounded-lg border border-steel-700 text-white text-xs w-32"
                    />
                  </div>
                </div>

                {/* Existing variant options */}
                {editingProduct.variants?.[0]?.options && editingProduct.variants[0].options.length > 0 && (
                  <div className="space-y-2">
                    {editingProduct.variants[0].options.map((opt, idx) => (
                      <div key={`${opt.value}-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#0E1726] p-2 rounded-xl border border-steel-700">
                        <input
                          type="text"
                          value={opt.label}
                          placeholder="Option (e.g. White)"
                          onChange={(e) => {
                            const label = e.target.value;
                            const value = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `opt-${idx}`;
                            const nextOpts = [...(editingProduct.variants?.[0]?.options || [])];
                            nextOpts[idx] = { ...opt, label, value };
                            setEditingProduct({
                              ...editingProduct,
                              variants: [
                                {
                                  id: editingProduct.variants?.[0]?.id || 'var-color',
                                  name: editingProduct.variants?.[0]?.name || 'Color',
                                  options: nextOpts,
                                },
                              ],
                            });
                          }}
                          className="sm:col-span-4 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white"
                        />
                        <input
                          type="number"
                          value={opt.price_adjustment || 0}
                          placeholder="+₹ Price"
                          onChange={(e) => {
                            const nextOpts = [...(editingProduct.variants?.[0]?.options || [])];
                            nextOpts[idx] = { ...opt, price_adjustment: Number(e.target.value) || 0 };
                            setEditingProduct({
                              ...editingProduct,
                              variants: [
                                {
                                  id: editingProduct.variants?.[0]?.id || 'var-color',
                                  name: editingProduct.variants?.[0]?.name || 'Color',
                                  options: nextOpts,
                                },
                              ],
                            });
                          }}
                          className="sm:col-span-3 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white font-mono"
                          title="Price adjustment in INR"
                        />
                        <select
                          value={opt.image || ''}
                          onChange={(e) => {
                            const nextOpts = [...(editingProduct.variants?.[0]?.options || [])];
                            nextOpts[idx] = { ...opt, image: e.target.value || undefined };
                            setEditingProduct({
                              ...editingProduct,
                              variants: [
                                {
                                  id: editingProduct.variants?.[0]?.id || 'var-color',
                                  name: editingProduct.variants?.[0]?.name || 'Color',
                                  options: nextOpts,
                                },
                              ],
                            });
                          }}
                          className="sm:col-span-4 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white text-[11px]"
                        >
                          <option value="">Default product photo</option>
                          {editingProduct.images.map((img, i) => (
                            <option key={i} value={img}>
                              Photo #{i + 1} ({img.split('/').pop()?.slice(0, 24)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const nextOpts = (editingProduct.variants?.[0]?.options || []).filter((_, i) => i !== idx);
                            setEditingProduct({
                              ...editingProduct,
                              variants: nextOpts.length > 0
                                ? [{ id: editingProduct.variants?.[0]?.id || 'var-color', name: editingProduct.variants?.[0]?.name || 'Color', options: nextOpts }]
                                : [],
                            });
                          }}
                          className="sm:col-span-1 text-steel-400 hover:text-red-400 p-1 justify-self-end"
                          title="Remove option"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new variant option inline */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#0E1726]/70 p-2 rounded-xl border border-dashed border-steel-700">
                  <input
                    type="text"
                    placeholder="Add color (e.g. White or Black)"
                    value={newVariantLabel}
                    onChange={(e) => setNewVariantLabel(e.target.value)}
                    className="sm:col-span-4 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white"
                  />
                  <input
                    type="number"
                    placeholder="+₹ Adj (0)"
                    value={newVariantPriceAdj || ''}
                    onChange={(e) => setNewVariantPriceAdj(Number(e.target.value) || 0)}
                    className="sm:col-span-3 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white font-mono"
                  />
                  <select
                    value={newVariantImage}
                    onChange={(e) => setNewVariantImage(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-1.5 bg-[#14233D] rounded-lg border border-steel-700 text-white text-[11px]"
                  >
                    <option value="">Link Photo (Optional)</option>
                    {editingProduct.images.map((img, i) => (
                      <option key={i} value={img}>
                        Photo #{i + 1} ({img.split('/').pop()?.slice(0, 20)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const label = newVariantLabel.trim();
                      if (!label) return;
                      const value = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `opt-${Date.now()}`;
                      const existing = editingProduct.variants?.[0];
                      setEditingProduct({
                        ...editingProduct,
                        variants: [
                          {
                            id: existing?.id || 'var-color',
                            name: existing?.name || 'Color',
                            options: [
                              ...(existing?.options || []),
                              {
                                label,
                                value,
                                price_adjustment: newVariantPriceAdj || 0,
                                image: newVariantImage || undefined,
                              },
                            ],
                          },
                        ],
                      });
                      setNewVariantLabel('');
                      setNewVariantPriceAdj(0);
                      setNewVariantImage('');
                    }}
                    className="sm:col-span-2 px-2.5 py-1.5 bg-brand-royal hover:bg-brand-accent text-white rounded-lg text-[11px] font-bold"
                  >
                    + Add Color
                  </button>
                </div>
              </div>

              {/* Technical Specifications Key-Value rows */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold uppercase tracking-wider text-brand-accent">
                    Specifications
                  </label>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {Object.entries(editingProduct.specifications).map(([key, val]) => (
                    <div key={key} className="flex items-center gap-2">
                      <span className="w-1/3 text-steel-300 truncate font-semibold">{key}:</span>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          setEditingProduct({
                            ...editingProduct,
                            specifications: { ...editingProduct.specifications, [key]: e.target.value },
                          });
                        }}
                        className="flex-1 px-2.5 py-1.5 bg-[#0E1726] rounded-lg border border-steel-700 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = { ...editingProduct.specifications };
                          delete updated[key];
                          setEditingProduct({ ...editingProduct, specifications: updated });
                        }}
                        className="text-steel-400 hover:text-red-400 p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Inline Add Specification Row */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Spec name (e.g. Frame, Type)"
                    value={newSpecKey}
                    onChange={(e) => setNewSpecKey(e.target.value)}
                    className="sm:w-1/3 px-2.5 py-1.5 bg-[#0E1726] rounded-lg border border-dashed border-steel-700 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Spec value (e.g. Powder-Coated Steel)"
                    value={newSpecValue}
                    onChange={(e) => setNewSpecValue(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 bg-[#0E1726] rounded-lg border border-dashed border-steel-700 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const k = newSpecKey.trim();
                      if (!k) return;
                      setEditingProduct({
                        ...editingProduct,
                        specifications: { ...editingProduct.specifications, [k]: newSpecValue.trim() },
                      });
                      setNewSpecKey('');
                      setNewSpecValue('');
                    }}
                    className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[11px] font-semibold"
                  >
                    + Add Spec
                  </button>
                </div>
              </div>

              {/* Toggles */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap gap-6">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_demo}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_demo: e.target.checked })}
                    className="rounded text-brand-accent"
                  />
                  <span>Mark as Demo Concept (shows demo badge)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_published}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_published: e.target.checked })}
                    className="rounded text-brand-accent"
                  />
                  <span>Published on Storefront</span>
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-brand-royal hover:bg-brand-accent text-white font-bold rounded-xl shadow-lg flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Equipment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ORDER DETAIL MODAL                                                        */}
      {/* ========================================================================= */}
      {viewingOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-[#14233D] rounded-3xl border border-brand-royal/50 shadow-2xl p-6 sm:p-8 text-white z-10 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono text-brand-accent uppercase font-bold">Order Details</span>
                <h3 className="text-xl font-bold font-mono text-white">{viewingOrder.order_number}</h3>
              </div>
              <button onClick={() => setViewingOrder(null)} className="p-1.5 text-steel-400 hover:text-white rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-[#0E1726] rounded-xl border border-steel-700">
                <p className="font-bold text-steel-300 uppercase">Customer Information</p>
                <p className="font-bold text-white mt-1">{viewingOrder.customer.name}</p>
                <p className="text-steel-400">{viewingOrder.customer.phone}</p>
                <p className="text-steel-400">{viewingOrder.customer.email}</p>
              </div>
              <div className="p-3.5 bg-[#0E1726] rounded-xl border border-steel-700">
                <p className="font-bold text-steel-300 uppercase">Shipping Destination</p>
                <p className="text-white mt-1">{viewingOrder.shipping_address.street}</p>
                <p className="text-steel-400">{viewingOrder.shipping_address.city}, {viewingOrder.shipping_address.state} - {viewingOrder.shipping_address.pincode}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-steel-300 mb-2">
                Order Items & Packing Specifications
              </p>
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {viewingOrder.items.map((it) => {
                  const matchedVariantImg =
                    (it.selected_variant &&
                      it.product.variants?.[0]?.options.find(
                        (opt) => opt.label === it.selected_variant?.option_label
                      )?.image) ||
                    it.product.images[0];
                  const specEntries = Object.entries(it.product.specifications || {}).filter(
                    ([k, v]) => k && v && v.trim() !== ''
                  );

                  return (
                    <div
                      key={it.id}
                      className="p-3.5 rounded-xl border border-white/10 bg-[#0E1726] space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <img
                            src={matchedVariantImg}
                            alt={it.product.name}
                            className="w-14 h-14 object-contain rounded-lg bg-white p-1 border border-steel-700 flex-shrink-0"
                          />
                          <div className="space-y-1">
                            <p className="font-bold text-white text-sm">{it.product.name}</p>
                            <p className="text-[11px] font-mono text-steel-400">
                              Model: {it.product.model} • SKU: {it.product.sku}
                            </p>
                            {it.selected_variant && (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-accent/20 border border-brand-accent/50 text-sky-200 font-mono text-[11px] font-bold">
                                <span>PACK VARIANT:</span>
                                <span className="text-white">
                                  {it.selected_variant.variant_name}: {it.selected_variant.option_label}
                                </span>
                              </div>
                            )}
                            <p className="text-[11px] text-steel-300">
                              Qty: <strong className="text-white">{it.quantity}</strong> × ₹{it.unit_price.toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-brand-accent text-sm whitespace-nowrap">
                          ₹{it.line_total.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {specEntries.length > 0 && (
                        <div className="pt-2.5 border-t border-white/10">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-brand-accent font-bold mb-1.5">
                            Packing Specifications
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                            {specEntries.map(([specKey, specVal]) => (
                              <div
                                key={specKey}
                                className="bg-[#14233D] px-2.5 py-1.5 rounded-lg border border-white/5"
                              >
                                <span className="text-steel-400 font-semibold">{specKey}: </span>
                                <span className="text-white">{specVal}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {viewingOrder.notes && (
              <div className="p-3 bg-[#0E1726] rounded-xl border border-amber-500/30 text-xs">
                <p className="font-bold text-amber-300 uppercase text-[10px] font-mono">Customer / Delivery Notes</p>
                <p className="text-steel-200 mt-1">{viewingOrder.notes}</p>
              </div>
            )}

            <div className="p-3 bg-[#0E1726] rounded-xl border border-steel-700 flex flex-wrap justify-between items-center gap-2 text-xs">
              <div>
                <span>Payment: <strong className="text-emerald-400 uppercase font-mono">{viewingOrder.payment_status}</strong> ({viewingOrder.payment_method})</span>
                <span className="block text-[11px] text-steel-400 mt-0.5">
                  Freight: {viewingOrder.shipping === 0 ? 'Included' : `₹${viewingOrder.shipping.toLocaleString('en-IN')}`} • GST: {viewingOrder.tax === 0 ? 'Included' : `₹${viewingOrder.tax.toLocaleString('en-IN')}`}
                </span>
              </div>
              <div className="text-right">
                <span className="text-steel-400">Total (Incl. GST &amp; Freight): </span>
                <span className="font-mono text-base font-bold text-brand-accent">₹{viewingOrder.total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-brand-royal hover:bg-brand-accent text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Packing Slip</span>
              </button>
              <button
                onClick={() => setViewingOrder(null)}
                className="px-5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ENQUIRY DETAIL MODAL                                                      */}
      {/* ========================================================================= */}
      {viewingEnquiry && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-[#14233D] rounded-3xl border border-brand-royal/50 shadow-2xl p-6 sm:p-8 text-white z-10 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono text-brand-accent uppercase font-bold">Commercial Enquiry</span>
                <h3 className="text-xl font-bold text-white">{viewingEnquiry.full_name}</h3>
                {viewingEnquiry.company_name && (
                  <p className="text-xs text-brand-accent font-semibold">{viewingEnquiry.company_name}</p>
                )}
              </div>
              <button onClick={() => setViewingEnquiry(null)} className="p-1.5 text-steel-400 hover:text-white rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-[#0E1726] rounded-xl border border-steel-700 space-y-1">
                <p className="font-bold text-steel-300 uppercase">Contact Information</p>
                <p>Phone: <strong className="text-white">{viewingEnquiry.phone}</strong></p>
                <p>Email: <strong className="text-white">{viewingEnquiry.email}</strong></p>
                <p>Location: {viewingEnquiry.city}, {viewingEnquiry.state}</p>
              </div>
              <div className="p-3.5 bg-[#0E1726] rounded-xl border border-steel-700 space-y-1">
                <p className="font-bold text-steel-300 uppercase">Project Parameters</p>
                <p>Requirement Type: <strong className="text-brand-accent">{viewingEnquiry.requirement_type}</strong></p>
                <p>Estimated Quantity: <strong className="text-white">{viewingEnquiry.estimated_quantity}</strong></p>
                <p>Registered Date: {new Date(viewingEnquiry.created_at).toLocaleDateString()}</p>
              </div>
            </div>

            <div className="p-4 bg-[#0E1726] rounded-xl border border-steel-700 text-xs space-y-2">
              <p className="font-bold text-steel-300 uppercase">Client Message</p>
              <p className="text-steel-200 leading-relaxed font-normal">{viewingEnquiry.message}</p>
            </div>

            {/* Internal Notes editor */}
            <div className="space-y-2 text-xs">
              <label className="block font-bold text-steel-300 uppercase">Factory Internal Notes</label>
              <textarea
                rows={3}
                placeholder="Add notes for your sales & engineering staff (e.g., 'Discussed freight quotation on phone, follow up next Monday')..."
                value={viewingEnquiry.internal_notes || ''}
                onChange={async (e) => {
                  const updated = await updateEnquiryStatus(viewingEnquiry.id, viewingEnquiry.status, e.target.value);
                  if (updated) setViewingEnquiry(updated);
                }}
                className="w-full px-3 py-2 bg-[#0E1726] rounded-xl border border-steel-700 text-white"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-xs">
                <span>Status:</span>
                <select
                  value={viewingEnquiry.status}
                  onChange={async (e) => {
                    const next = e.target.value as EnquiryStatus;
                    const updated = await updateEnquiryStatus(viewingEnquiry.id, next, viewingEnquiry.internal_notes);
                    if (updated) setViewingEnquiry(updated);
                    triggerToast(`Enquiry marked as ${next}.`);
                  }}
                  className="bg-[#0E1726] border border-steel-700 text-white rounded-lg px-2.5 py-1 text-xs"
                >
                  <option value="new">New</option>
                  <option value="in_review">In Review</option>
                  <option value="contacted">Contacted</option>
                  <option value="quoted">Quoted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <button
                onClick={() => setViewingEnquiry(null)}
                className="px-5 py-2 bg-brand-royal hover:bg-brand-accent text-white rounded-xl text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
