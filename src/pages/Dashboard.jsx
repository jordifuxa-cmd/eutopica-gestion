import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { getAllProducts } from '../services/productService';
import { getHistory } from '../services/historyService';
import { getAllRentals } from '../services/rentalService';
import { useNavigate } from 'react-router-dom';
import { formatStock } from '../utils/stockFormatter';
import {
    Package,
    AlertTriangle,
    TrendingUp,
    DollarSign,
    ArrowUpRight,
    ArrowDownLeft,
    ArrowRightLeft,
    Calendar,
    Clock,
    CheckCircle2,
    Eye,
    EyeOff
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';

const Dashboard = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [stats, setStats] = useState({
        totalProducts: 0,
        lowStock: 0,
        totalValue: 0,
        totalItems: 0,
        totalCategories: 0
    });
    const [recentActivity, setRecentActivity] = useState([]);
    const [loading, setLoading] = useState(true);

    const [expandedCard, setExpandedCard] = useState(null);
    const [lowStockItems, setLowStockItems] = useState([]);
    const [showInventoryValue, setShowInventoryValue] = useState(false);

    // Confetti Palette
    const COLORS = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981'];

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const products = await getAllProducts();
                const lowStock = products.filter(p => p.quantity <= p.minStock);
                setLowStockItems(lowStock);

                const totalValue = products.reduce((total, product) => {
                    // Start checking for variants as per user instruction
                    if (product.variants && Array.isArray(product.variants)) {
                        const productVal = product.variants.reduce((varTotal, variant) => {
                            const price = parseFloat(variant.price) || 0;
                            let stock = 0;

                            // Check stock structure: Object (multi-warehouse) vs Number
                            if (variant.stock && typeof variant.stock === 'object') {
                                stock = Object.values(variant.stock).reduce((sum, val) => sum + (Number(val) || 0), 0);
                            } else {
                                // Fallback to safe stock/quantity field
                                stock = Number(variant.stock || variant.quantity || 0);
                            }

                            return varTotal + (stock * price);
                        }, 0);
                        return total + productVal;
                    }
                    // Fallback for non-variant products (legacy)
                    return total + ((product.quantity || 0) * (product.price || 0));
                }, 0);
                const totalItems = products.reduce((acc, curr) => acc + curr.quantity, 0);
                const totalCategories = new Set(products.map(p => p.category).filter(Boolean)).size;

                // Calculate Stock Distribution
                const stockDistribution = products.reduce((acc, curr) => {
                    acc.almacen0 += (curr.stock?.almacen0 || 0);
                    acc.almacen1 += (curr.stock?.almacen1 || 0);
                    acc.almacen2 += (curr.stock?.almacen2 || 0);
                    return acc;
                }, { almacen0: 0, almacen1: 0, almacen2: 0 });

                // Calculate Top 5 Products
                const topProducts = [...products]
                    .sort((a, b) => b.quantity - a.quantity)
                    .slice(0, 5)
                    .map(p => ({ name: p.name, quantity: p.quantity }));

                const rentals = await getAllRentals();
                // Add history fetch
                const historyData = await getHistory();

                // Calculate Rental Stats
                const activeRentals = rentals.filter(r => r.status === 'active' || r.status === 'dispatched').length;

                // Calculate Returns Today
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const returnsToday = rentals.filter(r => {
                    // Consider active, dispatched, or pending rentals that end today
                    if (['active', 'dispatched', 'pending'].includes(r.status) && r.endDate) {
                        try {
                            const end = r.endDate.toDate ? r.endDate.toDate() : new Date(r.endDate);
                            end.setHours(0, 0, 0, 0);
                            return end.getTime() === today.getTime();
                        } catch (e) { return false; }
                    }
                    return false;
                }).length;

                const overdueRentals = rentals.filter(r => {
                    if (r.status === 'completed' || !r.endDate) return false;
                    const end = new Date(r.endDate);
                    return end < today;
                }).length;

                const totalAlerts = lowStock.length + overdueRentals;

                // Calculate Park Status (Available vs Rented) - EXCLUDING CONSUMABLES
                const rentalProducts = products.filter(p => p.productType !== 'consumable');
                const totalRentalStock = rentalProducts.reduce((acc, curr) => acc + curr.quantity, 0);

                let rentedItemsCount = 0;
                rentals.forEach(r => {
                    if (r.status === 'active' || r.status === 'review') {
                        if (r.items) {
                            r.items.forEach(item => {
                                if (item.productType !== 'consumable') {
                                    rentedItemsCount += (item.quantity || 1);
                                }
                            });
                        }
                    }
                });

                const parkStatus = [
                    { name: 'Disponible', value: totalRentalStock },
                    { name: 'Alquilado', value: rentedItemsCount }
                ];

                // Upcoming Departures (Pending)
                const upcomingDepartures = (Array.isArray(rentals) ? rentals : [])
                    .filter(r => r && r.status === 'pending' && r.startDate)
                    .sort((a, b) => {
                        try {
                            const dateA = a.startDate?.toDate ? a.startDate.toDate() : new Date(a.startDate);
                            const dateB = b.startDate?.toDate ? b.startDate.toDate() : new Date(b.startDate);
                            return dateA - dateB;
                        } catch (e) {
                            return 0;
                        }
                    })
                    .slice(0, 5);

                setStats({
                    totalProducts: products.length,
                    lowStock: lowStock.length,
                    totalValue,
                    totalItems,
                    totalCategories,
                    stockDistribution,
                    topProducts,
                    activeRentals,
                    returnsToday,
                    totalAlerts,
                    overdueRentals,
                    upcomingDepartures,
                    weeklyWorkload: calculateWeeklyWorkload(rentals),
                    topMaterialsList: calculateTopMaterials(historyData) // Use fetched history
                });

                // Set Recent Activity (First 5)
                setRecentActivity(historyData.slice(0, 5));
            } catch (error) {
                console.error("Error fetching dashboard stats:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
    }, []);

    // Helper: Calculate Weekly Workload (Next 7 Days)
    const calculateWeeklyWorkload = (rentals) => {
        const days = [];
        const today = new Date();
        const DayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

        for (let i = 0; i < 7; i++) {
            const currentDay = new Date(today);
            currentDay.setDate(today.getDate() + i);
            currentDay.setHours(0, 0, 0, 0);

            // Count active rentals for this day
            const count = rentals.filter(r => {
                if (r.status === 'completed' || r.status === 'cancelled') return false;
                if (!r.startDate || !r.endDate) return false;

                try {
                    const start = r.startDate.toDate ? r.startDate.toDate() : new Date(r.startDate);
                    const end = r.endDate.toDate ? r.endDate.toDate() : new Date(r.endDate);
                    start.setHours(0, 0, 0, 0);
                    end.setHours(23, 59, 59, 999);

                    return currentDay >= start && currentDay <= end;
                } catch (e) { return false; }
            }).length;

            days.push({
                day: DayNames[currentDay.getDay()],
                events: count,
                fullDate: currentDay // for sorting/key if needed
            });
        }
        return days;
    };

    // Helper: Calculate Top Materials (Based on All Movements)
    const calculateTopMaterials = (history) => {
        if (!Array.isArray(history)) return [];
        const materialCounts = {};

        history.forEach(entry => {
            // Count 'OUT' movements (Salidas/Alquileres)
            if (entry.type === 'OUT' || entry.type === 'out') {
                const name = entry.productName || 'Desconocido';
                if (!materialCounts[name]) {
                    materialCounts[name] = 0;
                }
                const qty = parseInt(entry.quantity) || 0;
                materialCounts[name] += qty;
            }
        });

        // Convert to array and sort
        return Object.entries(materialCounts)
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 5)
            .map((item, index) => ({
                rank: index + 1,
                name: item.name,
                count: item.count
            }));
    };

    const StatCard = ({ cardId, title, value, icon: Icon, colorClass, borderClass, subtext, onClick, isClickable }) => (
        <div
            onClick={isClickable ? onClick : undefined}
            className={`
                bg-white dark:bg-gray-800 p-4 md:p-6 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group border border-gray-100 dark:border-gray-700
                ${isClickable ? 'cursor-pointer' : ''}
            `}
        >
            <div className={`absolute top-0 left-0 w-full h-1 ${borderClass}`}></div>
            <div className="flex justify-between items-start mb-2 md:mb-4">
                <div className="flex-1 min-w-0 pr-2">
                    <p className="text-[10px] md:text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide truncate">{title}</p>
                    <h3 className="text-xl md:text-3xl font-extrabold text-gray-800 dark:text-white mt-1 truncate">{value}</h3>
                </div>
                <div className={`p-2 md:p-3 rounded-xl ${colorClass} bg-opacity-10 dark:bg-opacity-20 shrink-0`}>
                    <Icon className={`w-4 h-4 md:w-6 md:h-6 ${colorClass.replace('bg-', 'text-')}`} />
                </div>
            </div>
            {subtext && <p className="text-[10px] md:text-xs font-medium text-gray-400 truncate hidden md:block">{subtext}</p>}

            {isClickable && expandedCard === cardId && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 animate-in fade-in slide-in-from-top-2">
                    <h4 className="text-xs font-bold text-gray-500 uppercase mb-3">Stock Bajo y Alertas</h4>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-2">
                        {lowStockItems.length > 0 ? (
                            lowStockItems.map(item => (
                                <div key={item.id} className="flex justify-between items-center p-2 bg-red-50 dark:bg-red-900/10 rounded-lg border border-red-100 dark:border-red-900/20">
                                    <div>
                                        <p className="font-semibold text-sm text-gray-800 dark:text-white">{item.name}</p>
                                        <p className="text-xs text-gray-500">SKU: {item.sku}</p>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-red-600 font-bold text-sm block">{formatStock(item.quantity, item.base_unit || 'unit')}</span>
                                        <span className="text-gray-400 text-[10px]">Min: {item.minStock}</span>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <p className="text-xs text-gray-500 italic">Todo en orden.</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );

    const isAdmin = user?.role === 'admin';

    return (
        <Layout>
            <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Dashboard</h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">Visión general del estado del almacén y eventos.</p>
                </div>
                <div className="mt-4 sm:mt-0">
                    <div className="inline-flex items-center px-3 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-sm font-medium">
                        <Calendar className="w-4 h-4 mr-2" />
                        {new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 mb-4 md:mb-8">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-24 md:h-32 bg-gray-200 dark:bg-gray-700 rounded-2xl animate-pulse"></div>
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 mb-4 md:mb-8">
                    <StatCard
                        cardId="activeEvents"
                        title="Eventos Activos"
                        value={stats.activeRentals || 0}
                        icon={TrendingUp}
                        colorClass="bg-cyan-500"
                        borderClass="bg-cyan-500"
                        subtext="Equipos fuera"
                        isClickable={true}
                        onClick={() => navigate('/rentals')}
                    />
                    <StatCard
                        cardId="returnsToday"
                        title="Devoluciones Hoy"
                        value={stats.returnsToday || 0}
                        icon={ArrowDownLeft}
                        colorClass="bg-indigo-500"
                        borderClass="bg-indigo-500"
                        subtext="Previstas para hoy"
                        isClickable={true}
                        onClick={() => navigate('/rentals')}
                    />
                    <StatCard
                        cardId="lowStock"
                        title="Alertas"
                        value={stats.totalAlerts || 0}
                        icon={AlertTriangle}
                        colorClass="bg-rose-500"
                        borderClass="bg-rose-500"
                        subtext={`${stats.lowStock} Stock bajo / ${stats.overdueRentals} Retrasos`}
                        isClickable={true}
                        onClick={() => setExpandedCard(expandedCard === 'lowStock' ? null : 'lowStock')}
                    />
                    <StatCard
                        cardId="inventoryValue"
                        title="Valor Inventario"
                        value={
                            <div className="flex items-center gap-2">
                                <span>
                                    {isAdmin
                                        ? (showInventoryValue
                                            ? stats.totalValue.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
                                            : '••••••')
                                        : '---'}
                                </span>
                                {isAdmin && (
                                    showInventoryValue ? <EyeOff className="w-4 h-4 text-gray-400" /> : <Eye className="w-4 h-4 text-gray-400" />
                                )}
                            </div>
                        }
                        icon={DollarSign}
                        colorClass="bg-emerald-500"
                        borderClass="bg-emerald-500"
                        subtext={isAdmin ? (showInventoryValue ? "Total estimado" : "Haga clic para mostrar") : "Acceso restringido"}
                        isClickable={isAdmin}
                        onClick={() => setShowInventoryValue(!showInventoryValue)}
                    />
                </div>
            )}


            {/* 1. UPCOMING DEPARTURES (Top Priority) */}
            <div className="mb-8">
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col">
                    <div className="p-4 md:p-6 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-900/10 dark:to-orange-900/10 flex justify-between items-center">
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                                <Calendar className="w-5 h-5 mr-2 text-orange-500" />
                                Próximas Salidas
                            </h2>
                            <p className="text-xs text-gray-500 mt-1">Lo que tiene que salir pronto (Operativa Diaria)</p>
                        </div>
                    </div>

                    <div className="p-4 overflow-x-auto">
                        {stats.upcomingDepartures && stats.upcomingDepartures.length > 0 ? (
                            // Horizontal scroll on mobile for departures if there are many, or grid
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {stats.upcomingDepartures.map((rental) => (
                                    <div
                                        key={rental.id}
                                        onClick={() => navigate('/rentals')}
                                        className="group bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-4 hover:shadow-md hover:border-orange-200 dark:hover:border-orange-900/50 transition-all cursor-pointer relative"
                                    >
                                        <div className="absolute left-0 top-4 bottom-4 w-1 bg-orange-400 rounded-r-lg group-hover:w-1.5 transition-all"></div>
                                        <div className="pl-3">
                                            <div className="flex justify-between items-start mb-2">
                                                <h4 className="font-bold text-gray-900 dark:text-white group-hover:text-orange-600 transition-colors truncate pr-2">
                                                    {rental.eventName}
                                                </h4>
                                                <span className="text-xs font-semibold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full dark:bg-orange-900/30 dark:text-orange-400 whitespace-nowrap">
                                                    {new Date(rental.startDate).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' })}
                                                </span>
                                            </div>
                                            <div className="flex items-center text-sm text-gray-500 dark:text-gray-400 mb-2 truncate">
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                                                {rental.clientName}
                                            </div>
                                            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50 dark:border-gray-700/50">
                                                <span className="text-xs text-gray-400">{rental.items?.length || 0} items</span>
                                                <span className="bg-white/60 hover:bg-white border border-transparent hover:border-orange-100 px-3 py-1 rounded-md text-sm font-medium text-orange-600 shadow-sm transition-all flex items-center">
                                                    Ver detalles <ArrowUpRight className="w-3 h-3 ml-1" />
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-8 text-center opacity-60">
                                <p className="text-gray-500 font-medium">Sin salidas próximas</p>
                                <p className="text-xs text-gray-400 mt-1">Todo tranquilo.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* 2. NEW WIDGETS (Workload & Top Materials) */}
            {!loading && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                    {/* Widget A: Previsión de Trabajo (Weekly Workload) */}
                    <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center">
                            <BarChart className="w-5 h-5 mr-2 text-cyan-500" />
                            Previsión de Trabajo
                        </h3>
                        <div className="flex-1 min-h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats.weeklyWorkload}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.5} />
                                    <XAxis
                                        dataKey="day"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#9CA3AF', fontSize: 14 }}
                                        dy={10}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#9CA3AF', fontSize: 14 }}
                                    />
                                    <Tooltip
                                        cursor={{ fill: 'transparent' }}
                                        contentStyle={{ backgroundColor: '#1f2937', border: 'none', borderRadius: '0.5rem', color: '#fff' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                    <Bar dataKey="events" fill="#06b6d4" radius={[6, 6, 0, 0]} barSize={40} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Widget B: Top Materials */}
                    <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center">
                            <Package className="w-5 h-5 mr-2 text-purple-500" />
                            Top Materiales (Mes Actual)
                        </h3>
                        <div className="flex-1">
                            {stats.topMaterialsList && stats.topMaterialsList.length > 0 ? (
                                <div className="space-y-1">
                                    {stats.topMaterialsList.map((item) => (
                                        <div key={item.rank} className="flex items-center justify-between py-4 hover:bg-gray-50 dark:hover:bg-gray-700/30 rounded-lg px-2 transition-colors">
                                            <div className="flex items-center gap-4">
                                                <div className={`
                                                    w-8 h-8 flex items-center justify-center rounded-full font-bold text-sm
                                                    ${item.rank === 1 ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                                                        item.rank === 2 ? 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300' :
                                                            item.rank === 3 ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' :
                                                                'bg-transparent text-gray-400 border border-gray-100 dark:border-gray-700'}
                                                `}>
                                                    #{item.rank}
                                                </div>
                                                <span className="text-base font-medium text-gray-900 dark:text-white">
                                                    {item.name}
                                                </span>
                                            </div>
                                            <div className="flex items-center">
                                                <span className="text-sm font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-3 py-1 rounded-full">
                                                    {item.count} usos
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-gray-400 italic">No hay datos suficientes.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 3. RECENT ACTIVITY (Bottom, Compact) */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="p-4 md:p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">Últimos Movimientos</h2>
                    <span className="text-xs text-gray-400 hidden md:inline-block">Mostrando los últimos 5</span>
                </div>

                {/* Mobile View (Card List) */}
                <div className="md:hidden">
                    {recentActivity.length > 0 ? (
                        <div className="divide-y divide-gray-100 dark:divide-gray-700">
                            {recentActivity.slice(0, 5).map((activity) => (
                                <div key={activity.id} className="p-3 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                    <div className="flex items-start gap-3 overflow-hidden">
                                        {/* Icon Badge */}
                                        <div className={`p-1.5 rounded-lg shrink-0 ${activity.type === 'in' ? 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400' :
                                            activity.type === 'out' ? 'bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400' :
                                                'bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400'
                                            }`}>
                                            {activity.type === 'in' ? <ArrowDownLeft className="w-3.5 h-3.5" /> :
                                                activity.type === 'out' ? <ArrowUpRight className="w-3.5 h-3.5" /> :
                                                    <ArrowRightLeft className="w-3.5 h-3.5" />}
                                        </div>
                                        {/* Text Info */}
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                                                {activity.productName || 'Producto desconocido'}
                                            </p>
                                            <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                                {activity.type === 'transfer'
                                                    ? `${activity.sourceWarehouse || '?'} → ${activity.targetWarehouse || '?'}`
                                                    : activity.reason || (activity.type === 'in' ? 'Entrada manual' : 'Salida manual')}
                                            </p>
                                        </div>
                                    </div>
                                    {/* Quantity & Date */}
                                    <div className="text-right">
                                        <div className={`text-sm font-bold ${activity.type === 'in' ? 'text-green-600' :
                                            activity.type === 'out' ? 'text-red-600' : 'text-blue-600'
                                            }`}>
                                            {activity.type === 'in' ? '+' : activity.type === 'out' ? '-' : ''}{activity.quantity}
                                        </div>
                                        <div className="text-[10px] text-gray-400">
                                            {activity.timestamp?.seconds
                                                ? formatDistanceToNow(new Date(activity.timestamp.seconds * 1000), { addSuffix: true, locale: es })
                                                : 'Reciente'}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="p-6 text-center text-gray-500 italic text-sm">
                            No hay movimientos recientes
                        </div>
                    )}
                </div>

                {/* Desktop View (Table) */}
                <div className="overflow-x-auto hidden md:block">
                    <table className="w-full text-base text-left">
                        <thead className="text-sm text-gray-500 uppercase bg-gray-50 dark:bg-gray-700/50">
                            <tr>
                                <th className="px-6 py-4 font-medium">Tipo</th>
                                <th className="px-6 py-4 font-medium">Producto</th>
                                <th className="px-6 py-4 font-medium">Detalle</th>
                                <th className="px-6 py-4 font-medium text-right">Cant.</th>
                                <th className="px-6 py-4 font-medium text-right">Fecha</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {recentActivity.length > 0 ? (
                                recentActivity.slice(0, 5).map((activity) => (
                                    <tr key={activity.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                                        <td className="px-6 py-6">
                                            <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${activity.type === 'in' ? 'bg-green-50 text-green-700 border-green-100 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900/30' :
                                                activity.type === 'out' ? 'bg-red-50 text-red-700 border-red-100 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/30' :
                                                    'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-900/30'
                                                }`}>
                                                {activity.type === 'in' ? <ArrowDownLeft className="w-3 h-3 mr-1" /> :
                                                    activity.type === 'out' ? <ArrowUpRight className="w-3 h-3 mr-1" /> :
                                                        <ArrowRightLeft className="w-3 h-3 mr-1" />}
                                                {activity.type === 'in' ? 'Entrada' : activity.type === 'out' ? 'Salida' : 'Transf.'}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                                            {activity.productName || '---'}
                                        </td>
                                        <td className="px-6 py-4 text-gray-500 dark:text-gray-400 text-sm">
                                            {activity.type === 'transfer'
                                                ? `${activity.sourceWarehouse || '?'} → ${activity.targetWarehouse || '?'}`
                                                : activity.reason || (activity.type === 'in' ? 'Entrada' : 'Salida')}
                                        </td>
                                        <td className={`px-6 py-4 text-right font-bold ${activity.type === 'in' ? 'text-green-600' :
                                            activity.type === 'out' ? 'text-red-600' : 'text-blue-600'
                                            }`}>
                                            {activity.type === 'in' ? '+' : activity.type === 'out' ? '-' : ''}{activity.quantity}
                                        </td>
                                        <td className="px-6 py-4 text-right text-gray-400 text-sm">
                                            {activity.timestamp?.seconds
                                                ? formatDistanceToNow(new Date(activity.timestamp.seconds * 1000), { addSuffix: true, locale: es })
                                                : '---'}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="px-6 py-8 text-center text-gray-500 italic">
                                        No hay movimientos recientes
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </Layout>
    );
};

export default Dashboard;
