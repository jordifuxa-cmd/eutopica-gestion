import React, { useState, useEffect, useRef } from 'react';
import { X, Calendar, User, Package, Clock, ArrowRight, CheckCircle, Archive, Edit2, Save, Trash2, Plus, Loader, Check } from 'lucide-react';
import { updateRental, dispatchRental, returnRental, finalizeRental, revertRentalStatus, toggleItemPrepared } from '../services/rentalService';
import { getVariantsForSelector } from '../services/productService';
import { normalizeText } from '../utils/textUtils';
import { useAuth } from '../contexts/AuthContext';

const RentalDetailModal = ({ rental, onClose, onUpdate, products }) => {
    const { user } = useAuth();
    const [isEditing, setIsEditing] = useState(false);
    const [editedRental, setEditedRental] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [quantity, setQuantity] = useState(1);
    const [warehouseNotes, setWarehouseNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const isSubmittingRef = useRef(false);
    const [saveNoteSuccess, setSaveNoteSuccess] = useState(false);

    // NEW: Variants Selector State
    const [selectorProducts, setSelectorProducts] = useState([]);
    const [isLoadingVariants, setIsLoadingVariants] = useState(true);
    const [showDropdown, setShowDropdown] = useState(false);
    const [isCustomItem, setIsCustomItem] = useState(false);
    const [customItemName, setCustomItemName] = useState('');

    useEffect(() => {
        if (rental) {
            setEditedRental({ ...rental });
            setWarehouseNotes(rental.warehouseNotes || '');
        }
    }, [rental]);

    // NEW: Load variants for selector
    useEffect(() => {
        const loadVariants = async () => {
            setIsLoadingVariants(true);
            try {
                const items = await getVariantsForSelector();
                setSelectorProducts(items);
            } catch (error) {
                console.error("Error loading variants:", error);
            } finally {
                setIsLoadingVariants(false);
            }
        };
        loadVariants();
    }, []);

    if (!rental || !editedRental) return null;

    const handleSave = async () => {
        if (isSubmittingRef.current) return;
        isSubmittingRef.current = true;
        setIsSubmitting(true);

        try {
            await updateRental(rental.id, { ...editedRental, warehouseNotes });
            onUpdate();
            setIsEditing(false);
            alert("Cambios guardados correctamente.");
        } catch (error) {
            console.error("Error updating rental:", error);
            alert("Error al guardar los cambios.");
        } finally {
            isSubmittingRef.current = false;
            setIsSubmitting(false);
        }
    };

    const handleSaveNote = async () => {
        if (isSubmitting) return;

        setIsSubmitting(true);
        try {
            await updateRental(rental.id, { warehouseNotes });
            onUpdate();
            setSaveNoteSuccess(true);
            setTimeout(() => setSaveNoteSuccess(false), 2000);
        } catch (error) {
            console.error("Error saving note:", error);
            alert("Error al guardar la nota.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDispatch = async () => {
        try {
            await dispatchRental(rental.id, rental.items, "almacen1", user.uid, warehouseNotes);
            onUpdate();
            onClose();
        } catch (error) {
            console.error("Error dispatching rental:", error);
            alert("Error al enviar material.");
        }
    };

    const handleReturn = async () => {
        try {
            await returnRental(rental.id, rental.items, "almacen1", user.uid, warehouseNotes);
            onUpdate();
            onClose();
        } catch (error) {
            console.error("Error returning rental:", error);
            alert("Error al devolver material.");
        }
    };

    const handleFinalize = async () => {
        try {
            await finalizeRental(rental.id);
            onUpdate();
            onClose();
        } catch (error) {
            console.error("Error finalizing rental:", error);
            alert("Error al finalizar alquiler.");
        }
    };

    const handleRollback = async () => {
        if (!confirm("⚠️ ¿Estás seguro de que quieres volver al estado anterior?\n\nEl stock se ajustará automáticamente según corresponda.\n(Active->Pending: Se devuelve stock)\n(Review->Active: Se resta stock)")) {
            return;
        }
        try {
            await revertRentalStatus(rental.id, rental.status, rental.items, "almacen1", user.uid);
            onUpdate();
            alert("Estado revertido correctamente.");
        } catch (error) {
            console.error("Error reverting status:", error);
            alert("Error al deshacer el cambio de estado.");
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
            setEditedRental({
                ...editedRental,
                items: [...(editedRental.items || []), newItem]
            });
            setCustomItemName('');
            setQuantity(1);
            return;
        }

        if (!selectedProduct) return;

        const qty = parseInt(quantity);
        // Check total stock (sum of all warehouses)
        const totalStock = (selectedProduct.stock?.almacen1 || 0) + (selectedProduct.stock?.almacen2 || 0);

        if (qty > totalStock) {
            alert(`Stock insuficiente. Solo hay ${totalStock} unidades disponibles.`);
            return;
        }

        const newItem = {
            productId: selectedProduct.product_id,
            variantId: selectedProduct.variant_id,
            productName: selectedProduct.full_name,
            sku: selectedProduct.sku,
            productType: selectedProduct.type || 'rental',
            quantity: qty
        };

        setEditedRental({
            ...editedRental,
            items: [...(editedRental.items || []), newItem]
        });

        setSelectedProduct(null);
        setQuantity(1);
        setSearchTerm('');
        setShowDropdown(false);
    };

    const handleRemoveItem = (index) => {
        const newItems = [...editedRental.items];
        newItems.splice(index, 1);
        setEditedRental({ ...editedRental, items: newItems });
    };

    const handleTogglePrepared = async (index, currentState) => {
        // Optimistic UI
        const newItems = [...editedRental.items];
        newItems[index] = { ...newItems[index], is_prepared: !currentState };
        setEditedRental({ ...editedRental, items: newItems });

        try {
            await toggleItemPrepared(rental.id, index, currentState);
        } catch (error) {
            console.error("Error toggling item prepare state:", error);
            const revertedItems = [...editedRental.items];
            revertedItems[index] = { ...revertedItems[index], is_prepared: currentState };
            setEditedRental({ ...editedRental, items: revertedItems });
            alert("Error al actualizar el estado de preparación.");
        }
    };

    // Use selectorProducts for filtering
    const filteredSelectorProducts = selectorProducts.filter(p =>
        normalizeText(p.full_name).includes(normalizeText(searchTerm)) ||
        (p.sku && normalizeText(p.sku).includes(normalizeText(searchTerm)))
    );

    const getStatusBadge = (status) => {
        switch (status) {
            case 'pending': return <span className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-bold bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800 uppercase tracking-wide"><Clock className="w-4 h-4 mr-2" /> Pendiente enviar</span>;
            case 'active': return <span className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800 uppercase tracking-wide"><ArrowRight className="w-4 h-4 mr-2" /> Enviado</span>;
            case 'review': return <span className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-bold bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 border border-purple-200 dark:border-purple-800 uppercase tracking-wide"><Clock className="w-4 h-4 mr-2" /> En Revisión</span>;
            case 'completed': return <span className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-bold bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-800 uppercase tracking-wide"><CheckCircle className="w-4 h-4 mr-2" /> Devuelto</span>;
            default: return <span className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-medium bg-gray-100 text-gray-800 border border-gray-200 uppercase tracking-wide">Desconocido</span>;
        }
    };

    const formatDate = (date) => {
        if (!date) return 'N/A';
        if (date.seconds) return new Date(date.seconds * 1000).toLocaleDateString();
        return new Date(date).toLocaleDateString();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-4xl w-full relative my-8 flex flex-col max-h-[90vh] overflow-y-auto pb-20">
                {/* Header */}
                <div className="flex justify-between items-start p-6 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex-1">
                        {isEditing ? (
                            <div className="space-y-3">
                                <input
                                    type="text"
                                    className="text-2xl font-bold text-gray-900 dark:text-white bg-transparent border-b border-gray-300 dark:border-gray-600 focus:outline-none focus:border-blue-500 w-full"
                                    value={editedRental.eventName}
                                    onChange={(e) => setEditedRental({ ...editedRental, eventName: e.target.value })}
                                    placeholder="Nombre del Evento"
                                />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <input
                                        type="text"
                                        className="text-sm text-gray-500 dark:text-gray-400 bg-transparent border-b border-gray-300 dark:border-gray-600 focus:outline-none focus:border-blue-500"
                                        value={editedRental.clientName}
                                        onChange={(e) => setEditedRental({ ...editedRental, clientName: e.target.value })}
                                        placeholder="Nombre del Cliente"
                                    />
                                    <input
                                        type="text"
                                        className="text-sm text-gray-500 dark:text-gray-400 bg-transparent border-b border-gray-300 dark:border-gray-600 focus:outline-none focus:border-blue-500"
                                        value={editedRental.customerCompany || ''}
                                        onChange={(e) => setEditedRental({ ...editedRental, customerCompany: e.target.value })}
                                        placeholder="Empresa (Opcional)"
                                    />
                                </div>
                                <textarea
                                    className="w-full text-sm text-gray-500 dark:text-gray-400 bg-transparent border-b border-gray-300 dark:border-gray-600 focus:outline-none focus:border-blue-500 resize-none"
                                    rows="2"
                                    value={editedRental.shippingDetails || ''}
                                    onChange={(e) => setEditedRental({ ...editedRental, shippingDetails: e.target.value })}
                                    placeholder="Datos de Envío / Dirección"
                                />
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                                        Tipo de Logística <span className="text-red-500">*</span>
                                    </label>
                                    <select
                                        className="w-full text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-lg p-2.5 focus:outline-none focus:border-blue-500 transition-colors"
                                        value={editedRental.deliveryType || 'pickup'}
                                        onChange={(e) => setEditedRental({ ...editedRental, deliveryType: e.target.value })}
                                        required
                                    >
                                        <option value="pickup">🏪 Recogida en Almacén</option>
                                        <option value="agency">📦 Envío Agencia</option>
                                        <option value="own">🚚 Transporte Propio</option>
                                        <option value="bolo">🛠️ Montaje / Bolo</option>
                                    </select>
                                </div>
                            </div>
                        ) : (
                            <div>
                                <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">{rental.eventName}</h2>
                                <div className="flex items-center gap-2 mb-4">
                                    {getStatusBadge(rental.status)}
                                </div>
                                <p className="text-gray-500 dark:text-gray-400 flex items-center text-base leading-relaxed">
                                    <User className="w-5 h-5 mr-2" /> {rental.clientName}
                                    <span className="ml-2 text-gray-400">({rental.customerCompany || 'Sin empresa'})</span>
                                </p>
                                <p className="text-base text-gray-400 mt-2 italic flex items-start leading-relaxed">
                                    <span className="mr-2 text-lg">📍</span> {rental.shippingDetails || 'Sin datos de envío'}
                                </p>
                            </div>
                        )}
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <div className="p-8 flex-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                        <div className="bg-gray-50 dark:bg-gray-700/30 p-4 rounded-lg">
                            <h3 className="text-base font-medium text-gray-500 dark:text-gray-400 mb-3 flex items-center">
                                <Calendar className="w-5 h-5 mr-3" /> Fechas del Evento
                            </h3>
                            {isEditing ? (
                                <div className="flex gap-4 items-center">
                                    <input
                                        type="date"
                                        className="bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-sm dark:text-white"
                                        value={editedRental.startDate}
                                        onChange={(e) => setEditedRental({ ...editedRental, startDate: e.target.value })}
                                    />
                                    <span className="text-gray-400">-</span>
                                    <input
                                        type="date"
                                        className="bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-sm dark:text-white"
                                        value={editedRental.endDate}
                                        onChange={(e) => setEditedRental({ ...editedRental, endDate: e.target.value })}
                                    />
                                </div>
                            ) : (
                                <p className="text-lg font-medium text-gray-900 dark:text-white">
                                    {formatDate(rental.startDate)}
                                    <span className="text-gray-400 mx-2">hasta</span>
                                    {formatDate(rental.endDate)}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="mb-6">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center">
                                <Package className="w-6 h-6 mr-3" /> Lista de Material
                            </h3>

                            {/* ADD ITEM SECTION (FIXED) */}
                            {isEditing && rental.status === 'pending' && (
                                <div className="flex gap-2 items-center flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => setIsCustomItem(!isCustomItem)}
                                        className={`flex items-center justify-center p-2 rounded-lg transition-colors border ${isCustomItem ? 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-900/30 dark:border-blue-800/50' : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-700'}`}
                                        title={isCustomItem ? 'Volver al buscador' : 'Añadir artículo manual'}
                                    >
                                        <Edit2 className="w-5 h-5" />
                                    </button>
                                    
                                    <div className="relative flex-1 min-w-[200px]">
                                        {isCustomItem ? (
                                            <input
                                                type="text"
                                                placeholder="Nombre del artículo manual..."
                                                className="w-full p-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                                value={customItemName}
                                                onChange={e => setCustomItemName(e.target.value)}
                                            />
                                        ) : (
                                            <>
                                                <input
                                                    type="text"
                                                    placeholder={isLoadingVariants ? "Cargando catálogo..." : "Buscar material... (Escribe para buscar)"}
                                                    className="w-full p-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white pr-8"
                                                    value={searchTerm}
                                                    onChange={e => {
                                                        setSearchTerm(e.target.value);
                                                        setShowDropdown(true);
                                                    }}
                                                    onFocus={() => setShowDropdown(true)}
                                                    onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                                                    disabled={isLoadingVariants}
                                                />
                                                {isLoadingVariants && (
                                                    <div className="absolute right-2 top-2">
                                                        <Loader className="w-5 h-5 animate-spin text-blue-500" />
                                                    </div>
                                                )}
                                                {showDropdown && searchTerm && (
                                                    <div className="absolute right-0 z-10 w-80 bg-white dark:bg-gray-700 border dark:border-gray-600 rounded-lg mt-1 max-h-60 overflow-y-auto shadow-lg ring-1 ring-black ring-opacity-5">
                                                        {isLoadingVariants ? (
                                                            <div className="p-4 text-center text-gray-500 flex justify-center items-center gap-2">
                                                                <Loader className="w-4 h-4 animate-spin" /> Cargando...
                                                            </div>
                                                        ) : filteredSelectorProducts.length === 0 ? (
                                                            <div className="p-3 text-xs text-gray-500 text-center">No se encontraron items.</div>
                                                        ) : (
                                                            filteredSelectorProducts.map(p => {
                                                                const totalStock = (p.stock?.almacen1 || 0) + (p.stock?.almacen2 || 0);
                                                                return (
                                                                    <div
                                                                        key={p.id}
                                                                        className={`p-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer text-sm dark:text-white flex justify-between items-center ${totalStock === 0 ? 'opacity-50' : ''}`}
                                                                        onClick={() => {
                                                                            if (totalStock > 0) {
                                                                                setSelectedProduct(p);
                                                                                setSearchTerm(p.full_name);
                                                                            }
                                                                        }}
                                                                    >
                                                                        <div className="flex items-center gap-2">
                                                                            <span title={p.type === 'rental' ? 'Maquinaria' : 'Consumible'} className="flex items-center justify-center w-6">
                                                                                {p.type === 'rental' ? '🏗️' : '📦'}
                                                                            </span>
                                                                            <div className="flex flex-col">
                                                                                <span className="font-medium">{p.full_name}</span>
                                                                                <span className="text-[10px] text-gray-400 font-mono">{p.sku}</span>
                                                                            </div>
                                                                        </div>
                                                                        <div className="text-right">
                                                                            <span className={`font-bold ${totalStock < 5 ? 'text-red-500' : 'text-green-500'}`}>
                                                                                {totalStock}
                                                                            </span>
                                                                            <span className="text-[10px] text-gray-500 block">un.</span>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })
                                                        )}
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                    <input
                                        type="number"
                                        min="1"
                                        className="w-16 p-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                        value={quantity}
                                        onChange={e => setQuantity(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddItem}
                                        disabled={isCustomItem ? !customItemName.trim() : (!selectedProduct || (selectedProduct && quantity > ((selectedProduct.stock?.almacen1 || 0) + (selectedProduct.stock?.almacen2 || 0))))}
                                        className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Añadir material"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Vista Tarjetas */}
                        <div className="space-y-4">
                            {editedRental.items && editedRental.items.length > 0 ? (
                                editedRental.items.map((item, index) => {
                                    if (!item) return null;
                                    return (
                                        <div key={index} className={`border rounded-xl p-5 shadow-sm transition-colors duration-300 ${item.is_prepared ? 'bg-green-50/50 dark:bg-green-900/10 border-green-200 dark:border-green-800' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'}`}>
                                            <div className={`text-base font-bold break-words transition-all ${item.is_prepared ? 'text-gray-500 dark:text-gray-400 opacity-80' : 'text-gray-800 dark:text-white'}`}>
                                                <span className={item.is_prepared ? 'line-through' : ''}>
                                                    {item.productName}
                                                </span>
                                                {item.productType === 'sale' && <span className="ml-2 text-xs text-gray-500 font-normal no-underline">(Venta)</span>}
                                                {item.is_custom && <span className="ml-2 text-xs text-blue-600 bg-blue-100 dark:bg-blue-900/40 dark:text-blue-300 px-2 py-0.5 rounded-full font-medium no-underline">Manual</span>}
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
                                                
                                                {/* Actions container with gap-4 for safety */}
                                                {isEditing && rental.status === 'pending' && (
                                                    <div className="flex gap-4">
                                                        <button 
                                                            onClick={() => handleRemoveItem(index)} 
                                                            className="p-2 text-red-500 hover:text-red-700 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors flex items-center justify-center"
                                                            title="Eliminar artículo"
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-base bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl">
                                    No hay items asignados.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="mb-6">
                        <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">
                            📝 Notas de Almacén / Accesorios Extra
                        </h3>
                        <textarea
                            className={`w-full p-3 rounded-lg border ${rental.status === 'review' || rental.status === 'completed'
                                ? 'bg-yellow-50 text-gray-800 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-100 dark:border-yellow-700/50'
                                : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-blue-500'
                                }`}
                            rows="3"
                            placeholder="Añadir notas sobre el estado, accesorios extra, etc..."
                            value={warehouseNotes}
                            onChange={(e) => setWarehouseNotes(e.target.value)}
                            readOnly={!isEditing && (rental.status === 'review' || rental.status === 'completed')}
                        />
                        <div className="flex justify-end mt-2">
                            <button
                                onClick={handleSaveNote}
                                disabled={isSubmitting || warehouseNotes === (rental.warehouseNotes || '')}
                                className={`text-xs font-medium rounded-md px-3 py-1.5 transition-all flex items-center
                                    ${saveNoteSuccess
                                        ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
                                    }
                                    ${(isSubmitting || warehouseNotes === (rental.warehouseNotes || '')) ? 'opacity-50 cursor-not-allowed' : ''}
                                `}
                            >
                                {isSubmitting ? <Loader className="w-3 h-3 mr-1 animate-spin" /> : saveNoteSuccess ? <CheckCircle className="w-3 h-3 mr-1" /> : <Save className="w-3 h-3 mr-1" />}
                                {saveNoteSuccess ? 'Guardado!' : 'Guardar Nota'}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="p-6 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 rounded-b-xl flex justify-between items-center">
                    <div>
                        {!isEditing && (
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={() => setIsEditing(true)}
                                    className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg text-gray-700 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 font-medium transition-colors shadow-sm"
                                >
                                    <Edit2 className="w-4 h-4 inline-block mr-2" /> Editar Evento
                                </button>
                                {rental.status !== 'pending' && (
                                    <button
                                        onClick={handleRollback}
                                        className="px-4 py-2 text-red-500 hover:bg-red-50 rounded-lg dark:text-red-400 dark:hover:bg-red-900/20 font-medium transition-colors ml-2"
                                    >
                                        ↩ Deshacer estado
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="flex gap-3">
                        {isEditing && (
                            <>
                                <button
                                    onClick={() => {
                                        setEditedRental({ ...rental });
                                        setIsEditing(false);
                                    }}
                                    className="px-4 py-2 text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={isSubmitting}
                                    className={`flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
                                >
                                    {isSubmitting ? (
                                        <><Loader className="w-4 h-4 mr-2 animate-spin" /> Guardando...</>
                                    ) : (
                                        <><Save className="w-4 h-4 mr-2" /> Guardar Cambios</>
                                    )}
                                </button>
                            </>
                        )}
                        {!isEditing && (
                            <>
                                {rental.status === 'pending' && (
                                    <button
                                        onClick={handleDispatch}
                                        className="flex items-center px-8 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold shadow-lg shadow-blue-200 dark:shadow-none transition-all transform active:scale-95 text-base"
                                    >
                                        <ArrowRight className="w-5 h-5 mr-3" /> ENVIAR MATERIAL
                                    </button>
                                )}
                                {rental.status === 'active' && (
                                    <button
                                        onClick={handleReturn}
                                        className="flex items-center px-8 py-3 bg-purple-600 text-white rounded-xl hover:bg-purple-700 font-bold shadow-lg shadow-purple-200 dark:shadow-none transition-all transform active:scale-95 text-base"
                                    >
                                        <CheckCircle className="w-5 h-5 mr-3" /> RECEPCIONAR Y REVISAR
                                    </button>
                                )}
                                {rental.status === 'review' && (
                                    <button
                                        onClick={handleFinalize}
                                        className="flex items-center px-8 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 font-bold shadow-lg shadow-green-200 dark:shadow-none transition-all transform active:scale-95 text-base"
                                    >
                                        <CheckCircle className="w-5 h-5 mr-3" /> OK - DEVOLVER FIANZA
                                    </button>
                                )}
                                {rental.status === 'completed' && (
                                    <span className="flex items-center px-6 py-3 text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 font-medium">
                                        <Archive className="w-5 h-5 mr-2" /> Archivado
                                    </span>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RentalDetailModal;
