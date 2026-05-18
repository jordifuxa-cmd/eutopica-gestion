import React, { useEffect, useState } from 'react';
import { X, Package, Clock, User, ArrowRightLeft, ArrowUp, ArrowDown } from 'lucide-react';
import { getMovementsByVariantId } from '../services/movementsService';
import { formatStock } from '../utils/stockFormatter';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';

const VariantDetailDrawer = ({ variant, onClose }) => {
    const [history, setHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        if (variant) {
            loadHistory();
        }
    }, [variant]);

    const loadHistory = async () => {
        setLoadingHistory(true);
        console.log('Buscando historial para variante:', variant.id);
        try {
            const data = await getMovementsByVariantId(variant.id, 5);
            setHistory(data);
        } catch (error) {
            console.error("Error loading history:", error);
        } finally {
            setLoadingHistory(false);
        }
    };

    if (!variant) return null;

    // Helper to get total stock
    const totalStock = (variant.stock?.almacen0 || 0) + (variant.stock?.almacen1 || 0) + (variant.stock?.almacen2 || 0);

    // Helper to list locations
    // We want to iterate over Warehouses, then check if we have specific locations, or just "Unassigned".
    // Strategy: 
    // 1. Iterate [almacen0, 1, 2]
    // 2. For each, find assigned locations in variant.locations
    // 3. Calc unassigned: TotalInWH - AssignedInWH
    const WAREHOUSES = [
        { id: 'almacen0', label: 'Almacén 0' },
        { id: 'almacen1', label: 'Almacén 1' },
        { id: 'almacen2', label: 'Almacén 2' },
    ];

    const getStockDistribution = () => {
        let items = [];
        WAREHOUSES.forEach(wh => {
            const totalInWh = variant.stock?.[wh.id] || 0;
            if (totalInWh > 0) {
                // Find visible locations
                const locs = variant.locations?.filter(l => l.warehouse === wh.id) || [];
                const assignedQty = locs.reduce((sum, l) => sum + Number(l.quantity), 0);
                const unassignedQty = totalInWh - assignedQty;

                // Push assigned locations
                locs.forEach(l => {
                    items.push({
                        warehouse: wh.label,
                        location: l.name,
                        quantity: l.quantity,
                        isUnassigned: false
                    });
                });

                // Push unassigned if any
                if (unassignedQty > 0) {
                    items.push({
                        warehouse: wh.label,
                        location: 'Sin Ubicar',
                        quantity: unassignedQty,
                        isUnassigned: true
                    });
                }
            }
        });
        return items;
    };

    const stockItems = getStockDistribution();

    const getMovementIcon = (type) => {
        switch (type) {
            case 'in': return <ArrowDown className="w-4 h-4 text-emerald-500" />;
            case 'out': return <ArrowUp className="w-4 h-4 text-rose-500" />;
            case 'transfer': return <ArrowRightLeft className="w-4 h-4 text-blue-500" />;
            default: return <Clock className="w-4 h-4 text-gray-400" />;
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-none">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/20 backdrop-blur-[1px] pointer-events-auto transition-opacity"
                onClick={onClose}
            />

            {/* Drawer Panel */}
            <div className="relative w-full md:w-96 md:max-w-md h-full bg-gray-900 border-l border-gray-700 shadow-2xl pointer-events-auto flex flex-col transform transition-transform duration-300 animate-slideInRight">

                {/* Header */}
                <div className="p-6 border-b border-gray-800 flex justify-between items-start bg-gray-900 z-10">
                    <div>
                        <div className="text-xs text-gray-400 font-mono mb-1">{variant.sku || 'SIN SKU'}</div>
                        <h2 className="text-xl font-bold text-white leading-snug">{variant.name}</h2>
                        <div className="mt-3 flex items-center gap-3">
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-blue-900/30 text-blue-400 border border-blue-800">
                                <Package className="w-4 h-4 mr-2" />
                                {formatStock(totalStock)} uds
                            </span>
                            <button
                                onClick={() => {
                                    onClose();
                                    navigate('/movements-pda', { 
                                        state: { 
                                            prefillGenericId: variant.id
                                        } 
                                    });
                                }}
                                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-3 rounded-lg flex items-center gap-2 text-sm transition-colors shadow-sm"
                            >
                                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                Hacer Movimiento
                            </button>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">

                    {/* Stock Distribution Section */}
                    <section>
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                            Distribución de Stock
                        </h3>
                        <div className="bg-gray-800/50 rounded-xl border border-gray-700/50 overflow-hidden">
                            {stockItems.length === 0 ? (
                                <div className="p-8 text-center text-gray-500 text-sm">
                                    No hay stock disponible.
                                </div>
                            ) : (
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-800 border-b border-gray-700">
                                        <tr>
                                            <th className="px-4 py-2 text-left text-gray-400 font-medium text-xs">Almacén</th>
                                            <th className="px-4 py-2 text-left text-gray-400 font-medium text-xs">Ubicación</th>
                                            <th className="px-4 py-2 text-right text-gray-400 font-medium text-xs">Cant.</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-700/50">
                                        {stockItems.filter(item => item.quantity > 0).map((item, idx) => (
                                            <tr key={idx} className="hover:bg-gray-800/80 transition-colors">
                                                <td className="px-4 py-3 text-gray-300 font-medium">{item.warehouse}</td>
                                                <td className="px-4 py-3">
                                                    {item.isUnassigned ? (
                                                        <span className="text-gray-500 italic">Sin Ubicar</span>
                                                    ) : (
                                                        <span className="text-blue-300 font-medium bg-blue-900/20 px-2 py-0.5 rounded text-xs border border-blue-900/40">
                                                            {item.location}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-bold text-white">
                                                    {item.quantity}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </section>

                    {/* Recent History Section */}
                    <section>
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                            Historial Reciente
                        </h3>
                        <div className="space-y-3">
                            {loadingHistory ? (
                                <div className="text-center py-4 text-gray-500 text-xs">Cargando...</div>
                            ) : history.length === 0 ? (
                                <div className="p-4 bg-gray-800/50 rounded-lg border border-gray-700 text-center text-gray-500 text-sm">
                                    No hay movimientos recientes.
                                </div>
                            ) : (
                                history.map(entry => (
                                    <div key={entry.id} className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg border border-gray-700/50 hover:border-gray-600 transition-colors">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-gray-900 rounded-lg border border-gray-700">
                                                {getMovementIcon(entry.type)}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-gray-200 capitalize">
                                                    {entry.type === 'in' ? 'Entrada' : entry.type === 'out' ? 'Salida' : 'Transferencia'}
                                                </p>
                                                <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                                                    <span>
                                                        {entry.timestamp?.seconds
                                                            ? format(new Date(entry.timestamp.seconds * 1000), "d MMM, HH:mm", { locale: es })
                                                            : '-'}
                                                    </span>
                                                    <span>•</span>
                                                    <span className="flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {entry.userEmail
                                                            ? entry.userEmail.split('@')[0]
                                                            : (entry.userId === 'system' ? 'Sistema' : (entry.userId || 'Usuario'))}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <span className={`font-mono font-bold ${entry.type === 'in' ? 'text-emerald-400' : 'text-rose-400'
                                            }`}>
                                            {entry.type === 'in' ? '+' : '-'}{entry.quantity}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
};

export default VariantDetailDrawer;
