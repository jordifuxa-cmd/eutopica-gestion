import React, { useEffect, useState, useRef } from 'react';
import Layout from '../components/Layout';
import { getAllProducts, deleteProduct, bulkImportProducts, transformProductsToCSV, subscribeToProducts } from '../services/productService';
import {
    Plus, Search, Edit2, Trash2, AlertCircle, FileDown,
    ChevronUp, ChevronDown, ArrowUpDown, Package, Tag, Box,
    ChevronRight, CornerDownRight
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { exportToCSV } from '../utils/exportUtils';
import { normalizeText } from '../utils/textUtils';
import { formatStock } from '../utils/stockFormatter';
import StockAdjustmentModal from '../components/StockAdjustmentModal';
import LocationManagerModal from '../components/LocationManagerModal';
import LocationCell from '../components/LocationCell';
import { MapPin } from 'lucide-react';
import { useDetailDrawer } from '../contexts/DetailDrawerContext'; // Import hook instead of component

const Inventory = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    // Default to 'sale' (Consumibles) as requested
    const [activeTab, setActiveTab] = useState('sale');
    const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
    const [expandedRows, setExpandedRows] = useState(new Set());

    // Modal State
    const [adjustmentVariant, setAdjustmentVariant] = useState(null);
    const [locationModalItem, setLocationModalItem] = useState(null);

    // Global Drawer Hook
    const { openDrawer } = useDetailDrawer();

    const fileInputRef = useRef(null);

    useEffect(() => {
        // Real-time subscription
        const unsubscribe = subscribeToProducts((updatedProducts) => {
            setProducts(updatedProducts);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    // Helper for manual refresh if strictly needed (e.g. after import if subscription lags, though it shouldn't)
    // We can keep it but usually not needed with onSnapshot.
    // However, for bulk import, we might want to ensure we are listening.
    const fetchProducts = async () => {
        // Legacy: kept for compatibility if other components pass it as prop, but locally we rely on subscription
        // actually, let's just make it a no-op or re-fetch one-off if needed, but subscription is better.
        // For this refactor, let's rely 100% on subscription.
    };

    const handleDelete = async (id) => {
        if (window.confirm('¿Estás seguro de que deseas eliminar este producto?')) {
            try {
                await deleteProduct(id);
                setProducts(products.filter(p => p.id !== id));
            } catch (error) {
                console.error("Error deleting product:", error);
            }
        }
    };

    const handleExport = () => {
        const date = new Date().toISOString().split('T')[0];
        const filename = `inventario_completo_${date}.csv`;

        // Transform complex structure to flat CSV rows
        const flatData = transformProductsToCSV(filteredProducts);

        exportToCSV(flatData, filename);
    };

    const handleImportClick = () => {
        fileInputRef.current.click();
    };

    const handleFileChange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        if (window.confirm(`¿Estás seguro de que deseas importar ${file.name}? Esto actualizará el stock de los productos existentes.`)) {
            setLoading(true);
            try {
                const result = await bulkImportProducts(file);
                alert(`Importación completada:\n- ${result.created} productos creados\n- ${result.updated} productos actualizados`);
                // fetchProducts(); // Auto-update via subscription
            } catch (error) {
                console.error("Error importing products:", error);
                alert("Error al importar productos. Revisa la consola para más detalles.");
            } finally {
                setLoading(false);
                if (fileInputRef.current) {
                    fileInputRef.current.value = ''; // Reset input
                }
            }
        }
    };

    const toggleRow = (productId) => {
        const newExpanded = new Set(expandedRows);
        if (newExpanded.has(productId)) {
            newExpanded.delete(productId);
        } else {
            newExpanded.add(productId);
        }
        setExpandedRows(newExpanded);
    };

    const handleEditProduct = (product) => {
        navigate(`/inventory/edit/${product.id}`);
    };

    const filteredProducts = products.filter(product => {
        // 1. Tab Filter
        const type = product.product_type || 'rental'; // Default fallback
        let matchesTab = false;

        if (activeTab === 'sale') {
            // Match 'sale' OR 'consumable' (legacy)
            matchesTab = type === 'sale' || type === 'consumable';
        } else if (activeTab === 'rental') {
            matchesTab = type === 'rental';
        }

        if (!matchesTab) return false;

        // 2. Search Filter
        const normalizedSearch = normalizeText(searchTerm);
        const matchesName = normalizeText(product.name).includes(normalizedSearch);
        const matchesSku = normalizeText(product.sku).includes(normalizedSearch);

        // Search in Product Locations (Legacy or Mixed)
        const productLocs = product.locations || [];
        const matchesProductLoc = productLocs.some(l => normalizeText(l.name).includes(normalizedSearch));

        // Search in Variant Locations
        const variantLocs = product.variants?.flatMap(v => v.locations || []) || [];
        const matchesVariantLoc = variantLocs.some(l => normalizeText(l.name).includes(normalizedSearch));

        const matchesSearch = matchesName || matchesSku || matchesProductLoc || matchesVariantLoc;

        let matchesStatus = true;
        const threshold = product.min_stock !== undefined ? product.min_stock : 5;
        if (filterStatus === 'low') {
            matchesStatus = product.quantity <= threshold && product.quantity > 0;
        } else if (filterStatus === 'out') {
            matchesStatus = product.quantity === 0;
        } else if (filterStatus === 'normal') {
            matchesStatus = product.quantity > threshold;
        }

        return matchesSearch && matchesStatus;
    });

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedProducts = React.useMemo(() => {
        let sortableItems = [...filteredProducts];
        if (sortConfig !== null) {
            sortableItems.sort((a, b) => {
                let aValue = a[sortConfig.key];
                let bValue = b[sortConfig.key];

                // Special handling for Location Sorting
                if (sortConfig.key === 'location') {
                    // Strategy: Use the name of the first location found
                    const getFirstLocName = (item) => {
                        if (item.locations && item.locations.length > 0) return item.locations[0].name;
                        if (item.variants && item.variants.length > 0) {
                            // Find first variant with a location
                            const vWithLoc = item.variants.find(v => v.locations && v.locations.length > 0);
                            return vWithLoc ? vWithLoc.locations[0].name : '';
                        }
                        return '';
                    };
                    aValue = getFirstLocName(a);
                    bValue = getFirstLocName(b);
                }
                else if (sortConfig.key === 'quantity' || sortConfig.key === 'price') {
                    aValue = Number(aValue);
                    bValue = Number(bValue);
                }
                else {
                    aValue = aValue ? aValue.toString().toLowerCase() : '';
                    bValue = bValue ? bValue.toString().toLowerCase() : '';
                }

                if (aValue < bValue) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [filteredProducts, sortConfig]);

    const getSortIcon = (columnName) => {
        if (sortConfig.key !== columnName) {
            return <ArrowUpDown className="w-3 h-3 ml-1 text-gray-400" />;
        }
        return sortConfig.direction === 'asc' ?
            <ChevronUp className="w-3 h-3 ml-1 text-blue-500" /> :
            <ChevronDown className="w-3 h-3 ml-1 text-blue-500" />;
    };

    const isAdmin = user?.role === 'admin';
    const canEdit = user?.role === 'admin' || user?.role === 'event_manager';
    const canDelete = user?.role === 'admin';

    const getProductTypeBadge = (type) => {
        if (type === 'rental') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-bold bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-400 uppercase tracking-wide">
                    Alquiler
                </span>
            );
        }
        if (type === 'consumable') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400 uppercase tracking-wide">
                    Consumible
                </span>
            );
        }
        if (type === 'sale') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-400 uppercase tracking-wide">
                    Venta
                </span>
            );
        }
        return null;
    };

    // Helper counts
    const countConsumables = products.filter(p => p.product_type === 'sale' || p.product_type === 'consumable').length;
    const countMachinery = products.filter(p => p.product_type === 'rental').length;

    return (
        <Layout>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Inventario</h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">Gestión centralizada de stock</p>
                </div>
                {isAdmin && (
                    <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            accept=".csv"
                            className="hidden"
                        />
                        <button
                            onClick={handleImportClick}
                            className="flex-1 sm:flex-none flex justify-center items-center px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg shadow-sm transition-all"
                            disabled={loading}
                        >
                            <FileDown className="w-4 h-4 mr-1.5" />
                            Importar
                        </button>
                        <button
                            onClick={handleExport}
                            className="flex-1 sm:flex-none flex justify-center items-center px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg shadow-sm transition-all"
                        >
                            <FileDown className="w-4 h-4 mr-1.5" />
                            Exportar
                        </button>
                        <Link
                            to="/inventory/add"
                            className="w-full sm:w-auto flex justify-center items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-sm transition-all shadow-blue-200 dark:shadow-none"
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            Añadir Producto
                        </Link>
                    </div>
                )}
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                {/* TABS SEGMENTATION */}
                <div className="flex border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                    <button
                        onClick={() => setActiveTab('sale')}
                        className={`flex-1 py-4 text-center text-sm font-bold uppercase tracking-wide transition-all relative ${activeTab === 'sale'
                            ? 'text-blue-600 bg-blue-50/50 dark:bg-blue-900/10'
                            : 'text-gray-500 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-700/30'
                            }`}
                    >
                        Consumibles (Venta)
                        <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${activeTab === 'sale' ? 'bg-blue-100 text-blue-700 dark:bg-blue-800 dark:text-blue-200' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                            }`}>
                            {countConsumables}
                        </span>
                        {activeTab === 'sale' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600"></div>
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('rental')}
                        className={`flex-1 py-4 text-center text-sm font-bold uppercase tracking-wide transition-all relative ${activeTab === 'rental'
                            ? 'text-blue-600 bg-blue-50/50 dark:bg-blue-900/10'
                            : 'text-gray-500 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-700/30'
                            }`}
                    >
                        Maquinaria (Alquilable)
                        <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${activeTab === 'rental' ? 'bg-blue-100 text-blue-700 dark:bg-blue-800 dark:text-blue-200' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                            }`}>
                            {countMachinery}
                        </span>
                        {activeTab === 'rental' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600"></div>
                        )}
                    </button>
                </div>

                {/* FILTERS & SEARCH */}
                <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row gap-4 bg-white dark:bg-gray-800 items-center justify-between">
                    {/* Search Input */}
                    <div className="relative flex-1 w-full">
                        <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder={`Buscar en ${activeTab === 'sale' ? 'Consumibles' : 'Maquinaria'}...`}
                            className="w-full pl-12 pr-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    {/* Status Filter */}
                    <div className="w-full sm:w-48 shrink-0">
                        <select
                            className="w-full p-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-700 dark:text-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none cursor-pointer font-medium"
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value)}
                        >
                            <option value="all">Todo el Stock</option>
                            <option value="normal">✅ Normal</option>
                            <option value="low">⚠️ Stock Bajo</option>
                            <option value="out">🛑 Sin Stock</option>
                        </select>
                    </div>
                </div>

                {/* MOBILE CARD VIEW (< md) */}
                <div className="md:hidden bg-gray-50 dark:bg-gray-900/50 p-3 space-y-3">
                    {loading ? (
                        <div className="text-center py-12 text-gray-500 text-sm">Cargando inventario...</div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <Package className="w-12 h-12 text-gray-300 mb-3" />
                            <p className="text-gray-900 dark:text-white font-medium">No se encontraron productos</p>
                            <p className="text-xs text-gray-500 mt-1">Ajusta los filtros</p>
                        </div>
                    ) : (
                        sortedProducts.map((product) => {
                            const isExpanded = expandedRows.has(product.id);
                            return (
                                <div
                                    key={product.id}
                                    className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-200 dark:border-gray-700 transition-all"
                                >
                                    {/* Header: Name + Stock Badge */}
                                    <div
                                        onClick={() => toggleRow(product.id)}
                                        className="flex justify-between items-start mb-3 cursor-pointer"
                                    >
                                        <div className="flex-1 mr-3 min-w-0">
                                            <h3 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                                                {product.name}
                                            </h3>
                                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                                {getProductTypeBadge(product.product_type || 'rental')}
                                                {product.has_variants && (
                                                    <span className="text-[10px] text-gray-500 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-600">
                                                        {product.variants?.length} vars
                                                    </span>
                                                )}
                                                {/* Location Cell (Mobile) */}
                                                <div className="mt-1">
                                                    <LocationCell locations={product.locations || []} />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0 flex flex-col items-end">
                                            <span className={`
                                                inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-sm font-bold shadow-sm
                                                ${product.quantity <= (product.min_stock !== undefined ? product.min_stock : 5)
                                                    ? 'bg-red-50 text-red-600 border border-red-100 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/30'
                                                    : 'bg-green-50 text-green-700 border border-green-100 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900/30'
                                                }
                                            `}>
                                                {formatStock(product.quantity, product.base_unit || 'unit')}
                                            </span>
                                            {product.has_variants && (
                                                <div className="mt-2 text-gray-400">
                                                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Expanded Variants List */}
                                    {isExpanded && product.has_variants && (
                                        <div className="mt-3 bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-100 dark:border-gray-700 animate-fadeIn">
                                            <p className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Variantes</p>
                                            <div className="space-y-2">
                                                {product.variants?.map((variant) => (
                                                    <div
                                                        key={variant.id}
                                                        className="flex flex-col bg-white dark:bg-gray-800 p-2 rounded border border-gray-100 dark:border-gray-700 text-sm active:bg-blue-50 dark:active:bg-gray-700 transition-colors cursor-pointer"
                                                        onClick={() => openDrawer(variant)}
                                                    >
                                                        <div className="flex justify-between items-center mb-2">
                                                            <div>
                                                                <div className="font-medium text-gray-900 dark:text-white">{variant.name}</div>
                                                                <div className="text-[10px] text-gray-400">{variant.sku || 'No SKU'}</div>
                                                            </div>
                                                            <div className="flex items-center gap-3">
                                                                <span className="font-bold text-gray-700 dark:text-gray-300">
                                                                    {(() => {
                                                                        const vStock = variant.stock || {};
                                                                        const total = (vStock.almacen1 || 0) + (vStock.almacen2 || 0);
                                                                        return formatStock(total, product.base_unit || 'unit');
                                                                    })()}
                                                                </span>
                                                                {canEdit && (
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); setAdjustmentVariant(variant); }}
                                                                        className="p-1.5 text-blue-600 bg-blue-50 dark:bg-blue-900/20 rounded active:bg-blue-100"
                                                                    >
                                                                        <ArrowUpDown className="w-3.5 h-3.5" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Mobile Stock Breakdown Badges */}
                                                        <div className="flex flex-wrap gap-2">
                                                            {['almacen1', 'almacen2'].map(whKey => {
                                                                const qty = variant.stock?.[whKey] || 0;
                                                                if (qty <= 0) return null;

                                                                const locs = variant.locations?.filter(l => l.warehouse === whKey && l.quantity > 0) || [];

                                                                let locDisplay = '';
                                                                if (locs.length > 0) {
                                                                    const firstLoc = locs[0].name;
                                                                    const remaining = locs.length - 1;
                                                                    locDisplay = remaining > 0 ? `${firstLoc} (+${remaining})` : firstLoc;
                                                                }

                                                                const badgeLabel = locDisplay
                                                                    ? `${whKey === 'almacen1' ? 'A1' : 'A2'}: ${formatStock(qty, product.base_unit || 'unit')} (${locDisplay})`
                                                                    : `${whKey === 'almacen1' ? 'A1' : 'A2'}: ${formatStock(qty, product.base_unit || 'unit')}`;

                                                                return (
                                                                    <span key={whKey} className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700 border border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600">
                                                                        {badgeLabel}
                                                                    </span>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Actions Footer */}
                                    {canEdit && (
                                        <div className="border-t border-gray-50 dark:border-gray-700 mt-3 pt-3 flex justify-end gap-2">
                                            {/* Location Manager Button (Mobile) */}
                                            {!product.has_variants && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setLocationModalItem(product); }}
                                                    className="px-3 py-1.5 bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-lg text-xs font-bold flex items-center border border-gray-200 dark:border-gray-600 active:bg-gray-100"
                                                >
                                                    <MapPin className="w-3.5 h-3.5 mr-1.5" /> UBICAR
                                                </button>
                                            )}
                                            <Link
                                                to={`/inventory/edit/${product.id}`}
                                                className="px-3 py-1.5 bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-lg text-xs font-bold flex items-center border border-gray-200 dark:border-gray-600 active:bg-gray-100"
                                            >
                                                <Edit2 className="w-3.5 h-3.5 mr-1.5" /> EDITAR
                                            </Link>
                                            {canDelete && (
                                                <button
                                                    onClick={() => handleDelete(product.id)}
                                                    className="p-1.5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg active:bg-red-100 border border-red-100 dark:border-red-900/30"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* DESKTOP TABLE VIEW (>= md) */}
                <div className="overflow-x-auto hidden md:block">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/50 dark:bg-gray-900/50 border-b border-gray-100 dark:border-gray-700">
                                <th className="px-6 py-4 w-10"></th>
                                <th onClick={() => handleSort('name')} className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 dark:hover:text-gray-300 select-none group">
                                    <div className="flex items-center">Producto {getSortIcon('name')}</div>
                                </th>
                                <th onClick={() => handleSort('location')} className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 dark:hover:text-gray-300 select-none group">
                                    <div className="flex items-center">Ubicación {getSortIcon('location')}</div>
                                </th>
                                <th onClick={() => handleSort('quantity')} className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center cursor-pointer hover:text-gray-700 dark:hover:text-gray-300 select-none group">
                                    <div className="flex items-center justify-center">Total {getSortIcon('quantity')}</div>
                                </th>
                                {canEdit && (
                                    <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Acciones</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-800 bg-white dark:bg-gray-800">
                            {loading ? (
                                <tr>
                                    <td colSpan={canEdit ? 5 : 4} className="px-6 py-12 text-center text-gray-500">
                                        <div className="flex justify-center items-center">
                                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                                            <span className="ml-3">Cargando inventario...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredProducts.length === 0 ? (
                                <tr>
                                    <td colSpan={canEdit ? 5 : 4} className="px-6 py-12 text-center text-gray-500">
                                        <Package className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                                        <p className="text-lg font-medium">No se encontraron productos</p>
                                        <p className="text-sm">Intenta ajustar los filtros de búsqueda</p>
                                    </td>
                                </tr>
                            ) : (
                                sortedProducts.map((product) => {
                                    const isExpanded = expandedRows.has(product.id);

                                    return (
                                        <React.Fragment key={product.id}>
                                            <tr
                                                className={`group hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors ${isExpanded ? 'bg-gray-50 dark:bg-gray-800/80' : ''}`}
                                                onClick={() => toggleRow(product.id)}
                                            >
                                                {/* Toggle Icon */}
                                                <td className="px-6 py-4 cursor-pointer">
                                                    {isExpanded ? (
                                                        <ChevronDown className="w-4 h-4 text-gray-400" />
                                                    ) : (
                                                        <ChevronRight className="w-4 h-4 text-gray-400" />
                                                    )}
                                                </td>
                                                {/* Product Name & Type */}
                                                <td className="px-6 py-6 cursor-pointer">
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-gray-900 dark:text-white text-base mb-1.5">{product.name}</span>
                                                        <div className="flex items-center gap-2">
                                                            {getProductTypeBadge(product.product_type || 'rental')}
                                                            {product.has_variants && (
                                                                <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                                                                    {product.variants?.length} variantes
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                {/* Location */}
                                                <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-300 cursor-pointer">
                                                    <LocationCell locations={product.locations || []} />
                                                </td>
                                                {/* Stock Semaphore (Total) */}
                                                <td className="px-6 py-4 cursor-pointer">
                                                    <div className="flex justify-center">
                                                        <span className={`
                                                            inline-flex items-center justify-center min-w-[3rem] px-3 py-1 rounded-full text-sm font-bold
                                                            ${product.quantity <= (product.min_stock !== undefined ? product.min_stock : 5)
                                                                ? 'bg-red-50 text-red-600 border border-red-100 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/30'
                                                                : 'bg-green-50 text-green-700 border border-green-100 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900/30'
                                                            }
                                                        `}>
                                                            {formatStock(product.quantity, product.base_unit || 'unit')}
                                                        </span>
                                                    </div>
                                                </td>
                                                {/* Actions (Parent) */}
                                                {canEdit && (
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="flex justify-end gap-6 transition-all duration-200">
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleEditProduct(product);
                                                                }}
                                                                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                                title="Editar"
                                                            >
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleDelete(product.id);
                                                                }}
                                                                className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                                title="Eliminar"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                            {/* Button to toggle expansion */}
                                                            <button
                                                                onClick={(e) => toggleRow(product.id, e)}
                                                                className="p-2 text-gray-400 hover:text-gray-600 rounded-lg transition-colors"
                                                            >
                                                                {expandedRows.has(product.id) ? (
                                                                    <ChevronUp className="w-4 h-4" />
                                                                ) : (
                                                                    <ChevronDown className="w-4 h-4" />
                                                                )}
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>

                                            {/* EXPANDED ROW: VARIANTS */}
                                            {
                                                isExpanded && product.variants?.map((variant) => (
                                                    <tr
                                                        key={variant.id}
                                                        className="bg-gray-100/50 dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-200/50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer group/variant"
                                                        onClick={() => openDrawer(variant)}
                                                    >
                                                        <td className="px-6 py-4"></td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex items-center gap-2 pl-4 border-l-2 border-gray-200 dark:border-gray-600">
                                                                <CornerDownRight className="w-3.5 h-3.5 text-gray-400 group-hover/variant:text-blue-500" />
                                                                <div className="pl-10">
                                                                    <p className="text-base font-medium text-gray-700 dark:text-gray-300 group-hover/variant:text-blue-600 dark:group-hover/variant:text-blue-400 transition-colors">
                                                                        {variant.name || 'Variante'}
                                                                    </p>
                                                                    <span className="text-xs text-gray-400 font-mono block">
                                                                        SKU: {variant.sku || '---'}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-3 text-xs text-gray-500">
                                                            <LocationCell locations={variant.locations || []} />
                                                        </td>
                                                        <td className="px-6 py-3">
                                                            {/* Variant Stock Breakdown */}
                                                            <div className="flex flex-col items-center gap-1">
                                                                <div className="text-sm font-bold text-gray-700 dark:text-gray-300">
                                                                    {(() => {
                                                                        const vStock = variant.stock || {};
                                                                        const total = (vStock.almacen1 || 0) + (vStock.almacen2 || 0);
                                                                        return formatStock(total, product.base_unit || 'unit');
                                                                    })()}
                                                                </div>
                                                                <div className="flex gap-1">

                                                                    <span className="text-[10px] bg-white dark:bg-gray-900 px-1 py-0.5 rounded border border-gray-200 dark:border-gray-700 text-gray-500">
                                                                        A1: {variant.stock?.almacen1 || 0}
                                                                    </span>
                                                                    <span className="text-[10px] bg-white dark:bg-gray-900 px-1 py-0.5 rounded border border-gray-200 dark:border-gray-700 text-gray-500">
                                                                        A2: {variant.stock?.almacen2 || 0}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        {canEdit && (
                                                            <td className="px-6 py-6 whitespace-nowrap text-right text-sm font-medium">
                                                                <div onClick={(e) => e.stopPropagation()} className="flex justify-end space-x-5">
                                                                    {/* New Adjust Button */}
                                                                    <button
                                                                        onClick={() => setAdjustmentVariant(variant)}
                                                                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                                                                        title="Ajuste de Stock (Balanza)"
                                                                    >
                                                                        <ArrowUpDown className="w-4 h-4" />
                                                                    </button>

                                                                    {/* Location Pin for Variants */}
                                                                    <button
                                                                        onClick={() => setLocationModalItem(variant)}
                                                                        className="p-2 text-gray-400 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-colors"
                                                                        title="Gestionar Ubicaciones"
                                                                    >
                                                                        <MapPin className="w-4 h-4" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))
                                            }
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div >

            {/* --- MODAL RENDERING --- */}
            {
                locationModalItem && (
                    <LocationManagerModal
                        item={locationModalItem}
                        onClose={() => setLocationModalItem(null)}
                        onSuccess={() => {
                            // fetchProducts(); // Subscription handles it
                        }}
                    />
                )
            }
            {
                adjustmentVariant && (
                    <StockAdjustmentModal
                        variant={adjustmentVariant}
                        onClose={() => setAdjustmentVariant(null)}
                        onSuccess={() => {
                            // fetchProducts(); // Subscription handles it
                        }}
                    />
                )
            }
            {/* VARIANT DETAIL DRAWER */}

        </Layout >
    );
};

export default Inventory;
