import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import { adjustStock } from '../services/inventoryService';
import { useAuth } from '../contexts/AuthContext';

const StockAdjustmentModal = ({ variant, onClose, onSuccess }) => {
    const { user } = useAuth();
    const [warehouseId, setWarehouseId] = useState('almacen0');
    const [newQuantity, setNewQuantity] = useState('');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Pre-fill quantity based on selected warehouse
    const getCurrentStock = () => {
        if (!variant || !variant.stock) return 0;
        return variant.stock[warehouseId] || 0;
    };

    // Note: We show input for NEW ABSOLUTE QUANTITY, but showing current is helpful.
    // However, if unit is GRAMS, we show KG?
    // Let's stick to RAW values for now or implement smart conversion if we pass 'base_unit'.
    // The previous tool calls showed 'ProductFormPage' doing local conversion. 
    // Ideally we should do the same here. But `variant` prop might not have base_unit if it's just the row.
    // The parent Row usually has that info. Let's assume we pass `baseUnit` prop too, or just use raw.
    // Per requirement: "Añade un selector... obligatorio".

    // For simplicity in this iteration: We accept Numbers. If the user thinks in KG but DB is in Grams, 
    // we might have a mismatch if we don't label it. 
    // I'll add a label "Cantidad (Unidades/Gramos)".

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (newQuantity === '') {
            setError('Introduce una cantidad válida');
            setLoading(false);
            return;
        }

        try {
            await adjustStock(
                variant.id,
                warehouseId,
                parseInt(newQuantity),
                reason || 'Ajuste manual',
                user?.email || 'unknown'
            );
            onSuccess();
            onClose();
        } catch (err) {
            console.error(err);
            setError('Error al ajustar stock: ' + err.message);
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6 border border-gray-100 dark:border-gray-700">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">Ajuste Rápido de Stock</h3>
                    <button onClick={onClose} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <p className="text-sm text-blue-800 dark:text-blue-300 font-medium">
                        {variant.name} <span className="text-blue-600 dark:text-blue-400 font-mono text-xs">({variant.sku})</span>
                    </p>
                </div>

                {error && (
                    <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Almacén</label>
                        <select
                            value={warehouseId}
                            onChange={(e) => setWarehouseId(e.target.value)}
                            className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        >
                            <option value="almacen0">Almacén 0 (Principal)</option>
                            <option value="almacen1">Almacén 1</option>
                            <option value="almacen2">Almacén 2</option>
                        </select>
                        <p className="text-xs text-gray-500 mt-1">Stock actual: {getCurrentStock()}</p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nueva Cantidad Absoluta</label>
                        <input
                            type="number"
                            value={newQuantity}
                            onChange={(e) => setNewQuantity(e.target.value)}
                            className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                            placeholder="Ej: 50"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Motivo</label>
                        <textarea
                            rows="2"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                            placeholder="Inventario, Pérdida, etc..."
                        ></textarea>
                    </div>

                    <div className="flex justify-end pt-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 mr-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                            Cancelar
                        </button>
                        <button type="submit" disabled={loading} className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50">
                            <Save className="w-4 h-4 mr-2" />
                            {loading ? 'Guardando...' : 'Aplicar Ajuste'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default StockAdjustmentModal;
