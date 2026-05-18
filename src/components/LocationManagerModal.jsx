import React, { useState, useEffect } from 'react';
import { X, Save, Plus, Trash2, Box, AlertTriangle } from 'lucide-react';
import { updateProduct, updateVariant } from '../services/productService';
import { getLocationsByWarehouse, addLocation } from '../services/locationService';
import LocationCombobox from './LocationCombobox';
import { v4 as uuidv4 } from 'uuid';

const LocationManagerModal = ({ item, onClose, onSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [selectedWarehouse, setSelectedWarehouse] = useState('almacen1'); // Default

    // item can be a Product (if no variants) or a Variant
    // We need to initialize 'locations' from item.locations or empty array
    const [locations, setLocations] = useState(item.locations || []);
    const [globalLocations, setGlobalLocations] = useState([]);

    // Form for new location
    const [newLocName, setNewLocName] = useState('');
    const [newLocQty, setNewLocQty] = useState('');

    const WAREHOUSES = [
        { id: 'almacen1', label: 'Almacén 1' },
        { id: 'almacen2', label: 'Almacén 2' },
    ];

    useEffect(() => {
        const loadGlobalLocs = async () => {
            const locs = await getLocationsByWarehouse(selectedWarehouse);
            setGlobalLocations(locs.map(l => l.name));
        };
        loadGlobalLocs();
    }, [selectedWarehouse]);

    // Helper: Get total stock for CURRENT selected warehouse
    const getTotalStockInWarehouse = () => {
        const stockObj = item.stock || { almacen1: 0, almacen2: 0 };
        return Number(stockObj[selectedWarehouse] || 0);
    };

    // Helper: Get sum of assigned quantities in CURRENT selected warehouse
    const getAssignedStockInWarehouse = () => {
        return locations
            .filter(loc => loc.warehouse === selectedWarehouse)
            .reduce((sum, loc) => sum + Number(loc.quantity), 0);
    };

    const totalStock = getTotalStockInWarehouse();
    const assignedStock = getAssignedStockInWarehouse();
    const unassignedStock = totalStock - assignedStock;

    const handleAddLocation = async () => {
        if (!newLocName.trim()) return alert('Introduce un nombre para la ubicación');
        const qty = Number(newLocQty);

        if (qty <= 0) return alert('La cantidad debe ser mayor a 0');
        if (qty > unassignedStock) return alert(`No puedes asignar más de ${unassignedStock} unidades (Stock Sin Ubicar disponible).`);

        // Check availability strictly within product?
        // User is adding 'newLocName'.
        // 1. Ensure it exists globally (if not, add it)
        try {
            await addLocation(selectedWarehouse, newLocName);
            // Refresh list locally not critical as we just used it
        } catch (e) {
            console.error("Error creating global location:", e);
        }

        const newLocation = {
            id: uuidv4(),
            warehouse: selectedWarehouse,
            name: newLocName,
            quantity: qty
        };

        setLocations([...locations, newLocation]);
        setNewLocName('');
        setNewLocQty('');
    };

    const handleDeleteLocation = (locationId) => {
        setLocations(locations.filter(l => l.id !== locationId));
    };

    const handleSave = async () => {
        setLoading(true);
        try {
            // Determine if it's a product or variant update
            // Strategy: Check if item has 'productId' (Variant) or is parent
            const isVariant = !!item.productId; // Variants usually have this link or treated as such

            if (isVariant) {
                await updateVariant(item.id, { locations });
            } else {
                await updateProduct(item.id, { locations });
            }

            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error("Error saving locations:", error);
            alert("Error al guardar ubicaciones.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg border border-gray-100 dark:border-gray-700 flex flex-col max-h-[90vh]">

                {/* HEAD */}
                <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-start">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            <Box className="w-6 h-6 text-blue-500" />
                            Gestión de Ubicaciones
                        </h2>
                        <p className="text-sm text-gray-500 mt-1 dark:text-gray-400">
                            {item.name} {item.start ? '(Variante)' : ''}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* BODY */}
                <div className="p-6 overflow-y-auto flex-1">

                    {/* WAREHOUSE SELECTOR */}
                    <div className="mb-6">
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Seleccionar Almacén</label>
                        <div className="grid grid-cols-3 gap-2">
                            {WAREHOUSES.map(wh => (
                                <button
                                    key={wh.id}
                                    onClick={() => setSelectedWarehouse(wh.id)}
                                    className={`
                                        bg-gray-50 dark:bg-gray-700/50 p-3 rounded-xl border transition-all text-sm font-medium
                                        ${selectedWarehouse === wh.id
                                            ? 'border-blue-500 ring-1 ring-blue-500 text-blue-700 dark:text-blue-400 bg-blue-50/50'
                                            : 'border-transparent text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}
                                    `}
                                >
                                    {wh.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* STATS CARD */}
                    <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 mb-6">
                        <div className="flex justify-between items-center mb-3">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Stock Total en {WAREHOUSES.find(w => w.id === selectedWarehouse)?.label}:</span>
                            <span className="text-lg font-bold text-slate-900 dark:text-white">{totalStock}</span>
                        </div>
                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden flex">
                            <div
                                className="bg-blue-500 h-full transition-all duration-500"
                                style={{ width: `${(assignedStock / (totalStock || 1)) * 100}%` }}
                            ></div>
                        </div>
                        <div className="flex justify-between mt-2 text-xs">
                            <span className="text-blue-600 dark:text-blue-400 font-bold">{assignedStock} Ubicados</span>
                            <span className={`${unassignedStock < 0 ? 'text-red-500' : 'text-gray-500'} font-bold`}>
                                {unassignedStock} Sin Ubicar
                            </span>
                        </div>
                    </div>

                    {/* ADD NEW LOCATION */}
                    <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-4 mb-6 shadow-sm">
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                            <Plus className="w-4 h-4 text-green-500" /> Añadir Nueva Ubicación
                        </h3>
                        <div className="flex gap-3 items-end">
                            <div className="flex-1">
                                <LocationCombobox
                                    value={newLocName}
                                    onChange={setNewLocName}
                                    options={globalLocations}
                                    placeholder="Ej: Estantería B-2"
                                />
                            </div>
                            <input
                                type="number"
                                placeholder="Cant."
                                className="w-24 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-[38px]"
                                value={newLocQty}
                                onChange={e => setNewLocQty(e.target.value)}
                            />
                            <button
                                onClick={handleAddLocation}
                                disabled={unassignedStock <= 0}
                                className="bg-green-600 hover:bg-green-700 text-white p-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed h-[38px]"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                        </div>
                        {unassignedStock <= 0 && (
                            <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" /> No hay stock disponible para asignar en este almacén.
                            </p>
                        )}
                    </div>

                    {/* LOCATIONS LIST */}
                    <div>
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Ubicaciones Actuales</h3>
                        <div className="space-y-2">
                            {locations.filter(l => l.warehouse === selectedWarehouse).length === 0 ? (
                                <p className="text-sm text-gray-400 italic text-center py-4">No hay ubicaciones definidas para este almacén.</p>
                            ) : (
                                locations.filter(l => l.warehouse === selectedWarehouse).map(loc => (
                                    <div key={loc.id} className="flex justify-between items-center p-3 bg-gray-50 dark:bg-gray-700/30 rounded-lg border border-gray-100 dark:border-gray-700">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-xs">
                                                {loc.quantity}
                                            </div>
                                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{loc.name}</span>
                                        </div>
                                        <button
                                            onClick={() => handleDeleteLocation(loc.id)}
                                            className="text-gray-400 hover:text-red-500 transition-colors p-1"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                </div>

                {/* FOOTER */}
                <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-b-2xl flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium text-sm"
                    >
                        Cancelar
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={loading}
                        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm shadow-sm transition-all flex items-center gap-2"
                    >
                        {loading ? 'Guardando...' : (
                            <>
                                <Save className="w-4 h-4" /> Guardar Cambios
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default LocationManagerModal;
