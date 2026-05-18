import React, { useEffect, useState } from 'react';
import { X, ArrowDown, ArrowUp, ArrowRightLeft, User, Calendar, FileText, MapPin, Box, Hash, Package } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const MovementDetailDrawer = ({ movement, onClose, isOpen }) => {
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsVisible(true);
        } else {
            const timer = setTimeout(() => setIsVisible(false), 300);
            return () => clearTimeout(timer);
        }
    }, [isOpen]);

    if (!isVisible && !isOpen) return null;

    // Helper to format date
    const formatDate = (timestamp) => {
        if (!timestamp) return '-';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        return format(date, "d MMM, HH:mm", { locale: es });
    };

    // Helper to extract Product vs Variant
    // Format saved is "Product Name (Variant Name)"
    const parseProductInfo = (fullName) => {
        if (!fullName) return { name: 'Producto Desconocido', variant: null };
        const parts = fullName.split(' (');
        if (parts.length > 1) {
            return {
                name: parts[0],
                variant: parts[1].replace(')', '')
            };
        }
        return { name: fullName, variant: null };
    };

    const { name: productName, variant: variantName } = parseProductInfo(movement?.productName);

    // Style Logic
    const isIn = movement?.type === 'in';
    const isOut = movement?.type === 'out';
    const isTransfer = movement?.type === 'transfer';

    const getTheme = () => {
        if (isIn) return {
            bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700',
            icon: ArrowDown, iconBg: 'bg-emerald-100'
        };
        if (isOut) return {
            bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700',
            icon: ArrowUp, iconBg: 'bg-red-100'
        };
        return {
            bg: 'bg-cyan-50', border: 'border-cyan-200', text: 'text-cyan-700',
            icon: ArrowRightLeft, iconBg: 'bg-cyan-100'
        };
    };

    const theme = getTheme();
    const ThemeIcon = theme.icon;

    return (
        <div className={`fixed inset-0 z-[60] flex justify-end transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
                onClick={onClose}
            />

            {/* Drawer */}
            <div
                className={`
                    relative w-full max-w-md h-full bg-white dark:bg-slate-900 shadow-2xl 
                    transform transition-transform duration-300 ease-out flex flex-col
                    ${isOpen ? 'translate-x-0' : 'translate-x-full'}
                `}
            >
                {/* 1. Header */}
                <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-white dark:bg-slate-900 z-10">
                    <div className="pr-4">
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1 block">
                            Detalle de Movimiento
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl font-bold text-slate-800 dark:text-white leading-tight">
                                {productName}
                            </h2>
                            {variantName && (
                                <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700">
                                    {variantName}
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors shrink-0"
                    >
                        <X className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                    </button>
                </div>

                {/* Scrollable Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8">

                    {/* 2. Hero Section (Quantity) */}
                    <div className={`rounded-2xl p-6 border ${theme.bg} ${theme.border} flex items-center justify-between shadow-sm`}>
                        <div className="flex items-center gap-4">
                            <div className={`w-12 h-12 rounded-full ${theme.iconBg} flex items-center justify-center shadow-inner`}>
                                <ThemeIcon className={`w-6 h-6 ${theme.text}`} />
                            </div>
                            <div className="flex flex-col">
                                <span className={`text-xs font-bold uppercase tracking-wide opacity-80 ${theme.text}`}>Quantity</span>
                                <span className={`text-sm font-medium ${theme.text} opacity-75`}>
                                    {isIn ? 'Entrada al Stock' : isOut ? 'Salida del Stock' : 'Transferencia'}
                                </span>
                            </div>
                        </div>
                        <span className={`text-5xl font-bold tracking-tight ${theme.text}`}>
                            {isIn ? '+' : isOut ? '-' : ''}{movement?.quantity}
                        </span>
                    </div>

                    {/* 3. Info Grid (Metadatos) */}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-6">
                        {/* Location */}
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                <MapPin className="w-3.5 h-3.5" /> Ubicación
                            </div>
                            <div>
                                {movement?.type === 'transfer' ? (
                                    <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-slate-400">DE:</span>
                                            <span className="inline-block bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-xs">
                                                {movement.sourceLocationName || 'General'}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-slate-400">A:</span>
                                            <span className="inline-block bg-slate-800 text-white px-2 py-0.5 rounded text-xs shadow-sm">
                                                {movement.targetLocationName || 'General'}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    movement?.locationName && movement.locationName !== 'Sin Ubicar' ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 text-white rounded-lg text-sm font-medium shadow-md">
                                            {movement.locationName}
                                        </span>
                                    ) : (
                                        <span className="text-sm font-medium text-slate-500 italic">
                                            Sin ubicación específica
                                        </span>
                                    )
                                )}
                            </div>
                        </div>

                        {/* Warehouse */}
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                <Package className="w-3.5 h-3.5" /> Almacén
                            </div>
                            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                {movement?.warehouseId === 'almacen1' ? 'Almacén 1' :
                                    movement?.warehouseId === 'almacen2' ? 'Almacén 2' :
                                        (movement?.warehouseId || 'N/A')}
                            </div>
                        </div>

                        {/* User */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                <User className="w-3.5 h-3.5" /> Usuario
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300">
                                    {(movement?.userEmail || '?').substring(0, 2).toUpperCase()}
                                </div>
                                <div className="text-sm max-w-[120px] truncate font-medium text-slate-900 dark:text-white">
                                    {movement?.userEmail ? movement.userEmail.split('@')[0] : (movement?.userId === 'system' ? 'Sistema' : 'Desconocido')}
                                </div>
                            </div>
                        </div>

                        {/* Date */}
                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                <Calendar className="w-3.5 h-3.5" /> Fecha
                            </div>
                            <div className="text-sm font-medium text-slate-700 dark:text-slate-300 font-mono">
                                {formatDate(movement?.timestamp)}
                            </div>
                        </div>
                    </div>

                    {/* 4. Notes */}
                    <div className="pt-2">
                        <div className="relative p-4 bg-gray-50 dark:bg-slate-800/50 rounded-xl border-l-4 border-gray-300 dark:border-gray-600">
                            <FileText className="absolute top-4 right-4 w-4 h-4 text-gray-300" />
                            <h4 className="text-xs font-bold text-gray-400 uppercase mb-1">Nota / Razón</h4>
                            <p className="text-sm text-gray-600 dark:text-gray-300 italic">
                                "{movement?.reason || 'Sin razón especificada'}"
                            </p>
                        </div>
                    </div>

                    {/* 5. Tech Footer */}
                    <div className="pt-8 mt-auto border-t border-slate-50 dark:border-slate-800/50 space-y-1">
                        <div className="flex items-center gap-2 text-[10px] text-slate-300 dark:text-slate-600 font-mono">
                            <Hash className="w-3 h-3" />
                            MOV: {movement?.id}
                        </div>
                        {movement?.variantId && (
                            <div className="flex items-center gap-2 text-[10px] text-slate-300 dark:text-slate-600 font-mono pl-5">
                                VAR: {movement.variantId}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MovementDetailDrawer;
