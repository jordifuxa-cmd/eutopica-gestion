import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { getRentalById, dispatchRental, returnRental, toggleItemPrepared } from '../services/rentalService';
import { ArrowLeft, Calendar, User, Package, Clock, ArrowRight, CheckCircle, Archive, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const RentalDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [rental, setRental] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchRental = async () => {
            if (!id || id === 'undefined') {
                console.warn("Invalid rental ID:", id);
                navigate('/rentals');
                return;
            }

            try {
                const data = await getRentalById(id);
                if (data) {
                    setRental(data);
                } else {
                    // If not found, navigate back to list
                    console.warn("Rental not found, redirecting to list");
                    navigate('/rentals');
                }
            } catch (error) {
                console.error("Error fetching rental:", error);
                alert("Error al cargar el evento");
                navigate('/rentals');
            } finally {
                setLoading(false);
            }
        };

        fetchRental();
    }, [id, navigate]);

    const handleDispatch = async () => {
        const warehouse = prompt("¿Desde qué almacén deseas despachar? (Almacén 0, Almacén 1, Almacén 2)", "Almacén 1");
        if (!warehouse) return;

        if (window.confirm(`¿Confirmas el envío de material para "${rental.eventName}" desde ${warehouse}?`)) {
            try {
                await dispatchRental(rental.id, rental.items, warehouse, user.uid);
                // Refresh data
                const updatedRental = await getRentalById(id);
                setRental(updatedRental);
                alert("Material enviado correctamente.");
            } catch (error) {
                console.error("Error dispatching rental:", error);
                alert("Error al enviar material.");
            }
        }
    };

    const handleReturn = async () => {
        const warehouse = prompt("¿A qué almacén retorna el material? (Almacén 0, Almacén 1, Almacén 2)", rental.warehouse || "Almacén 1");
        if (!warehouse) return;

        if (window.confirm(`¿Confirmas la devolución de material para "${rental.eventName}" a ${warehouse}?`)) {
            try {
                await returnRental(rental.id, rental.items, warehouse, user.uid);
                // Refresh data
                const updatedRental = await getRentalById(id);
                setRental(updatedRental);
                alert("Material devuelto correctamente.");
            } catch (error) {
                console.error("Error returning rental:", error);
                alert("Error al devolver material.");
            }
        }
    };

    const handleTogglePrepared = async (index, currentState) => {
        // Optimistic update
        const newItems = [...rental.items];
        newItems[index] = { ...newItems[index], is_prepared: !currentState };
        setRental({ ...rental, items: newItems });
        
        try {
            await toggleItemPrepared(rental.id, index, currentState);
        } catch (error) {
            console.error("Error toggling item prepare state:", error);
            // Revert on error
            const revertedItems = [...rental.items];
            revertedItems[index] = { ...revertedItems[index], is_prepared: currentState };
            setRental({ ...rental, items: revertedItems });
            alert("Error al actualizar el estado de preparación.");
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'pending':
                return <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"><Clock className="w-4 h-4 mr-2" /> Pendiente enviar</span>;
            case 'active':
                return <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"><ArrowRight className="w-4 h-4 mr-2" /> Enviado</span>;
            case 'completed':
                return <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"><CheckCircle className="w-4 h-4 mr-2" /> Devuelto</span>;
            default:
                return <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-800">Desconocido</span>;
        }
    };

    if (loading) {
        return (
            <Layout>
                <div className="flex justify-center items-center h-64">
                    <p className="text-gray-500 dark:text-gray-400">Cargando detalles del evento...</p>
                </div>
            </Layout>
        );
    }

    if (!rental) return null;

    return (
        <Layout>
            <div className="mb-6">
                <Link to="/rentals" className="inline-flex items-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 mb-4 transition-colors">
                    <ArrowLeft className="w-4 h-4 mr-1" />
                    Volver a la lista
                </Link>

                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{rental.eventName}</h1>
                            {getStatusBadge(rental.status)}
                        </div>
                        <div className="flex items-center text-gray-500 dark:text-gray-400 space-x-4">
                            <span className="flex items-center"><User className="w-4 h-4 mr-1" /> {rental.clientName}</span>
                            <span className="flex items-center"><Calendar className="w-4 h-4 mr-1" /> {rental.startDate} - {rental.endDate}</span>
                        </div>
                    </div>

                    <div className="flex gap-3">
                        {rental.status === 'pending' && (
                            <button
                                onClick={handleDispatch}
                                className="flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium shadow-sm transition-colors"
                            >
                                <ArrowRight className="w-5 h-5 mr-2" />
                                ENVIAR MATERIAL
                            </button>
                        )}
                        {rental.status === 'active' && (
                            <button
                                onClick={handleReturn}
                                className="flex items-center px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium shadow-sm transition-colors"
                            >
                                <CheckCircle className="w-5 h-5 mr-2" />
                                DEVOLUCIÓN
                            </button>
                        )}
                        {rental.status === 'completed' && (
                            <div className="flex items-center px-6 py-3 bg-gray-100 text-gray-500 rounded-lg dark:bg-gray-800 dark:text-gray-400 font-medium border border-gray-200 dark:border-gray-700">
                                <Archive className="w-5 h-5 mr-2" />
                                Evento Archivado
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden mb-6">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center">
                        <Package className="w-5 h-5 mr-2" />
                        Lista de Material
                    </h2>
                </div>
                <div className="p-4 space-y-4">
                    {rental.items && rental.items.length > 0 ? (
                        rental.items.map((item, index) => (
                            <div key={index} className={`border rounded-xl p-5 shadow-sm transition-colors duration-300 ${item.is_prepared ? 'bg-green-50/50 dark:bg-green-900/10 border-green-200 dark:border-green-800' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'}`}>
                                <div className={`text-base font-bold break-words transition-all ${item.is_prepared ? 'text-gray-500 dark:text-gray-400 opacity-80' : 'text-gray-800 dark:text-white'}`}>
                                    <span className={item.is_prepared ? 'line-through' : ''}>{item.productName}</span>
                                    <div className="text-sm font-normal text-gray-500 dark:text-gray-400 mt-1 no-underline">
                                        SKU: {item.sku || '-'}
                                    </div>
                                </div>
                                
                                <hr className={`my-3 transition-colors ${item.is_prepared ? 'border-green-100 dark:border-green-800/50' : 'border-gray-100 dark:border-gray-700'}`} />
                                
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => handleTogglePrepared(index, item.is_prepared)}
                                            className={`rounded-full w-8 h-8 flex items-center justify-center transition-all flex-shrink-0 ${item.is_prepared ? 'bg-green-500 border-2 border-green-500 text-white shadow-md' : 'border-2 border-gray-300 text-gray-400 hover:border-gray-400 hover:text-gray-500 dark:border-gray-600 dark:text-gray-500'}`}
                                            title={item.is_prepared ? "Desmarcar preparación" : "Marcar como preparado"}
                                        >
                                            <Check className="w-5 h-5" />
                                        </button>
                                        <div className={`font-black text-lg px-4 py-1 rounded-lg transition-colors ${item.is_prepared ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'}`}>
                                            x{item.quantity} Unidades
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-base bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl">
                            No hay items asignados a este evento.
                        </div>
                    )}
                </div>
            </div>
        </Layout>
    );
};

export default RentalDetail;
