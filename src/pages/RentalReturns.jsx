import React, { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { getAllRentals } from '../services/rentalService';
import RentalDetailModal from '../components/RentalDetailModal';
import { getAllProducts } from '../services/productService';
import { AlertTriangle, Clock, CheckCircle, Calendar, Box, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const RentalReturns = () => {
    const [rentals, setRentals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedRental, setSelectedRental] = useState(null);
    const [products, setProducts] = useState([]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [rentalsData, productsData] = await Promise.all([
                getAllRentals(),
                getAllProducts()
            ]);

            // Filter only ACTIVE (Enviado) rentals
            const activeRentals = rentalsData.filter(r => r.status === 'active');

            // Sort by end date (oldest first - most urgent)
            activeRentals.sort((a, b) => {
                const dateA = a.endDate?.toDate ? a.endDate.toDate() : new Date(a.endDate);
                const dateB = b.endDate?.toDate ? b.endDate.toDate() : new Date(b.endDate);
                return dateA - dateB;
            });

            setRentals(activeRentals);
            setProducts(productsData);
        } catch (error) {
            console.error("Error fetching data:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleUpdate = () => {
        fetchData();
        // If the rental is no longer active (e.g. returned), close the modal
        // But we can't easily check that here without re-fetching specific rental.
        // For now, we'll keep the modal open or close it if we want strict UX.
        // Let's close it to force refresh of the list.
        setSelectedRental(null);
    };

    const isOverdue = (dateString) => {
        if (!dateString) return false;
        const end = dateString.toDate ? dateString.toDate() : new Date(dateString);
        const now = new Date();
        // Reset time part for accurate day comparison if needed, but strict timestamp is fine
        return now > end;
    };

    const isToday = (dateString) => {
        if (!dateString) return false;
        const end = dateString.toDate ? dateString.toDate() : new Date(dateString);
        const now = new Date();
        return end.getDate() === now.getDate() &&
            end.getMonth() === now.getMonth() &&
            end.getFullYear() === now.getFullYear();
    };

    const getTimeStatus = (rental) => {
        if (isOverdue(rental.endDate)) {
            return (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    RETRASO
                </span>
            );
        } else if (isToday(rental.endDate)) {
            return (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400">
                    <Clock className="w-3 h-3 mr-1" />
                    Hoy
                </span>
            );
        } else {
            return (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    En tiempo
                </span>
            );
        }
    };

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gestión de Devoluciones</h1>
                <p className="text-gray-500 dark:text-gray-400">Control de retornos pendientes y alertas de retraso</p>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">

                    {/* MOBILE CARD VIEW (< md) */}
                    <div className="md:hidden bg-gray-50 dark:bg-gray-900/50 p-3 space-y-3">
                        {loading ? (
                            <div className="text-center py-12 text-gray-500 text-sm">Cargando devoluciones...</div>
                        ) : rentals.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <div className="bg-white dark:bg-gray-800 p-4 rounded-full mb-3 shadow-sm">
                                    <CheckCircle className="w-8 h-8 text-green-500" />
                                </div>
                                <p className="text-gray-900 dark:text-white font-medium">Todo devuelto</p>
                                <p className="text-xs text-gray-500 mt-1">No hay retornos pendientes</p>
                            </div>
                        ) : (
                            rentals.map((rental) => {
                                const overdue = isOverdue(rental.endDate);
                                return (
                                    <div
                                        key={rental.id}
                                        onClick={() => setSelectedRental(rental)}
                                        className={`bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-200 dark:border-gray-700 active:scale-[0.99] transition-transform ${overdue ? 'border-l-4 border-l-red-500' : ''}`}
                                    >
                                        {/* Row 1: Header */}
                                        <div className="flex justify-between items-start mb-2">
                                            <div className="flex-1 mr-2 min-w-0">
                                                <h3 className="font-bold text-gray-900 dark:text-white text-base truncate leading-tight">
                                                    {rental.eventName}
                                                </h3>
                                                <div className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate mt-0.5">
                                                    {rental.clientName}
                                                </div>
                                            </div>
                                            <div className="shrink-0 scale-90 origin-top-right">
                                                {getTimeStatus(rental)}
                                            </div>
                                        </div>

                                        {/* Row 2: Info Grid */}
                                        <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm mb-4">
                                            {/* Date */}
                                            <div className="flex items-center text-gray-700 dark:text-gray-300">
                                                <Calendar className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
                                                <span className="text-xs font-bold capitalize">
                                                    {rental.endDate ? (rental.endDate.toDate ? format(rental.endDate.toDate(), 'dd MMM', { locale: es }) : format(new Date(rental.endDate), 'dd MMM', { locale: es })) : '-'}
                                                </span>
                                            </div>

                                            {/* Items Count */}
                                            <div className="flex items-center justify-end text-gray-600 dark:text-gray-400 text-xs">
                                                <Box className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                                                <span className="font-semibold">{rental.items?.length || 0}</span>&nbsp;items
                                            </div>
                                        </div>

                                        {/* Row 3: Action Button */}
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setSelectedRental(rental); }}
                                            className="w-full flex justify-center items-center px-3 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white text-xs font-bold rounded-lg transition-colors border border-gray-200 dark:border-gray-600"
                                        >
                                            Gestionar Devolución <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* DESKTOP TABLE VIEW (>= md) */}
                    <div className="overflow-x-auto hidden md:block">
                        <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                            <thead className="bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-300 uppercase font-medium">
                                <tr>
                                    <th className="px-6 py-3">Evento</th>
                                    <th className="px-6 py-3">Cliente</th>
                                    <th className="px-6 py-3">Fecha Retorno</th>
                                    <th className="px-6 py-3">Items</th>
                                    <th className="px-6 py-3">Estado Tiempo</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                {loading ? (
                                    <tr><td colSpan="5" className="px-6 py-8 text-center">Cargando devoluciones...</td></tr>
                                ) : rentals.length === 0 ? (
                                    <tr><td colSpan="5" className="px-6 py-8 text-center">No hay devoluciones pendientes</td></tr>
                                ) : (
                                    rentals.map((rental) => {
                                        const overdue = isOverdue(rental.endDate);
                                        return (
                                            <tr
                                                key={rental.id}
                                                onClick={() => setSelectedRental(rental)}
                                                className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer ${overdue ? 'bg-red-50 dark:bg-red-900/10' : ''}`}
                                            >
                                                <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                                                    {rental.eventName}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {rental.clientName}
                                                </td>
                                                <td className="px-6 py-4 font-medium">
                                                    {rental.endDate instanceof Object ? rental.endDate.toDate().toLocaleDateString() : new Date(rental.endDate).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4">{rental.items?.length || 0} items</td>
                                                <td className="px-6 py-4">
                                                    {getTimeStatus(rental)}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {selectedRental && (
                <RentalDetailModal
                    rental={selectedRental}
                    onClose={() => setSelectedRental(null)}
                    onUpdate={handleUpdate}
                    products={products}
                />
            )}
        </Layout>
    );
};

export default RentalReturns;
