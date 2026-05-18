import React, { useState, useEffect } from 'react';
import { getLocationsByWarehouse, addLocation, deleteLocation, updateLocation } from '../services/locationService';
import { checkLocationHasStock } from '../services/productService';
import { MapPin, Plus, Trash2, Edit2, AlertTriangle, Save, X, Warehouse } from 'lucide-react';

const LocationManager = () => {
    const [activeTab, setActiveTab] = useState('almacen1');
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [newLocationName, setNewLocationName] = useState('');

    // Editing State
    const [editingId, setEditingId] = useState(null);
    const [editingName, setEditingName] = useState('');

    useEffect(() => {
        fetchLocations();
    }, [activeTab]);

    const fetchLocations = async () => {
        setLoading(true);
        try {
            const data = await getLocationsByWarehouse(activeTab);
            setLocations(data);
        } catch (error) {
            console.error("Error loading locations:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!newLocationName.trim()) return;

        try {
            await addLocation(activeTab, newLocationName);
            setNewLocationName('');
            fetchLocations();
        } catch (error) {
            console.error(error);
            alert("Error al crear ubicación");
        }
    };

    const startEditing = (loc) => {
        setEditingId(loc.id);
        setEditingName(loc.name);
    };

    const cancelEditing = () => {
        setEditingId(null);
        setEditingName('');
    };

    const handleUpdate = async (id) => {
        if (!editingName.trim()) return;
        try {
            await updateLocation(id, editingName);
            setEditingId(null);
            fetchLocations();
        } catch (error) {
            console.error(error);
            alert("Error al actualizar ubicación");
        }
    };

    const handleDelete = async (id, name) => {
        const confirmDelete = window.confirm(`¿Estás seguro de que deseas eliminar la ubicación "${name}"?`);
        if (!confirmDelete) return;

        // SECURITY CHECK
        try {
            const { hasStock, itemsFound } = await checkLocationHasStock(activeTab, name);
            if (hasStock) {
                alert(`IMPOSIBLE ELIMINAR:\nHay stock asignado a esta ubicación.\n\nItems detectados:\n- ${itemsFound.slice(0, 5).join('\n- ')}${itemsFound.length > 5 ? '\n...' : ''}\n\nMueve el stock antes de borrar.`);
                return;
            }

            await deleteLocation(id);
            fetchLocations();
        } catch (error) {
            console.error("Check Error:", error);
            alert("Error al verificar stock. Consulte la consola.");
        }
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
            {/* Header / Tabs */}
            <div className="border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row">
                <div className="p-4 sm:p-6 bg-gray-50 dark:bg-gray-900/50 flex-1 border-b sm:border-b-0 sm:border-r border-gray-100 dark:border-gray-700">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                        <Warehouse className="w-5 h-5 mr-2 text-indigo-500" />
                        Gestor de Ubicaciones
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Crea y organiza la estructura física de tus almacenes.</p>
                </div>
                <div className="flex bg-gray-100 dark:bg-gray-900 p-1 m-2 rounded-lg self-center sm:self-auto">
                    <button
                        onClick={() => setActiveTab('almacen1')}
                        className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${activeTab === 'almacen1'
                            ? 'bg-white dark:bg-gray-700 text-indigo-600 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
                            }`}
                    >
                        Almacén 1
                    </button>
                    <button
                        onClick={() => setActiveTab('almacen2')}
                        className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${activeTab === 'almacen2'
                            ? 'bg-white dark:bg-gray-700 text-indigo-600 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
                            }`}
                    >
                        Almacén 2
                    </button>
                </div>
            </div>

            <div className="p-6">
                {/* Add Form */}
                <form onSubmit={handleAdd} className="flex gap-2 mb-6">
                    <div className="relative flex-1">
                        <MapPin className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Nueva Ubicación (ej: Pasillo 1 - Estante A)"
                            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                            value={newLocationName}
                            onChange={(e) => setNewLocationName(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={!newLocationName.trim()}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-sm shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                    >
                        <Plus className="w-4 h-4 mr-1" />
                        Añadir
                    </button>
                </form>

                {/* List */}
                {loading ? (
                    <div className="text-center py-12 text-gray-400">Cargando ubicaciones...</div>
                ) : locations.length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed border-gray-100 dark:border-gray-700 rounded-xl">
                        <MapPin className="w-12 h-12 mx-auto text-gray-200 dark:text-gray-600 mb-3" />
                        <p className="text-gray-500 dark:text-gray-400">No hay ubicaciones definidas en {activeTab === 'almacen1' ? 'Almacén 1' : 'Almacén 2'}.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {locations.map((loc) => (
                            <div key={loc.id} className="group flex items-center justify-between p-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-lg hover:border-indigo-200 dark:hover:border-indigo-900 transition-all shadow-sm">
                                {editingId === loc.id ? (
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                        <input
                                            type="text"
                                            value={editingName}
                                            onChange={(e) => setEditingName(e.target.value)}
                                            className="w-full p-1 text-sm border-b border-indigo-500 focus:outline-none bg-transparent"
                                            autoFocus
                                        />
                                        <button onClick={() => handleUpdate(loc.id)} className="text-green-600 hover:text-green-700 p-1"><Save className="w-4 h-4" /></button>
                                        <button onClick={cancelEditing} className="text-gray-400 hover:text-gray-600 p-1"><X className="w-4 h-4" /></button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                                                <MapPin className="w-4 h-4" />
                                            </div>
                                            <span className="text-sm font-bold text-gray-700 dark:text-gray-300 truncate">{loc.name}</span>
                                        </div>
                                        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-1">
                                            <button
                                                onClick={() => startEditing(loc)}
                                                className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-md transition-colors"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(loc.id, loc.name)}
                                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-colors"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default LocationManager;
