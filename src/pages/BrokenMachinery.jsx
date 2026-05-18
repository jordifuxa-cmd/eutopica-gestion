
import React, { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { getAllProducts } from '../services/productService';
import { Wrench, AlertTriangle, Search, X, Plus, Save, Calendar, FileText, CheckCircle, Pencil, Trash2, Check, Clock, History } from 'lucide-react';
import { format } from 'date-fns';

const BrokenMachinery = () => {
    // Data State
    const [baseProducts, setBaseProducts] = useState([]); // Original products from DB
    const [products, setProducts] = useState([]); // Products with adjusted stock

    // Persistence: Lazy Initialization
    const [incidents, setIncidents] = useState(() => {
        const saved = localStorage.getItem('broken_machinery_incidents');
        return saved ? JSON.parse(saved) : [];
    });

    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [newIncident, setNewIncident] = useState({
        productId: '',
        quantity: 1,
        description: ''
    });

    // Persistence: Save on Change
    useEffect(() => {
        localStorage.setItem('broken_machinery_incidents', JSON.stringify(incidents));
    }, [incidents]);

    // Data Fetching
    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const productsData = await getAllProducts();
                // Filter only rental products and sort alphabetically
                const rentalProducts = productsData
                    .filter(p => p.productType === 'rental')
                    .sort((a, b) => a.name.localeCompare(b.name));

                setBaseProducts(rentalProducts);
            } catch (error) {
                console.error("Error fetching products:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    // Recalculate Stock whenever Base Products or Incidents change
    useEffect(() => {
        if (baseProducts.length > 0) {
            const updatedProducts = baseProducts.map(p => {
                // Only deduct active incidents (not resolved ones)
                const totalBroken = incidents
                    .filter(i => i.productId === p.id && i.status !== 'resolved')
                    .reduce((sum, i) => sum + i.quantity, 0);

                // Visual stock adjustment
                return { ...p, quantity: Math.max(0, p.quantity - totalBroken) };
            });
            setProducts(updatedProducts);
        } else {
            setProducts([]);
        }
    }, [baseProducts, incidents]);

    const handleOpenModal = (incident = null) => {
        if (incident) {
            setEditingId(incident.id);
            setNewIncident({
                productId: incident.productId,
                quantity: incident.quantity,
                description: incident.description
            });
        } else {
            setEditingId(null);
            setNewIncident({ productId: '', quantity: 1, description: '' });
        }
        setIsModalOpen(true);
    };

    const handleSaveIncident = (e) => {
        e.preventDefault();
        if (!newIncident.productId || newIncident.quantity <= 0) return;

        const product = baseProducts.find(p => p.id === newIncident.productId);
        if (!product) return;

        if (editingId) {
            // Edit existing
            const updatedIncidents = incidents.map(inc => {
                if (inc.id === editingId) {
                    return {
                        ...inc,
                        productId: newIncident.productId,
                        productName: product.name,
                        productImage: product.imageUrl,
                        productSku: product.sku,
                        quantity: parseInt(newIncident.quantity),
                        description: newIncident.description,
                        // Maintain original date
                    };
                }
                return inc;
            });
            setIncidents(updatedIncidents);
        } else {
            // Create new
            const incident = {
                id: Date.now(),
                productId: newIncident.productId,
                productName: product.name,
                productImage: product.imageUrl,
                productSku: product.sku,
                quantity: parseInt(newIncident.quantity),
                description: newIncident.description,
                date: new Date().toISOString(),
                status: 'open'
            };
            setIncidents([incident, ...incidents]);
        }
        setIsModalOpen(false);
    };

    const handleDelete = (id) => {
        if (window.confirm('¿Seguro que quieres eliminar este registro de forma permanente?')) {
            setIncidents(incidents.filter(i => i.id !== id));
        }
    };

    const handleResolve = (id) => {
        if (window.confirm('¿Confirmas que el equipo está reparado y listo para volver al inventario?')) {
            const updatedIncidents = incidents.map(inc => {
                if (inc.id === id) {
                    return { ...inc, status: 'resolved', resolvedDate: new Date().toISOString() };
                }
                return inc;
            });
            setIncidents(updatedIncidents);
        }
    };

    // Filter displayed incidents based on Active Tab
    const displayedIncidents = incidents.filter(i => {
        if (activeTab === 'pending') return i.status !== 'resolved';
        if (activeTab === 'history') return i.status === 'resolved';
        return true;
    }).sort((a, b) => new Date(b.date) - new Date(a.date)); // Sort by newest

    return (
        <Layout>
            <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight flex items-center">
                        <Wrench className="w-8 h-8 mr-3 text-amber-600" />
                        Control de Maquinaria Dañada
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">
                        Gestión y seguimiento de equipos en reparación.
                    </p>
                </div>

                <button
                    onClick={() => handleOpenModal()}
                    className="flex items-center px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors shadow-sm"
                >
                    <AlertTriangle className="w-5 h-5 mr-2" />
                    Reportar Avería
                </button>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col min-h-[600px]">

                {/* Tabs Header */}
                <div className="flex border-b border-gray-100 dark:border-gray-700">
                    <button
                        onClick={() => setActiveTab('pending')}
                        className={`flex-1 py-4 text-sm font-medium text-center border-b-2 transition-colors flex items-center justify-center gap-2
                        ${activeTab === 'pending'
                                ? 'border-red-500 text-red-600 dark:text-red-400 bg-red-50/50 dark:bg-red-900/10'
                                : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                            }`}
                    >
                        <AlertTriangle className="w-4 h-4" />
                        PENDIENTES ({incidents.filter(i => i.status !== 'resolved').length})
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`flex-1 py-4 text-sm font-medium text-center border-b-2 transition-colors flex items-center justify-center gap-2
                        ${activeTab === 'history'
                                ? 'border-gray-500 text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800'
                                : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                            }`}
                    >
                        <History className="w-4 h-4" />
                        HISTORIAL DE REPARACIONES ({incidents.filter(i => i.status === 'resolved').length})
                    </button>
                </div>

                {/* Table */}
                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 uppercase text-xs font-semibold tracking-wider">
                            <tr>
                                <th className="px-6 py-4">Producto</th>
                                <th className="px-6 py-4 text-center">Cantidad</th>
                                <th className="px-6 py-4">Nota de Avería</th>
                                <th className="px-6 py-4">Fecha Reporte</th>
                                <th className="px-6 py-4 text-center">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {displayedIncidents.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="px-6 py-12 text-center text-gray-500 italic">
                                        <div className="flex flex-col items-center justify-center">
                                            {activeTab === 'pending' ? (
                                                <>
                                                    <CheckCircle className="w-12 h-12 text-green-100 mb-3" />
                                                    <p>¡Todo en orden!</p>
                                                    <p className="text-xs mt-1">No hay maquinaria pendiente de reparación.</p>
                                                </>
                                            ) : (
                                                <>
                                                    <Clock className="w-12 h-12 text-gray-200 mb-3" />
                                                    <p>El historial está vacío.</p>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                displayedIncidents.map((incident) => (
                                    <tr
                                        key={incident.id}
                                        className={`transition-colors ${activeTab === 'history' ? 'bg-gray-50/50 dark:bg-gray-800/50 opacity-80 grayscale-[0.3]' : 'hover:bg-gray-50 dark:hover:bg-gray-700/30'}`}
                                    >
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <div className="flex-shrink-0 h-10 w-10 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center text-2xl overflow-hidden border border-gray-200 dark:border-gray-600">
                                                    {incident.productImage ? (
                                                        <img src={incident.productImage} alt={incident.productName} className="h-full w-full object-cover" />
                                                    ) : (
                                                        <span>📦</span>
                                                    )}
                                                </div>
                                                <div className="ml-4">
                                                    <div className="text-sm font-bold text-gray-900 dark:text-white">{incident.productName}</div>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400 font-mono">{incident.productSku}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold border ${activeTab === 'history' ? 'bg-gray-100 text-gray-600 border-gray-200' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800'}`}>
                                                {activeTab === 'history' ? incident.quantity : `-${incident.quantity}`}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-start max-w-xs">
                                                <FileText className="w-4 h-4 text-gray-400 mt-1 mr-2 flex-shrink-0" />
                                                <span className="text-sm text-gray-600 dark:text-gray-300 line-clamp-2">
                                                    {incident.description}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center text-sm text-gray-500 dark:text-gray-400">
                                                <Calendar className="w-4 h-4 mr-2" />
                                                {format(new Date(incident.date), 'dd/MM/yyyy')}
                                            </div>
                                        </td>
                                        {/* Actions Column */}
                                        <td className="px-6 py-4 text-center">
                                            {activeTab === 'pending' ? (
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => handleResolve(incident.id)}
                                                        className="p-2 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-full transition-colors"
                                                        title="Marcar como Reparado"
                                                    >
                                                        <Check className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleOpenModal(incident)}
                                                        className="p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-full transition-colors"
                                                        title="Modificar Avería"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(incident.id)}
                                                        className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-full transition-colors"
                                                        title="Eliminar Registro"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-center gap-2">
                                                    <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-green-50 text-green-700 border border-green-100">
                                                        <CheckCircle className="w-3 h-3 mr-1" />
                                                        Reparado {incident.resolvedDate ? format(new Date(incident.resolvedDate), 'dd/MM') : ''}
                                                    </span>
                                                    <button
                                                        onClick={() => handleDelete(incident.id)}
                                                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                                                        title="Borrar del Historial"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Report Modal */}
                {isModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full p-6 animate-fadeIn relative border border-gray-200 dark:border-gray-700">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-6 flex items-center">
                                <AlertTriangle className="w-6 h-6 mr-2 text-red-500" />
                                {editingId ? 'Modificar Avería' : 'Reportar Nueva Avería'}
                            </h3>

                            <form onSubmit={handleSaveIncident} className="space-y-5">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                        Producto Afectado <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        required
                                        className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                        value={newIncident.productId}
                                        onChange={(e) => setNewIncident({ ...newIncident, productId: e.target.value })}
                                    >
                                        <option value="">Selecciona un producto...</option>
                                        {products.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.name} (Stock: {p.quantity})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                        Cantidad Dañada <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min="1"
                                        className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                        value={newIncident.quantity}
                                        onChange={(e) => setNewIncident({ ...newIncident, quantity: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                        Descripción del Problema
                                    </label>
                                    <textarea
                                        rows="3"
                                        className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                                        placeholder="Ej: Cable de alimentación cortado, no enciende..."
                                        value={newIncident.description}
                                        onChange={(e) => setNewIncident({ ...newIncident, description: e.target.value })}
                                    />
                                </div>

                                <div className="pt-4 flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setIsModalOpen(false)}
                                        className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg font-medium transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors shadow-lg shadow-red-500/30 flex items-center"
                                    >
                                        <Save className="w-4 h-4 mr-2" />
                                        {editingId ? 'Guardar Cambios' : 'Registrar Avería'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </Layout>
    );
};

export default BrokenMachinery;
