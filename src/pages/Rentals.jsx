import React, { useEffect, useState, useRef } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import Layout from '../components/Layout';
import { createRental, updateRental, dispatchRental, returnRental, finalizeRental, deleteRental, subscribeToRentals } from '../services/rentalService';
import { getAllProducts, getVariantsForSelector } from '../services/productService';
import { normalizeText } from '../utils/textUtils';
import { Plus, Search, Calendar, User, Package, ArrowRight, CheckCircle, Clock, AlertCircle, X, List, Calendar as CalendarIcon, Archive, Edit2, Loader, Trash2, Truck, Box, Store, Wrench, Star, ArrowUpDown, ChevronUp, ChevronDown } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import RentalDetailModal from '../components/RentalDetailModal';
import RentalCalendar from './RentalCalendar';

const Rentals = () => {
    const { user } = useAuth();
    const canOperateRentals = user?.role === 'admin' || user?.role === 'event_manager' || user?.role === 'employee';
    const canDeleteRentals = user?.role === 'admin' || user?.role === 'event_manager';
    const [rentals, setRentals] = useState([]);
    const [selectedRental, setSelectedRental] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [products, setProducts] = useState([]);
    const [isCreating, setIsCreating] = useState(false);
    const isCreatingRef = useRef(false);

    // Filters State
    const [filterStatus, setFilterStatus] = useState('all');
    const [logisticsFilter, setLogisticsFilter] = useState('all'); // pickup, agency, own, bolo
    const [searchQuery, setSearchQuery] = useState('');

    // Sorting State
    const [sortConfig, setSortConfig] = useState({ key: 'startDate', direction: 'desc' });

    // Form State
    const [formData, setFormData] = useState({
        eventName: '',
        clientName: '',
        customerCompany: '',
        shippingDetails: '',
        startDate: '',
        startTime: '09:00',
        endDate: '',
        endTime: '18:00',
        deliveryType: 'pickup',
        items: []
    });

    // Product Selection State
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [quantity, setQuantity] = useState(1);
    const [isCustomItem, setIsCustomItem] = useState(false);
    const [customItemName, setCustomItemName] = useState('');

    useEffect(() => {
        // Real-time subscription
        const unsubscribe = subscribeToRentals((data) => {
            setRentals(data);
            setLoading(false);
        });

        fetchProducts();

        // Cleanup on unmount
        return () => unsubscribe();
    }, []);

    const fetchProducts = async () => {
        const data = await getVariantsForSelector();
        setProducts(data);
    };

    const handleCreateRental = async (e) => {
        e.preventDefault();

        if (isCreatingRef.current) return;
        isCreatingRef.current = true;
        setIsCreating(true);

        try {
            // Combine Date and Time
            const submissionData = {
                ...formData,
                startDate: `${formData.startDate}T${formData.startTime}`,
                endDate: `${formData.endDate}T${formData.endTime}`
            };

            await createRental(submissionData);
            setShowModal(false);
            setFormData({
                eventName: '',
                clientName: '',
                customerCompany: '',
                shippingDetails: '',
                startDate: '',
                startTime: '09:00',
                endDate: '',
                endTime: '18:00',
                deliveryType: 'pickup',
                items: []
            });
            // fetchRentals(); // Auto-update via listener
        } catch (error) {
            console.error("Error creating rental:", error);
            alert("Error al crear el evento");
        } finally {
            isCreatingRef.current = false;
            setIsCreating(false);
        }
    };

    const handleAddItem = () => {
        if (isCustomItem) {
            if (!customItemName.trim()) return;
            const newItem = {
                productName: customItemName.trim(),
                productType: 'custom',
                is_custom: true,
                quantity: parseInt(quantity)
            };
            setFormData({
                ...formData,
                items: [...formData.items, newItem]
            });
            setCustomItemName('');
            setQuantity(1);
            return;
        }

        if (!selectedProduct) return;

        const newItem = {
            productId: selectedProduct.product_id || selectedProduct.id, // Fallback for safety
            variantId: selectedProduct.variant_id, // Important: May be null for simple products
            productName: selectedProduct.full_name || selectedProduct.name,
            productType: selectedProduct.type || 'rental',
            sku: selectedProduct.sku,
            quantity: parseInt(quantity)
        };

        setFormData({
            ...formData,
            items: [...formData.items, newItem]
        });

        setSelectedProduct(null);
        setQuantity(1);
        setSearchTerm('');
    };

    const handleRemoveItem = (index) => {
        const newItems = [...formData.items];
        newItems.splice(index, 1);
        setFormData({ ...formData, items: newItems });
    };

    const handleDispatch = async (rental) => {
        try {
            await dispatchRental(rental.id, rental.items, "almacen1", user.uid);
            // fetchRentals();
        } catch (error) {
            console.error("Error dispatching rental:", error);
            alert("Error al enviar material.");
        }
    };

    const handleReturn = async (rental) => {
        try {
            await returnRental(rental.id, rental.items, "almacen1", user.uid);
            // fetchRentals();
        } catch (error) {
            console.error("Error returning rental:", error);
            alert("Error al recepcionar material.");
        }
    };

    const handleFinalize = async (rental) => {
        try {
            await finalizeRental(rental.id);
            // fetchRentals();
        } catch (error) {
            console.error("Error finalizing rental:", error);
            alert("Error al finalizar alquiler.");
        }
    };

    const handleDelete = async (rental) => {
        if (!window.confirm("¿Seguro que quieres eliminar este evento? Si estaba activo, el stock se restaurará automáticamente.")) {
            return;
        }

        try {
            await deleteRental(rental.id, rental);
            // fetchRentals();
        } catch (error) {
            console.error("Error deleting rental:", error);
            alert("Error al eliminar el evento.");
        }
    };

    const filteredProducts = products.filter(p =>
        normalizeText(p.full_name || p.name).includes(normalizeText(searchTerm)) ||
        normalizeText(p.sku).includes(normalizeText(searchTerm))
    );

    // Filter Rentals Logic
    const filteredRentals = rentals.filter(rental => {
        let matchesStatus = false;
        if (filterStatus === 'all') {
            matchesStatus = rental.status !== 'completed';
        } else {
            matchesStatus = rental.status === filterStatus;
        }

        const matchesSearch =
            normalizeText(rental.eventName).includes(normalizeText(searchQuery)) ||
            normalizeText(rental.clientName).includes(normalizeText(searchQuery));

        let matchesLogistics = true;
        if (logisticsFilter !== 'all') {
            // If filter is specific, match exact type. If no type, it won't match unless we handle empty? 
            // Request says: "Si no tiene tipo asignado, muestra un guion o 'N/A'". 
            // Usually undefined/null doesn't match specific strings.
            matchesLogistics = rental.deliveryType === logisticsFilter;
        }

        return matchesStatus && matchesSearch && matchesLogistics;
    });

    // Sorting Logic
    const sortedRentals = React.useMemo(() => {
        let sortableItems = [...filteredRentals];
        if (sortConfig.key !== null) {
            sortableItems.sort((a, b) => {
                let aValue, bValue;

                // Determine values based on key
                if (sortConfig.key === 'startDate') {
                    aValue = a.startDate ? new Date(a.startDate).getTime() : 0;
                    bValue = b.startDate ? new Date(b.startDate).getTime() : 0;
                } else if (sortConfig.key === 'eventName') {
                    aValue = (a.eventName || '').toLowerCase();
                    bValue = (b.eventName || '').toLowerCase();
                } else if (sortConfig.key === 'deliveryType') {
                    aValue = (a.deliveryType || '').toLowerCase();
                    bValue = (b.deliveryType || '').toLowerCase();
                } else if (sortConfig.key === 'status') {
                    aValue = (a.status || '').toLowerCase();
                    bValue = (b.status || '').toLowerCase();
                } else {
                    return 0;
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
    }, [filteredRentals, sortConfig]);

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const SortIcon = ({ columnKey }) => {
        if (sortConfig.key !== columnKey) return <ArrowUpDown className="w-3.5 h-3.5 ml-1.5 text-gray-300" />;
        return sortConfig.direction === 'asc'
            ? <ChevronUp className="w-3.5 h-3.5 ml-1.5 text-blue-600 dark:text-blue-400" />
            : <ChevronDown className="w-3.5 h-3.5 ml-1.5 text-blue-600 dark:text-blue-400" />;
    };


    const getDeliveryBadge = (type) => {
        switch (type) {
            case 'pickup':
                return (
                    <span className="inline-flex items-center px-3 py-1 rounded-md text-xs font-bold bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-600">
                        <Store className="w-3.5 h-3.5 mr-1.5" /> Recogida
                    </span>
                );
            case 'agency':
                return (
                    <span className="inline-flex items-center px-3 py-1 rounded-md text-xs font-bold bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-200 dark:border-orange-800">
                        <Box className="w-3.5 h-3.5 mr-1.5" /> Agencia
                    </span>
                );
            case 'own':
                return (
                    <span className="inline-flex items-center px-3 py-1 rounded-md text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                        <Truck className="w-3.5 h-3.5 mr-1.5" /> Propio
                    </span>
                );
            case 'bolo':
                return (
                    <span className="inline-flex items-center px-3 py-1 rounded-md text-xs font-bold bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 border border-purple-200 dark:border-purple-800">
                        <Star className="w-3.5 h-3.5 mr-1.5" /> Bolo / Montaje
                    </span>
                );
            default:
                return <span className="text-gray-400 text-xs">-</span>;
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'pending':
                return (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 uppercase tracking-wide">
                        <Clock className="w-3.5 h-3.5 mr-1.5" /> Pendiente
                    </span>
                );
            case 'active':
                return (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800 uppercase tracking-wide">
                        <Truck className="w-3.5 h-3.5 mr-1.5" /> Enviado
                    </span>
                );
            case 'review':
                return (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800 uppercase tracking-wide">
                        <Search className="w-3.5 h-3.5 mr-1.5" /> Revisión
                    </span>
                );
            case 'completed':
                return (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800 uppercase tracking-wide">
                        <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> Devuelto
                    </span>
                );
            default:
                return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">Desconocido</span>;
        }
    };

    const location = useLocation();

    return (
        <Layout>
            {location.pathname === '/rentals/calendar' ? (
                <RentalCalendar
                    rentals={rentals}
                    onEventClick={setSelectedRental}
                    onSlotSelect={(slotInfo) => {
                        // Open create modal with selected dates
                        setFormData({
                            ...formData,
                            startDate: format(slotInfo.start, 'yyyy-MM-dd'),
                            endDate: format(slotInfo.end, 'yyyy-MM-dd')
                        });
                        setShowModal(true);
                    }}
                />
            ) : (
                <>
                    <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Gestión de Eventos</h1>
                            <p className="text-gray-500 dark:text-gray-400 mt-1">Panel logístico de salidas y retornos</p>
                        </div>
                        {canOperateRentals && (
                            <button
                                onClick={() => setShowModal(true)}
                                className="flex items-center px-6 py-3 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-200 dark:shadow-none hover:bg-blue-700 transition-all font-bold transform hover:-translate-y-1"
                            >
                                <Plus className="w-5 h-5 mr-2" />
                                Nuevo Evento
                            </button>
                        )}
                    </div>

                    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col min-h-[600px]">
                        {/* Filters and Search Header */}
                        <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 space-y-4">
                            <div className="relative">
                                <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Buscar por cliente o evento..."
                                    className="w-full pl-12 pr-4 py-3 bg-gray-50 dark:bg-gray-900 border-0 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-blue-500 transition-all"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>

                            {/* Logistic Filter Dropdown */}
                            <div className="flex items-center gap-2">
                                <select
                                    className="px-4 py-3 bg-gray-50 dark:bg-gray-900 border-0 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-base font-medium text-gray-700 dark:text-gray-300 focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                    value={logisticsFilter}
                                    onChange={(e) => setLogisticsFilter(e.target.value)}
                                >
                                    <option value="all">Todos los Tipos</option>
                                    <option value="pickup">🏪 Recogida</option>
                                    <option value="agency">📦 Envío Agencia</option>
                                    <option value="own">🚚 Transporte Propio</option>
                                    <option value="bolo">🛠️ Montaje / Bolo</option>
                                </select>
                            </div>

                            {/* Custom Tab Navigation */}
                            <div className="flex space-x-1 overflow-x-auto pb-1 border-b border-gray-200 dark:border-gray-700 no-scrollbar px-4">
                                <style>{`
                                    .no-scrollbar::-webkit-scrollbar {
                                        display: none;
                                    }
                                    .no-scrollbar {
                                        -ms-overflow-style: none;
                                        scrollbar-width: none;
                                    }
                                `}</style>
                                {[
                                    { id: 'all', label: 'Activos' },
                                    { id: 'pending', label: 'Pendientes' },
                                    { id: 'active', label: 'En Curso' },
                                    { id: 'review', label: 'En Revisión' },
                                    { id: 'completed', label: 'Histórico' }
                                ].map((tab) => {
                                    const isActive = filterStatus === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            onClick={() => setFilterStatus(tab.id)}
                                            className={`px-6 py-4 text-base font-bold transition-all relative whitespace-nowrap uppercase tracking-wide cursor-pointer select-none ${isActive
                                                ? 'text-blue-600 dark:text-blue-400'
                                                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-t-lg'
                                                }`}
                                        >
                                            {tab.label}
                                            {isActive && (
                                                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-t-full"></div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* MOBILE CARD VIEW (< md) */}
                        <div className="md:hidden bg-gray-50 dark:bg-gray-900/50 p-3 space-y-3">
                            {loading ? (
                                <div className="text-center py-12 text-gray-500 text-sm">Cargando eventos...</div>
                            ) : filteredRentals.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <div className="bg-white dark:bg-gray-800 p-4 rounded-full mb-3 shadow-sm">
                                        <Calendar className="w-8 h-8 text-gray-300" />
                                    </div>
                                    <p className="text-gray-900 dark:text-white font-medium">No hay eventos</p>
                                    <p className="text-xs text-gray-500 mt-1">Intenta cambiar los filtros</p>
                                </div>
                            ) : (
                                filteredRentals.map((rental) => (
                                    <div
                                        key={rental.id}
                                        onClick={() => setSelectedRental(rental)}
                                        className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-200 dark:border-gray-700 active:scale-[0.99] transition-transform"
                                    >
                                        {/* Row 1: Header */}
                                        <div className="flex justify-between items-start mb-3">
                                            <div className="flex-1 mr-2 min-w-0">
                                                <h3 className="font-bold text-gray-900 dark:text-white text-base truncate leading-tight">
                                                    {rental.eventName}
                                                </h3>
                                                <div className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate mt-0.5">
                                                    {rental.clientName}
                                                </div>
                                            </div>
                                            <div className="shrink-0 scale-90 origin-top-right">
                                                {getStatusBadge(rental.status)}
                                            </div>
                                        </div>

                                        {/* Row 2: Info Grid */}
                                        <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm mb-4">
                                            {/* Dates */}
                                            <div className="col-span-2 flex items-center bg-gray-50 dark:bg-gray-700/50 rounded-lg p-2">
                                                <Calendar className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
                                                <div className="flex items-center gap-1 text-xs font-medium text-gray-700 dark:text-gray-300">
                                                    <span className="capitalize">{rental.startDate ? format(new Date(rental.startDate), 'dd MMM', { locale: es }) : '-'}</span>
                                                    <ArrowRight className="w-3 h-3 text-gray-400" />
                                                    <span className="capitalize">{rental.endDate ? format(new Date(rental.endDate), 'dd MMM', { locale: es }) : '-'}</span>
                                                </div>
                                            </div>

                                            {/* Items Count */}
                                            <div className="flex items-center text-gray-600 dark:text-gray-400 text-xs">
                                                <Box className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                                                <span className="font-semibold">{rental.items?.length || 0}</span>&nbsp;items
                                            </div>

                                            {/* Logistics */}
                                            <div className="flex items-center justify-end">
                                                {getDeliveryBadge(rental.deliveryType)}
                                            </div>
                                        </div>

                                        {/* Row 3: Actions Footer */}
                                        <div className="border-t border-gray-100 dark:border-gray-700 pt-3 flex items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
                                            {/* Main Action Button */}
                                            <div className="flex-1">
                                                {canOperateRentals && rental.status === 'pending' && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDispatch(rental); }}
                                                        className="w-full flex justify-center items-center px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg active:bg-blue-700 transition-colors"
                                                    >
                                                        <Truck className="w-3.5 h-3.5 mr-1.5" /> ENVIAR
                                                    </button>
                                                )}
                                                {canOperateRentals && rental.status === 'active' && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleReturn(rental); }}
                                                        className="w-full flex justify-center items-center px-3 py-2 bg-purple-600 text-white text-xs font-bold rounded-lg active:bg-purple-700 transition-colors"
                                                    >
                                                        <ArrowRight className="w-3.5 h-3.5 mr-1.5" /> RECEPCIONAR
                                                    </button>
                                                )}
                                                {canOperateRentals && rental.status === 'review' && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleFinalize(rental); }}
                                                        className="w-full flex justify-center items-center px-3 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg active:bg-emerald-700 transition-colors"
                                                    >
                                                        <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> CERRAR
                                                    </button>
                                                )}
                                                {rental.status === 'completed' && (
                                                    <span className="text-xs text-gray-400 font-medium italic block text-center">Finalizado</span>
                                                )}
                                            </div>

                                            {/* Edit / Delete Icons */}
                                            <div className="flex items-center gap-1 border-l border-gray-100 dark:border-gray-700 pl-3">
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setSelectedRental(rental); }}
                                                    className="p-2 text-gray-400 hover:text-blue-600 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                {canDeleteRentals && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDelete(rental); }}
                                                        className="p-2 text-gray-400 hover:text-red-600 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* DESKTOP TABLE VIEW (>= md) */}
                        <div className="overflow-x-auto flex-1 bg-white dark:bg-gray-800 hidden md:block">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50/50 dark:bg-gray-900/50 text-gray-400 dark:text-gray-500 uppercase text-xs font-bold tracking-wider border-b border-gray-100 dark:border-gray-700">
                                    <tr>
                                        <th
                                            className={`px-6 py-5 text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${sortConfig.key === 'eventName' ? 'text-blue-600 dark:text-blue-400' : ''}`}
                                            onClick={() => handleSort('eventName')}
                                        >
                                            <div className="flex items-center">
                                                Evento / Cliente
                                                <SortIcon columnKey="eventName" />
                                            </div>
                                        </th>
                                        <th
                                            className={`px-6 py-5 text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${sortConfig.key === 'startDate' ? 'text-blue-600 dark:text-blue-400' : ''}`}
                                            onClick={() => handleSort('startDate')}
                                        >
                                            <div className="flex items-center">
                                                Fechas
                                                <SortIcon columnKey="startDate" />
                                            </div>
                                        </th>
                                        <th className="px-6 py-5 text-center text-xs font-bold uppercase tracking-wider">Material</th>
                                        <th
                                            className={`px-6 py-5 text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${sortConfig.key === 'deliveryType' ? 'text-blue-600 dark:text-blue-400' : ''}`}
                                            onClick={() => handleSort('deliveryType')}
                                        >
                                            <div className="flex items-center">
                                                Logística
                                                <SortIcon columnKey="deliveryType" />
                                            </div>
                                        </th>
                                        <th
                                            className={`px-6 py-5 text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${sortConfig.key === 'status' ? 'text-blue-600 dark:text-blue-400' : ''}`}
                                            onClick={() => handleSort('status')}
                                        >
                                            <div className="flex items-center">
                                                Estado
                                                <SortIcon columnKey="status" />
                                            </div>
                                        </th>
                                        <th className="px-6 py-5 text-right text-xs font-bold uppercase tracking-wider">Acciones Logísticas</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                                    {loading ? (
                                        <tr><td colSpan="5" className="px-6 py-12 text-center text-gray-500">Cargando panel logístico...</td></tr>
                                    ) : filteredRentals.length === 0 ? (
                                        <tr>
                                            <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                                                <div className="flex flex-col items-center justify-center">
                                                    <Calendar className="w-12 h-12 text-gray-300 mb-3" />
                                                    <p className="text-lg font-medium text-gray-900 dark:text-gray-100">No hay eventos en esta categoría</p>
                                                    <p className="text-sm text-gray-500 dark:text-gray-400">Intenta cambiar el filtro de estado</p>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        sortedRentals.map((rental) => (
                                            <tr
                                                key={rental.id}
                                                onClick={() => {
                                                    console.log("Opening rental:", rental);
                                                    setSelectedRental(rental);
                                                }}
                                                className="group hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors cursor-pointer"
                                            >
                                                {/* Event & Client */}
                                                <td className="px-6 py-5">
                                                    <div>
                                                        <div className="text-lg font-bold text-gray-900 dark:text-white mb-0.5 group-hover:text-blue-600 transition-colors">
                                                            {rental.eventName}
                                                        </div>
                                                        <div className="flex items-center text-sm text-gray-500 dark:text-gray-400">
                                                            <User className="w-3.5 h-3.5 mr-1" />
                                                            {rental.clientName}
                                                            {rental.customerCompany && <span className="ml-1 text-gray-400">({rental.customerCompany})</span>}
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Dates */}
                                                <td className="px-6 py-5">
                                                    <div className="flex flex-col gap-1">
                                                        <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                                                            <Calendar className="w-3.5 h-3.5 mr-2 text-emerald-500" />
                                                            <span className="font-mono text-xs font-bold">
                                                                {rental.startDate ? format(new Date(rental.startDate), 'dd/MM/yyyy') : '-'}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                                                            <Calendar className="w-3.5 h-3.5 mr-2 text-rose-500" />
                                                            <span className="font-mono text-xs font-bold">
                                                                {rental.endDate ? format(new Date(rental.endDate), 'dd/MM/yyyy') : '-'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Items */}
                                                <td className="px-6 py-5 text-center">
                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-bold text-xs border border-gray-200 dark:border-gray-600">
                                                        <Box className="w-3.5 h-3.5 mr-1.5" />
                                                        {rental.items?.length || 0}
                                                    </span>
                                                </td>

                                                {/* Logistics */}
                                                <td className="px-6 py-5">
                                                    {getDeliveryBadge(rental.deliveryType)}
                                                </td>

                                                {/* Status */}
                                                <td className="px-6 py-5">
                                                    {getStatusBadge(rental.status)}
                                                </td>

                                                {/* Actions */}
                                                <td className="px-6 py-5 text-right" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex items-center justify-end gap-2">
                                                        {canOperateRentals && rental.status === 'pending' && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleDispatch(rental);
                                                                }}
                                                                className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm shadow-blue-200 dark:shadow-none transition-all"
                                                            >
                                                                <Truck className="w-3.5 h-3.5 mr-1.5" />
                                                                ENVIAR
                                                            </button>
                                                        )}
                                                        {canOperateRentals && rental.status === 'active' && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleReturn(rental);
                                                                }}
                                                                className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-sm shadow-purple-200 dark:shadow-none transition-all"
                                                            >
                                                                <ArrowRight className="w-3.5 h-3.5 mr-1.5" />
                                                                RECEPCIONAR
                                                            </button>
                                                        )}
                                                        {canOperateRentals && rental.status === 'review' && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleFinalize(rental);
                                                                }}
                                                                className="flex items-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm shadow-emerald-200 dark:shadow-none transition-all"
                                                            >
                                                                <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                                                                CERRAR
                                                            </button>
                                                        )}

                                                        <div className="h-8 w-px bg-gray-200 dark:bg-gray-700 mx-1"></div>
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedRental(rental);
                                                                }}
                                                                className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors border border-transparent hover:border-blue-100"
                                                                title="Editar"
                                                            >
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            {canDeleteRentals && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleDelete(rental);
                                                                    }}
                                                                    className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                                                    title="Eliminar"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {/* Create Rental Modal */}
            {
                showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
                        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full p-8 relative my-8 animate-fadeIn">
                            <button
                                onClick={() => setShowModal(false)}
                                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                            >
                                <X className="w-6 h-6" />
                            </button>

                            <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-white">Nuevo Evento / Alquiler</h2>

                            <form onSubmit={handleCreateRental} className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Nombre del Evento</label>
                                        <input
                                            type="text"
                                            required
                                            className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all"
                                            value={formData.eventName}
                                            onChange={e => setFormData({ ...formData, eventName: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Cliente</label>
                                        <input
                                            type="text"
                                            required
                                            className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all"
                                            value={formData.clientName}
                                            onChange={e => setFormData({ ...formData, clientName: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Empresa (Opcional)</label>
                                        <input
                                            type="text"
                                            className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all"
                                            value={formData.customerCompany}
                                            onChange={e => setFormData({ ...formData, customerCompany: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">
                                            Tipo de Logística <span className="text-red-500">*</span>
                                        </label>
                                        <select
                                            className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                            value={formData.deliveryType}
                                            onChange={e => setFormData({ ...formData, deliveryType: e.target.value })}
                                            required
                                        >
                                            <option value="pickup">🏪 Recogida en Almacén</option>
                                            <option value="agency">📦 Envío Agencia</option>
                                            <option value="own">🚚 Transporte Propio</option>
                                            <option value="bolo">🛠️ Montaje / Bolo</option>
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Datos de Envío</label>
                                        <textarea
                                            className="w-full p-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all"
                                            rows="2"
                                            value={formData.shippingDetails}
                                            onChange={e => setFormData({ ...formData, shippingDetails: e.target.value })}
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Fecha Inicio</label>
                                            <input
                                                type="date"
                                                required
                                                className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                                value={formData.startDate}
                                                onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Hora Inicio</label>
                                            <input
                                                type="time"
                                                required
                                                className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                                value={formData.startTime}
                                                onChange={e => setFormData({ ...formData, startTime: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Fecha Fin</label>
                                            <input
                                                type="date"
                                                required
                                                className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                                value={formData.endDate}
                                                onChange={e => setFormData({ ...formData, endDate: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-2">Hora Fin</label>
                                            <input
                                                type="time"
                                                required
                                                className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                                                value={formData.endTime}
                                                onChange={e => setFormData({ ...formData, endTime: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="border-t dark:border-gray-700 pt-6">
                                    <div className="flex justify-between items-center mb-3">
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Asignar Material</h3>
                                        <button
                                            type="button"
                                            onClick={() => setIsCustomItem(!isCustomItem)}
                                            className={`flex items-center text-sm font-medium transition-colors ${isCustomItem ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}`}
                                        >
                                            <Edit2 className="w-4 h-4 mr-1" />
                                            {isCustomItem ? 'Volver al buscador' : 'Añadir artículo manual'}
                                        </button>
                                    </div>
                                    <div className="flex gap-4 mb-4">
                                        <div className="flex-1 relative">
                                            {isCustomItem ? (
                                                <input
                                                    type="text"
                                                    placeholder="Nombre del artículo manual..."
                                                    className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all font-medium"
                                                    value={customItemName}
                                                    onChange={e => setCustomItemName(e.target.value)}
                                                />
                                            ) : (
                                                <>
                                                    <input
                                                        type="text"
                                                        placeholder="Buscar producto..."
                                                        className="w-full h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base focus:ring-2 focus:ring-blue-500 transition-all font-medium"
                                                        value={searchTerm}
                                                        onChange={e => setSearchTerm(e.target.value)}
                                                    />
                                                    {searchTerm && (
                                                        <div className="absolute z-10 w-full bg-white dark:bg-gray-700 border dark:border-gray-600 rounded-lg mt-1 max-h-48 overflow-y-auto shadow-2xl">
                                                            {filteredProducts.map(p => (
                                                                <div
                                                                    key={p.id}
                                                                    className="p-3 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer text-base dark:text-white border-b border-gray-50 dark:border-gray-600/50 last:border-0"
                                                                    onClick={() => {
                                                                        setSelectedProduct(p);
                                                                        setSearchTerm(p.full_name || p.name);
                                                                    }}
                                                                >
                                                                    {p.full_name || p.name} (Stock: {p.stock?.almacen1 + p.stock?.almacen2 || 0})
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        <input
                                            type="number"
                                            min="1"
                                            className="w-24 h-12 px-4 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white text-base text-center font-bold"
                                            value={quantity}
                                            onChange={e => setQuantity(e.target.value)}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddItem}
                                            disabled={isCustomItem ? !customItemName.trim() : !selectedProduct}
                                            className="h-12 px-6 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg font-bold text-gray-700 dark:text-gray-200 transition-colors uppercase tracking-wide text-sm"
                                        >
                                            Añadir
                                        </button>
                                    </div>

                                    <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 min-h-[100px]">
                                        {formData.items.length === 0 ? (
                                            <p className="text-gray-500 text-sm text-center">No hay items asignados</p>
                                        ) : (
                                            <ul className="space-y-2">
                                                {formData.items.map((item, index) => (
                                                    <li key={index} className="flex justify-between items-center text-sm bg-white dark:bg-gray-800 p-2 rounded border dark:border-gray-700">
                                                        <span className="dark:text-white">
                                                            {item.productName} 
                                                            {item.is_custom && <span className="ml-2 text-xs text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-full font-medium">Manual</span>}
                                                            <span className="ml-2">(x{item.quantity})</span>
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveItem(index)}
                                                            className="text-red-500 hover:text-red-700"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </div>

                                <div className="pt-4 flex justify-end space-x-3">
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="px-6 py-3 text-base font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600 transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isCreating}
                                        className={`px-6 py-3 text-base font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-lg shadow-blue-200 dark:shadow-none transition-all transform active:scale-95 ${isCreating ? 'opacity-70 cursor-not-allowed' : ''}`}
                                    >
                                        {isCreating ? (
                                            <>
                                                <Loader className="w-5 h-5 mr-2 animate-spin" /> Creando...
                                            </>
                                        ) : (
                                            "Crear Evento"
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div >
                )
            }

            {/* Rental Detail Modal */}
            {
                selectedRental && (
                    <RentalDetailModal
                        rental={selectedRental}
                        products={products}
                        onClose={() => setSelectedRental(null)}
                        onUpdate={async () => {
                            await fetchRentals();
                            const data = await getAllRentals();
                            setRentals(data);
                            const updated = data.find(r => r.id === selectedRental.id);
                            if (updated) setSelectedRental(updated);
                        }}
                    />
                )
            }
        </Layout >
    );
};

export default Rentals;
