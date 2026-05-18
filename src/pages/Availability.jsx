
import React, { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { getAllProducts } from '../services/productService';
import { getAllRentals } from '../services/rentalService';
import { normalizeText } from '../utils/textUtils';
import { Calendar as CalendarIcon, Filter, AlertTriangle, CheckCircle, Package, Info, Search, X, ChevronRight } from 'lucide-react';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';

const Availability = () => {
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [hideSufficient, setHideSufficient] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortOrder, setSortOrder] = useState('default');

    // Data State
    const [products, setProducts] = useState([]);
    const [rentals, setRentals] = useState([]);
    const [loading, setLoading] = useState(true);

    // Modal State
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedStockDetails, setSelectedStockDetails] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const [productsData, rentalsData] = await Promise.all([
                    getAllProducts(),
                    getAllRentals()
                ]);
                // Filter only rental products
                // Filter only rental products (Robust check for camelCase or snake_case)
                setProducts(productsData.filter(p => {
                    const type = p.productType || p.product_type;
                    return type === 'rental';
                }));
                // setRentals(rentalsData); // Keep this
                setRentals(rentalsData);
            } catch (error) {
                console.error("Error fetching availability data:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    // 1. Flatten Products & Variants for List
    const flattenedItems = React.useMemo(() => {
        const items = [];
        products.forEach(p => {
            if (p.variants && p.variants.length > 0) {
                // Add a row for each variant
                p.variants.forEach(v => {
                    const totalVariantStock = (v.stock?.almacen0 || 0) + (v.stock?.almacen1 || 0) + (v.stock?.almacen2 || 0);
                    items.push({
                        id: v.id, // Variant ID
                        isVariant: true,
                        productId: p.id,
                        name: v.name,
                        parentName: p.name,
                        sku: v.sku || p.sku,
                        imageUrl: p.imageUrl,
                        totalStock: totalVariantStock,
                        fullSearchName: `${p.name} ${v.name} ${v.sku} ${p.sku}`.toLowerCase()
                    });
                });
            } else {
                // Add single row for product
                items.push({
                    id: p.id, // Product ID
                    isVariant: false,
                    productId: p.id,
                    name: p.name,
                    parentName: null, // No parent name needed, it's the main name
                    sku: p.sku,
                    imageUrl: p.imageUrl,
                    totalStock: p.quantity, // Pre-calculated in service
                    fullSearchName: `${p.name} ${p.sku}`.toLowerCase()
                });
            }
        });
        return items;
    }, [products]);

    // 2. Calculate Stock for an Item (Variant or Product)
    const calculateStock = (item) => {
        // Filter active rentals overlapping with selectedDate
        const activeRentals = rentals.filter(rental => {
            if (rental.status === 'completed' || rental.status === 'review') return false;
            return rental.startDate <= selectedDate && rental.endDate >= selectedDate;
        });

        let reserved = 0;
        const reservingRentals = [];

        activeRentals.forEach(rental => {
            // Find valid item in rental
            const rentalItem = rental.items?.find(ri => {
                if (item.isVariant) {
                    return ri.variantId === item.id;
                } else {
                    return ri.productId === item.id;
                }
            });

            if (rentalItem) {
                reserved += rentalItem.quantity;
                reservingRentals.push({
                    id: rental.id,
                    eventName: rental.eventName,
                    clientName: rental.clientName,
                    quantity: rentalItem.quantity
                });
            }
        });

        // 3. Subtract Broken Machinery
        let broken = 0;
        try {
            const storedIncidents = localStorage.getItem('broken_machinery_incidents');
            if (storedIncidents) {
                const incidents = JSON.parse(storedIncidents);
                broken = incidents
                    .filter(i => {
                        // Check match
                        if (item.isVariant) return i.variantId === item.id && i.status !== 'resolved';
                        return i.productId === item.id && i.status !== 'resolved';
                    })
                    .reduce((sum, i) => sum + (parseInt(i.quantity) || 0), 0);
            }
        } catch (e) {
            console.error("Error reading broken machinery incidents", e);
        }

        const available = (item.totalStock || 0) - reserved - broken;
        return { reserved, available, reservingRentals, broken };
    };

    const processedProducts = flattenedItems.map(item => {
        const { reserved, available, reservingRentals, broken } = calculateStock(item);
        return { ...item, reserved, available, reservingRentals, broken };
    }).filter(p => {
        // Filter by Search Term
        if (searchTerm) {
            if (!normalizeText(p.fullSearchName).includes(normalizeText(searchTerm))) return false;
        }

        // Filter by Toggle
        if (hideSufficient) {
            return p.available <= 0;
        }
        return true;
    }).sort((a, b) => {
        if (sortOrder === 'desc') {
            return b.reserved - a.reserved;
        } else if (sortOrder === 'asc') {
            return a.reserved - b.reserved;
        }
        return 0; // default order
    });

    const openDetails = (product) => {
        if (product.reserved > 0) {
            setSelectedStockDetails(product);
            setModalOpen(true);
        }
    };

    return (
        <Layout>
            <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight flex items-center">
                        <CalendarIcon className="w-8 h-8 mr-3 text-blue-600" />
                        Previsión de Stock
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">
                        Consulta disponibilidad y conflictos de stock por fecha.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center gap-3">
                        <label className="text-base font-medium text-gray-700 dark:text-gray-300">Fecha:</label>
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="h-12 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white text-base rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full px-4"
                        />
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col min-h-[600px]">

                {/* Toolbar: Search, Sort and Filters */}
                {/* Toolbar: Search, Sort and Filters */}
                <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex flex-col md:flex-row justify-between items-center gap-6">

                    {/* Left: Checkbox Toggle */}
                    <div className="flex items-center order-2 md:order-1">
                        <label className="inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={hideSufficient}
                                onChange={(e) => setHideSufficient(e.target.checked)}
                            />
                            <div className="relative w-12 h-7 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
                            <span className="ms-3 text-base font-medium text-gray-900 dark:text-gray-300">
                                Ocultar Stock Suficiente
                            </span>
                        </label>
                    </div>

                    {/* Right: Search & Sort Tools */}
                    <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto order-1 md:order-2">
                        {/* Search */}
                        <div className="relative flex-grow sm:flex-grow-0">
                            <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400" />
                            <input
                                type="text"
                                placeholder="🔍 Buscar producto..."
                                className="h-12 pl-12 pr-4 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-base text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 w-full sm:w-72"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-4 top-3.5 text-gray-400 hover:text-gray-600"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            )}
                        </div>

                        {/* Sort */}
                        <div className="relative">
                            <select
                                value={sortOrder}
                                onChange={(e) => setSortOrder(e.target.value)}
                                className="h-12 pl-4 pr-10 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-base text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 w-full sm:w-auto cursor-pointer"
                            >
                                <option value="default">Por defecto</option>
                                <option value="desc">📉 Mayor nº Reservas</option>
                                <option value="asc">📈 Menor nº Reservas</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1">

                    {/* MOBILE CARD VIEW (md:hidden) */}
                    <div className="md:hidden p-4 space-y-4">
                        {loading ? (
                            <div className="text-center py-8 text-gray-500">Calculando disponibilidad...</div>
                        ) : processedProducts.length === 0 ? (
                            <div className="text-center py-8 text-gray-500 italic">No hay resultados.</div>
                        ) : (
                            processedProducts.map(product => {
                                // Determine border color based on availability
                                let borderColorClass = 'border-gray-200'; // Default/Zero
                                if (product.available > 0) borderColorClass = 'border-emerald-500';
                                if (product.available < 0) borderColorClass = 'border-red-500';

                                return (
                                    <div key={product.id} className={`bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden border-l-[4px] ${borderColorClass}`}>
                                        <div className="p-4">
                                            {/* Header */}
                                            <div className="flex items-start justify-between mb-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center text-xl overflow-hidden shadow-inner">
                                                        {product.imageUrl ? (
                                                            <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <span>📦</span>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">
                                                            {product.parentName ? (
                                                                <>
                                                                    <span className="text-gray-500 dark:text-gray-400 font-normal">{product.parentName}</span>
                                                                    <span className="mx-1 text-gray-300">/</span>
                                                                    {product.name}
                                                                </>
                                                            ) : (
                                                                product.name
                                                            )}
                                                        </h3>
                                                        <p className="text-xs text-gray-500 font-mono mt-0.5">{product.sku}</p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Stats Grid */}
                                            <div className="grid grid-cols-3 gap-2 bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                                                {/* Total */}
                                                <div className="flex flex-col items-center">
                                                    <span className="text-[10px] uppercase text-gray-400 font-semibold tracking-wider">Total</span>
                                                    <span className="text-lg font-bold text-gray-700 dark:text-gray-300">{product.totalStock || 0}</span>
                                                </div>

                                                {/* Reserved */}
                                                <div className="flex flex-col items-center border-l border-r border-gray-200 dark:border-gray-600 px-2 relative">
                                                    <span className="text-[10px] uppercase text-blue-500 font-semibold tracking-wider">Reserv.</span>
                                                    <button
                                                        onClick={() => openDetails(product)}
                                                        disabled={product.reserved === 0}
                                                        className={`text-lg font-bold ${product.reserved > 0 ? 'text-blue-600 hover:text-blue-800 underline decoration-dotted' : 'text-gray-400'}`}
                                                    >
                                                        {product.reserved}
                                                    </button>
                                                </div>

                                                {/* Available */}
                                                <div className="flex flex-col items-center">
                                                    <span className="text-[10px] uppercase text-gray-400 font-semibold tracking-wider">Disp.</span>
                                                    <span className={`text-lg font-bold ${product.available < 0 ? 'text-red-500' : product.available === 0 ? 'text-orange-500' : 'text-emerald-500'}`}>
                                                        {product.available}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Footer Status Text (Optional, implies status) */}
                                            <div className="mt-3 text-right">
                                                {product.available < 0 ? (
                                                    <span className="text-xs font-bold text-red-500 flex items-center justify-end">
                                                        <AlertTriangle className="w-3 h-3 mr-1" /> OVERBOOKING
                                                    </span>
                                                ) : product.available === 0 ? (
                                                    <span className="text-xs font-bold text-orange-400">AGOTADO</span>
                                                ) : (
                                                    <span className="text-xs font-bold text-emerald-500">DISPONIBLE</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>


                    {/* DESKTOP TABLE VIEW (hidden md:block) */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 uppercase text-xs font-semibold tracking-wider">
                                <tr>
                                    <th className="px-6 py-4">Producto</th>
                                    <th className="px-6 py-4 text-center">Total Físico</th>
                                    <th className="px-6 py-4 text-center">Reservado</th>
                                    <th className="px-6 py-4 text-center">Disponible</th>
                                    <th className="px-6 py-4 text-center">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {loading ? (
                                    <tr>
                                        <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                                            Calculando disponibilidad...
                                        </td>
                                    </tr>
                                ) : processedProducts.length === 0 ? (
                                    <tr>
                                        <td colSpan="5" className="px-6 py-12 text-center text-gray-500 italic">
                                            No hay productos que coincidan con los criterios.
                                        </td>
                                    </tr>
                                ) : (
                                    processedProducts.map((product) => (
                                        <tr key={product.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                                            <td className="px-6 py-5">
                                                <div className="flex items-center">
                                                    <div className="flex-shrink-0 h-12 w-12 bg-gray-100 dark:bg-gray-700 rounded-xl flex items-center justify-center text-3xl overflow-hidden border border-gray-200 dark:border-gray-600">
                                                        {product.imageUrl ? (
                                                            <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                                                        ) : (
                                                            <span>📦</span>
                                                        )}
                                                    </div>
                                                    <div className="ml-4">
                                                        <div className="text-base font-bold text-gray-900 dark:text-white">
                                                            {product.parentName ? (
                                                                <>
                                                                    <span className="text-gray-500 dark:text-gray-400 font-normal">{product.parentName}</span>
                                                                    <span className="mx-1 text-gray-300">/</span>
                                                                    {product.name}
                                                                </>
                                                            ) : (
                                                                product.name
                                                            )}
                                                        </div>
                                                        <div className="text-sm text-gray-500 dark:text-gray-400 font-mono mt-0.5">{product.sku}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 text-center">
                                                <span className="text-lg font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-3 py-1 rounded-lg">
                                                    {product.totalStock}
                                                </span>
                                            </td>
                                            <td className="px-6 py-5 text-center">
                                                {product.reserved > 0 ? (
                                                    <button
                                                        onClick={() => openDetails(product)}
                                                        className="group flex items-center justify-center mx-auto text-lg font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                                    >
                                                        {product.reserved}
                                                        <Info className="w-4 h-4 ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                    </button>
                                                ) : (
                                                    <span className="text-lg font-bold text-gray-300 dark:text-gray-600">0</span>
                                                )}
                                            </td>
                                            <td className="px-6 py-5 text-center">
                                                <div className="flex justify-center">
                                                    <span className={`inline-flex items-center px-3 py-1 rounded-lg text-lg font-bold border 
                                                    ${product.available > 0
                                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800'
                                                            : product.available === 0
                                                                ? 'bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400 border-orange-100 dark:border-orange-800'
                                                                : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400 border-red-100 dark:border-red-800'
                                                        }`}>
                                                        {product.available}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 text-center">
                                                {product.available > 5 ? (
                                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-800">
                                                        🟢 Stock Alto
                                                    </span>
                                                ) : product.available > 0 ? (
                                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800">
                                                        🟡 Stock Bajo
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800">
                                                        🔴 {product.available < 0 ? 'OVERBOOKING' : 'AGOTADO'}
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Details Modal */}
                    {modalOpen && selectedStockDetails && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6 animate-fadeIn relative">
                                <button
                                    onClick={() => setModalOpen(false)}
                                    className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                >
                                    <X className="w-5 h-5" />
                                </button>

                                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1">
                                    Detalles de Reserva
                                </h3>
                                <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                                    {selectedStockDetails.name} <span className="text-gray-400">({selectedStockDetails.sku})</span>
                                </p>

                                <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                                    {selectedStockDetails.reservingRentals.map((rental, idx) => (
                                        <div key={idx} className="flex justify-between items-center p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                                            <div>
                                                <p className="font-semibold text-gray-800 dark:text-white text-sm">{rental.eventName}</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400">{rental.clientName}</p>
                                            </div>
                                            <span className="font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded text-sm">
                                                x{rental.quantity}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center text-sm">
                                    <span className="text-gray-500">Total Reservado:</span>
                                    <span className="font-bold text-gray-900 dark:text-white text-lg">
                                        {selectedStockDetails.reserved}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Layout>
    );
};

export default Availability;
