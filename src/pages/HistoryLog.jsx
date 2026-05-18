import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import Layout from '../components/Layout';
import { getHistory } from '../services/historyService';
import { normalizeText } from '../utils/textUtils';
import { ArrowDown, ArrowUp, Search, ArrowRightLeft, Clock, Calendar, User, FileText } from 'lucide-react';
import MovementDetailDrawer from '../components/MovementDetailDrawer';

const HistoryLog = () => {
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState('all');
    const [selectedEntry, setSelectedEntry] = useState(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);

    const handleRowClick = (entry) => {
        setSelectedEntry(entry);
        setIsDrawerOpen(true);
    };

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const data = await getHistory();
                setHistory(data);
            } catch (error) {
                console.error("Error fetching history:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchHistory();
    }, []);

    const filteredHistory = history.filter(entry => {
        const matchesSearch = normalizeText(entry.productName).includes(normalizeText(searchTerm)) ||
            normalizeText(entry.userEmail).includes(normalizeText(searchTerm)) ||
            normalizeText(entry.reason).includes(normalizeText(searchTerm));

        const matchesType = filterType === 'all' || entry.type === filterType;

        return matchesSearch && matchesType;
    });

    const formatDate = (timestamp) => {
        if (!timestamp) return '-';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const formatTime = (timestamp) => {
        if (!timestamp) return '';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    };

    // Helper to get initials
    const getInitials = (email) => {
        if (!email) return '?';
        return email.substring(0, 2).toUpperCase();
    };

    return (
        <Layout>
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Historial de Movimientos</h1>
                <p className="text-gray-500 dark:text-gray-400 mt-1">Timeline de actividad y auditoría</p>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden min-h-[600px] flex flex-col">
                {/* Header & Filters */}
                <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 flex flex-col sm:flex-row gap-4 items-center justify-between">
                    <div className="relative w-full sm:w-96">
                        <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Buscar por producto, usuario..."
                            className="w-full pl-12 pr-4 py-3 bg-gray-50 dark:bg-gray-900 border-0 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-blue-500 transition-all"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="w-full sm:w-64">
                        <select
                            className="w-full p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-700 dark:text-gray-300 focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                        >
                            <option value="all">Todos los Tipos</option>
                            <option value="in">Entradas (Stock +)</option>
                            <option value="out">Salidas (Stock -)</option>
                            <option value="transfer">Transferencias</option>
                        </select>
                    </div>
                </div>



                {/* MOBILE TRANSACTION FEED (< md) */}
                <div className="md:hidden bg-gray-50 dark:bg-gray-900/50 p-3 space-y-3">
                    {loading ? (
                        <div className="text-center py-12 text-gray-500 text-sm">Cargando movimientos...</div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <Clock className="w-12 h-12 text-gray-300 mb-3" />
                            <p className="text-gray-900 dark:text-white font-medium">Sin movimientos</p>
                            <p className="text-xs text-gray-500 mt-1">No hay actividad reciente</p>
                        </div>
                    ) : (
                        filteredHistory.map((entry) => (
                            <div
                                key={entry.id}
                                onClick={() => handleRowClick(entry)}
                                className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 cursor-pointer active:scale-[0.99] transition-transform"
                            >
                                {/* Left: Icon + Info */}
                                <div className="flex items-center gap-3 overflow-hidden">
                                    {/* Icon Badge */}
                                    <div className={`
                                        w-10 h-10 rounded-full flex items-center justify-center shrink-0
                                        ${entry.type === 'in'
                                            ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                                            : entry.type === 'out'
                                                ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'
                                                : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                                        }
                                    `}>
                                        {entry.type === 'in' ? <ArrowDown className="w-5 h-5" /> :
                                            entry.type === 'out' ? <ArrowUp className="w-5 h-5" /> :
                                                <ArrowRightLeft className="w-5 h-5" />}
                                    </div>

                                    {/* Text Info */}
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-gray-900 dark:text-white text-sm truncate">
                                            {entry.productName || 'Producto Desconocido'}
                                        </h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                            {entry.type === 'transfer'
                                                ? `${entry.sourceWarehouse || '?'} ➔ ${entry.targetWarehouse || '?'}`
                                                : entry.reason || (entry.type === 'in' ? 'Entrada manual' : 'Salida manual')
                                            }
                                        </p>
                                    </div>
                                </div>

                                {/* Right: Quantity + Date */}
                                <div className="text-right shrink-0 ml-3">
                                    <div className={`text-base font-bold ${entry.type === 'in' ? 'text-emerald-600 dark:text-emerald-400' :
                                        entry.type === 'out' ? 'text-rose-600 dark:text-rose-400' :
                                            'text-blue-600 dark:text-blue-400'
                                        }`}>
                                        {entry.type === 'in' ? '+' : entry.type === 'out' ? '-' : ''}{entry.quantity}
                                    </div>
                                    <div className="text-[10px] text-gray-400 mt-0.5">
                                        {entry.timestamp ? (
                                            entry.timestamp.toDate
                                                ? format(entry.timestamp.toDate(), 'd MMM, HH:mm', { locale: es })
                                                : format(new Date(entry.timestamp), 'd MMM, HH:mm', { locale: es })
                                        ) : '-'}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* DESKTOP TABLE VIEW (>= md) */}
                <div className="overflow-x-auto flex-1 hidden md:block">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/50 dark:bg-gray-900/50 border-b border-gray-100 dark:border-gray-700">
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Fecha / Hora</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Tipo</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Producto</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Cantidad</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Usuario</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Razón / Nota</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-800 bg-white dark:bg-gray-800">
                            {loading ? (
                                <tr>
                                    <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                                        <div className="flex justify-center items-center">
                                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                                            <span className="ml-3">Cargando historial...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredHistory.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="px-6 py-12 text-center text-gray-400">
                                        <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
                                        <p className="text-lg font-medium">No se encontraron movimientos</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredHistory.map((entry) => (
                                    <tr
                                        key={entry.id}
                                        onClick={() => handleRowClick(entry)}
                                        className="group hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors cursor-pointer"
                                    >
                                        {/* Date */}
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1">
                                                    <Calendar className="w-3 h-3 text-gray-400" />
                                                    {formatDate(entry.timestamp)}
                                                </span>
                                                <span className="text-xs text-gray-400 flex items-center gap-1 mt-0.5 ml-0.5">
                                                    <Clock className="w-3 h-3" />
                                                    {formatTime(entry.timestamp)}
                                                </span>
                                            </div>
                                        </td>
                                        {/* Type Badge */}
                                        <td className="px-6 py-4">
                                            {entry.type === 'in' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 uppercase tracking-wide border border-emerald-200 dark:border-emerald-800">
                                                    <ArrowDown className="w-3 h-3 mr-1.5" />
                                                    Entrada
                                                </span>
                                            ) : entry.type === 'out' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 uppercase tracking-wide border border-rose-200 dark:border-rose-800">
                                                    <ArrowUp className="w-3 h-3 mr-1.5" />
                                                    Salida
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 uppercase tracking-wide border border-cyan-200 dark:border-cyan-800">
                                                    <ArrowRightLeft className="w-3 h-3 mr-1.5" />
                                                    Transfer
                                                </span>
                                            )}
                                        </td>
                                        {/* Product */}
                                        <td className="px-6 py-4">
                                            <span className="font-bold text-gray-900 dark:text-white text-sm">
                                                {entry.productName || 'Producto Desconocido'}
                                            </span>
                                        </td>
                                        {/* Quantity */}
                                        <td className="px-6 py-4 text-right">
                                            <span className={`text-sm font-bold font-mono ${entry.type === 'in' ? 'text-emerald-600 dark:text-emerald-400' :
                                                entry.type === 'out' ? 'text-rose-600 dark:text-rose-400' :
                                                    'text-blue-600 dark:text-blue-400'
                                                }`}>
                                                {entry.type === 'in' ? '+' : entry.type === 'out' ? '-' : ''}{entry.quantity}
                                            </span>
                                        </td>
                                        {/* User */}
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300 border border-white dark:border-gray-500 shadow-sm">
                                                    {getInitials(entry.userEmail)}
                                                </div>
                                                <span className="text-sm text-gray-600 dark:text-gray-300 truncate max-w-[120px]" title={entry.userEmail}>
                                                    {entry.userEmail ? entry.userEmail.split('@')[0] : 'Sistema'}
                                                </span>
                                            </div>
                                        </td>
                                        {/* Reason */}
                                        <td className="px-6 py-4 max-w-xs">
                                            <div className="flex items-start gap-1.5 min-w-[200px]">
                                                {entry.reason && <FileText className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />}
                                                <span className="text-sm text-gray-500 dark:text-gray-400 italic truncate block">
                                                    {entry.reason || '-'}
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>


            <MovementDetailDrawer
                movement={selectedEntry}
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
            />
        </Layout >
    );
};

export default HistoryLog;
