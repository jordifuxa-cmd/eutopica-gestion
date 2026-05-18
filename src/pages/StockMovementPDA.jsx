import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { getAllProducts, updateProduct } from '../services/productService';
import { normalizeText } from '../utils/textUtils';
import { addMovement } from '../services/movementsService';
import { useAuth } from '../contexts/AuthContext';
import { ArrowDown, ArrowUp, Search, ArrowRightLeft, Package, Check, AlertCircle, MapPin } from 'lucide-react';
import { db } from '../services/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { getLocationsByWarehouse, addLocation, syncLocationsFromProducts } from '../services/locationService';
import LocationCombobox from '../components/LocationCombobox';

const StockMovementPDA = () => {
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedVariant, setSelectedVariant] = useState(null);

    const [movementType, setMovementType] = useState('in');
    const [quantity, setQuantity] = useState(1);

    const [sourceWarehouse, setSourceWarehouse] = useState('almacen1');
    const [targetWarehouse, setTargetWarehouse] = useState('almacen1');

    const [sourceLocation, setSourceLocation] = useState('unassigned');
    const [targetLocation, setTargetLocation] = useState('unassigned');
    const [globalLocations, setGlobalLocations] = useState([]);
    const [isCreatingLocation, setIsCreatingLocation] = useState(false);

    const [reason, setReason] = useState('');
    const [processing, setProcessing] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    useEffect(() => {
        const fetchProducts = async () => {
            try {
                const data = await getAllProducts();
                setProducts(data);
            } catch (error) {
                console.error("Error fetching products:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchProducts();
    }, []);

    // Reception logic for deep linking from variant history drawer
    useEffect(() => {
        if (products.length > 0 && location.state?.prefillGenericId) {
            const { prefillGenericId } = location.state;
            
            let foundProduct = products.find(p => p.id === prefillGenericId);
            let foundVariant = null;

            if (!foundProduct) {
                // Search if it's a variant ID inside a product
                for (const p of products) {
                    const v = p.variants?.find(variant => variant.id === prefillGenericId);
                    if (v) {
                        foundProduct = p;
                        foundVariant = v;
                        break;
                    }
                }
            }

            if (foundProduct) {
                setSelectedProduct(foundProduct);
                setSelectedVariant(foundVariant || null);
                
                // Reset form values to initial state
                setQuantity(1);
                setMessage({ type: '', text: '' });
                setMovementType('in');
                setReason('');
                setSourceLocation('unassigned');
                setTargetLocation('unassigned');
                setIsCreatingLocation(false);
                
                // Clear the generic ID from route state so it doesn't loop on manual page refresh
                navigate(location.pathname, { replace: true, state: {} });
            }
        }
    }, [products, location.state, navigate, location.pathname]);

    const handleProductSelect = (product) => {
        setSelectedProduct(product);
        setSelectedVariant(null);
        resetForm();
    };

    const handleBackToSearch = () => {
        setSelectedProduct(null);
        setSelectedVariant(null);
        setSearchTerm('');
    };

    useEffect(() => {
        const loadLocations = async () => {
            if (movementType === 'in' || movementType === 'transfer') {
                const locs = await getLocationsByWarehouse(targetWarehouse);
                setGlobalLocations(locs.map(l => l.name));
            }
        };
        loadLocations();
    }, [targetWarehouse, movementType]);

    useEffect(() => {
        syncLocationsFromProducts().catch(console.error);
    }, []);

    const resetForm = () => {
        setQuantity(1);
        setMessage({ type: '', text: '' });
        setMovementType('in');
        setReason('');
        setSourceLocation('unassigned');
        setTargetLocation('unassigned');
        setIsCreatingLocation(false);
    };

    const getTargetItem = () => selectedVariant || selectedProduct;

    const getLocationsForWarehouse = (warehouseId) => {
        const item = getTargetItem();
        if (!item || !item.locations) return [];
        return item.locations.filter(l => l.warehouse === warehouseId);
    };

    const getWarehouseTotalStock = (warehouseId) => {
        const item = getTargetItem();
        if (!item) return 0;
        const stock = item.stock || { almacen1: 0, almacen2: 0 };
        return stock[warehouseId] || 0;
    };

    const getUnassignedStock = (warehouseId) => {
        const total = getWarehouseTotalStock(warehouseId);
        const locations = getLocationsForWarehouse(warehouseId);
        const assigned = locations.reduce((sum, l) => sum + Number(l.quantity), 0);
        return total - assigned;
    };

    const availableSourceLocations = getLocationsForWarehouse(sourceWarehouse);

    const maxAvailableQuantity = (() => {
        if (!sourceWarehouse) return 0;
        if (sourceLocation === 'unassigned') return getUnassignedStock(sourceWarehouse);
        const loc = availableSourceLocations.find(l => String(l.id) === String(sourceLocation));
        return loc ? Number(loc.quantity) : 0;
    })();

    const getLocName = (whId, locId) => {
        if (locId === 'unassigned') return 'Sin Ubicar';
        const loc = getLocationsForWarehouse(whId).find(l => String(l.id) === String(locId));
        return loc ? loc.name : 'Desconocida';
    };

    useEffect(() => {
        if (!sourceWarehouse) return;
        const unassignedStock = getUnassignedStock(sourceWarehouse);
        const hasUnassigned = unassignedStock > 0;

        if (sourceLocation === 'unassigned' && !hasUnassigned && availableSourceLocations.length > 0) {
            const sorted = [...availableSourceLocations]
                .filter(loc => Number(loc.quantity) > 0)
                .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

            if (sorted.length > 0) {
                setSourceLocation(sorted[0].id);
            }
        }
    }, [sourceWarehouse, sourceLocation, availableSourceLocations, getUnassignedStock]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedProduct) return;
        const item = getTargetItem();

        const qty = parseInt(quantity);
        if (qty <= 0) return;

        if (movementType === 'out' || movementType === 'transfer') {
            let available = 0;
            if (sourceLocation === 'unassigned') {
                available = getUnassignedStock(sourceWarehouse);
            } else {
                const locs = getLocationsForWarehouse(sourceWarehouse);
                const loc = locs.find(l => String(l.id) === String(sourceLocation));
                available = loc ? Number(loc.quantity) : 0;
            }

            if (qty > available) {
                setMessage({ type: 'error', text: `Stock insuficiente en origen. Disponible: ${available}` });
                return;
            }
        }

        setProcessing(true);
        setMessage({ type: '', text: '' });

        try {
            const isVariant = !!selectedVariant;
            const currentStock = item.stock || { almacen0: 0, almacen1: 0, almacen2: 0 };
            let newStock = { ...currentStock };
            let newLocations = [...(item.locations || [])];

            let historyEntry = {
                productId: selectedProduct.id,
                productName: selectedProduct.name + (isVariant ? ` (${selectedVariant.name})` : ''),
                variantId: isVariant ? selectedVariant.id : null,
                quantity: qty,
                userId: user.uid,
                userEmail: user.email,
                reason: reason
            };

            const handleOut = () => {
                newStock[sourceWarehouse] -= qty;
                if (sourceLocation !== 'unassigned') {
                    const locIndex = newLocations.findIndex(l => String(l.id) === String(sourceLocation));
                    if (locIndex >= 0) {
                        const loc = { ...newLocations[locIndex] };
                        loc.quantity = Number(loc.quantity) - qty;
                        newLocations[locIndex] = loc;
                    }
                }
            };

            const handleIn = () => {
                newStock[targetWarehouse] = (newStock[targetWarehouse] || 0) + qty;
                if (!isCreatingLocation && targetLocation !== 'unassigned') {
                    const existingLocIndex = newLocations.findIndex(l => l.name === targetLocation && l.warehouse === targetWarehouse);
                    if (existingLocIndex >= 0) {
                        const loc = { ...newLocations[existingLocIndex] };
                        loc.quantity = Number(loc.quantity) + qty;
                        newLocations[existingLocIndex] = loc;
                    } else {
                        newLocations.push({
                            id: uuidv4(),
                            warehouse: targetWarehouse,
                            name: targetLocation,
                            quantity: qty
                        });
                    }
                }
            };

            if (movementType === 'in') {
                handleIn();
                historyEntry.type = 'in';
                historyEntry.warehouseId = targetWarehouse;
                historyEntry.locationName = targetLocation === 'unassigned' ? 'Sin Ubicar' : targetLocation;
                if (!reason) historyEntry.reason = 'Reabastecimiento de Stock';
            }
            else if (movementType === 'out') {
                handleOut();
                historyEntry.type = 'out';
                historyEntry.warehouseId = sourceWarehouse;
                historyEntry.locationName = getLocName(sourceWarehouse, sourceLocation);
                if (!reason) historyEntry.reason = 'Uso de Stock';
            }
            else if (movementType === 'transfer') {
                handleOut();
                handleIn();
                historyEntry.type = 'transfer';
                historyEntry.sourceWarehouse = sourceWarehouse;
                historyEntry.targetWarehouse = targetWarehouse;
                historyEntry.sourceLocationName = getLocName(sourceWarehouse, sourceLocation);
                historyEntry.targetLocationName = targetLocation === 'unassigned' ? 'Sin Ubicar' : targetLocation;
                if (!reason) historyEntry.reason = `Transferencia ${sourceWarehouse} -> ${targetWarehouse}`;
            }

            const updatePayload = {
                stock: newStock,
                locations: newLocations
            };

            if (isVariant) {
                const variantRef = doc(db, 'product_variants', item.id);
                await updateDoc(variantRef, updatePayload);
            } else {
                await updateProduct(item.id, updatePayload);
            }

            await addMovement(historyEntry);

            const updatedProducts = products.map(p => {
                if (p.id === selectedProduct.id) {
                    let updatedP = { ...p };
                    if (isVariant) {
                        updatedP.variants = p.variants.map(v => v.id === item.id ? { ...v, ...updatePayload } : v);
                        updatedP.quantity = updatedP.variants.reduce((acc, v) => {
                            const s = v.stock || { almacen1: 0, almacen2: 0 };
                            return acc + (s.almacen1 || 0) + (s.almacen2 || 0);
                        }, 0);
                        setSelectedVariant({ ...item, ...updatePayload });
                    } else {
                        updatedP = { ...updatedP, ...updatePayload };
                        updatedP.quantity = (newStock.almacen1 || 0) + (newStock.almacen2 || 0);
                    }
                    setSelectedProduct(updatedP);
                    return updatedP;
                }
                return p;
            });
            setProducts(updatedProducts);

            setMessage({ type: 'success', text: 'Movimiento registrado exitosamente' });
            setReason('');
            setQuantity(1);
            setIsCreatingLocation(false);

        } catch (error) {
            console.error(error);
            setMessage({ type: 'error', text: error.message });
        } finally {
            setProcessing(false);
        }
    };

    return (
        <Layout>
            <div className="max-w-xl mx-auto w-full flex flex-col gap-6 p-4 pb-32">
                
                {/* --- REGLA 2: RENDERIZADO CONDICIONAL ESTRICTO - VISTA MAESTRA --- */}
                {!selectedProduct && (
                    <div className="flex flex-col w-full gap-4">
                        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                            <h1 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">Movimientos (PDA)</h1>
                            <div className="relative w-full">
                                <Search className="absolute left-4 top-4 w-6 h-6 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Buscar producto a mover..."
                                    className="w-full pl-12 pr-4 py-4 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-lg text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 font-medium outline-none transition-all"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="flex flex-col w-full gap-3">
                            {loading ? (
                                <div className="text-center py-10 text-gray-400 text-sm font-medium">Cargando catálogo...</div>
                            ) : (
                                products.filter(p => normalizeText(p.name).includes(normalizeText(searchTerm))).map(product => (
                                    <button
                                        key={product.id}
                                        onClick={() => handleProductSelect(product)}
                                        className="w-full text-left p-4 rounded-xl bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700 flex justify-between items-center active:bg-gray-50 dark:active:bg-gray-700 transition-colors"
                                    >
                                        <div className="flex-1 pr-4">
                                            <p className="font-bold text-lg text-gray-900 dark:text-white leading-tight break-words">
                                                {product.name}
                                            </p>
                                            <p className="text-xs text-gray-400 font-mono mt-1">{product.sku || 'SIN SKU'}</p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="text-base font-bold bg-gray-100 dark:bg-gray-900 text-gray-700 dark:text-gray-300 px-3 py-1.5 rounded-lg">
                                                {product.quantity}
                                            </span>
                                            <ArrowRightLeft className="w-5 h-5 text-gray-300 dark:text-gray-600" />
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {/* --- REGLA 2: RENDERIZADO CONDICIONAL ESTRICTO - VISTA DETALLE --- */}
                {selectedProduct && (
                    <div className="flex flex-col w-full animate-fadeIn">
                        
                        {/* 1. Botón 'Volver a buscar' (Más elegante) */}
                        <button 
                            type="button"
                            className="w-fit flex items-center gap-2 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 py-2 px-4 rounded-lg font-medium text-sm mb-4 transition-colors"
                            onClick={handleBackToSearch}
                        >
                            <ArrowRightLeft className="w-4 h-4" /> ⬅ VOLVER A BUSCAR
                        </button>

                        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col gap-6">
                            
                            {/* CABECERA PRODUCTO */}
                            <div className="border-b border-gray-100 dark:border-gray-700 pb-4">
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight break-words">
                                    {selectedProduct.name}
                                </h2>
                            </div>

                            <form onSubmit={handleSubmit} className="flex flex-col w-full gap-6">

                                {/* 2. Grid de Variantes (Más compacto) */}
                                {selectedProduct.variants?.length > 0 && (
                                    <div className="flex flex-col gap-3">
                                        <label className="text-gray-500 dark:text-gray-400 font-semibold text-xs uppercase tracking-wider">
                                            Variante
                                        </label>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                            {selectedProduct.variants.map(v => {
                                                const isSelected = selectedVariant?.id === v.id;
                                                return (
                                                    <button
                                                        key={v.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedVariant(v);
                                                            resetForm();
                                                        }}
                                                        className={`py-2 px-3 text-sm font-medium rounded-lg border transition-all ${
                                                            isSelected 
                                                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 shadow-sm' 
                                                            : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                        }`}
                                                    >
                                                        {v.name}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* BLOQUEO HASTA SELECCIÓN */}
                                {(!selectedProduct.variants?.length || selectedVariant) && (
                                    <div className="flex flex-col w-full gap-6 animate-fadeIn">

                                        {/* 3. Botones de Acción (Estilo 'Segmented Control') */}
                                        <div className="flex flex-col gap-2">
                                            <label className="text-gray-500 dark:text-gray-400 font-semibold text-xs uppercase tracking-wider">
                                                Acción
                                            </label>
                                            <div className="flex w-full bg-gray-100 dark:bg-gray-900 p-1 rounded-xl">
                                                <button
                                                    type="button"
                                                    onClick={() => setMovementType('in')}
                                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-lg text-center transition-all ${movementType === 'in' ? 'bg-white dark:bg-gray-700 shadow-sm text-emerald-600 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                                                >
                                                    <ArrowDown className="w-4 h-4" /> ENTRADA
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setMovementType('out')}
                                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-lg text-center transition-all ${movementType === 'out' ? 'bg-white dark:bg-gray-700 shadow-sm text-rose-600 dark:text-rose-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                                                >
                                                    <ArrowUp className="w-4 h-4" /> SALIDA
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setMovementType('transfer')}
                                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-lg text-center transition-all ${movementType === 'transfer' ? 'bg-white dark:bg-gray-700 shadow-sm text-cyan-600 dark:text-cyan-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                                                >
                                                    <ArrowRightLeft className="w-4 h-4" /> TRANSFER
                                                </button>
                                            </div>
                                        </div>

                                        {/* UBICACIONES Y ALMACENES (Ajustados con diseño más limpio) */}
                                        <div className="flex flex-col w-full gap-4">
                                            {(movementType === 'out' || movementType === 'transfer') && (
                                                <div className="flex flex-col gap-3 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
                                                    <label className="text-gray-700 dark:text-gray-300 font-semibold text-sm">Origen (Salida)</label>
                                                    <select
                                                        className="w-full p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-base font-medium text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                                                        value={sourceWarehouse}
                                                        onChange={e => {
                                                            setSourceWarehouse(e.target.value);
                                                            setSourceLocation('unassigned');
                                                        }}
                                                    >
                                                        <option value="almacen1">Almacén 1</option>
                                                        <option value="almacen2">Almacén 2</option>
                                                    </select>
                                                    <div className="relative w-full">
                                                        <MapPin className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                                                        <select
                                                            className="w-full pl-10 pr-3 py-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-base font-medium text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                                                            value={sourceLocation}
                                                            onChange={e => setSourceLocation(e.target.value)}
                                                        >
                                                            {getUnassignedStock(sourceWarehouse) > 0 && (
                                                                <option value="unassigned">Sin Ubicación ({getUnassignedStock(sourceWarehouse)})</option>
                                                            )}
                                                            {availableSourceLocations
                                                                .filter(loc => Number(loc.quantity) > 0)
                                                                .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
                                                                .map(loc => (
                                                                    <option key={loc.id} value={loc.id}>{loc.name} ({loc.quantity})</option>
                                                                ))}
                                                        </select>
                                                    </div>
                                                </div>
                                            )}

                                            {(movementType === 'in' || movementType === 'transfer') && (
                                                <div className="flex flex-col gap-3 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
                                                    <label className="text-gray-700 dark:text-gray-300 font-semibold text-sm">Destino (Entrada)</label>
                                                    <select
                                                        className="w-full p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-base font-medium text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                                                        value={targetWarehouse}
                                                        onChange={e => {
                                                            setTargetWarehouse(e.target.value);
                                                            setTargetLocation('unassigned');
                                                        }}
                                                    >
                                                        <option value="almacen1">Almacén 1</option>
                                                        <option value="almacen2">Almacén 2</option>
                                                    </select>
                                                    <div className="relative w-full z-50">
                                                        <div className="text-base font-medium">
                                                            <LocationCombobox
                                                                value={targetLocation === 'unassigned' ? '' : targetLocation}
                                                                options={globalLocations}
                                                                placeholder="Ubicación Destino"
                                                                onChange={async (val) => {
                                                                    if (!val) {
                                                                        setTargetLocation('unassigned');
                                                                        return;
                                                                    }
                                                                    setTargetLocation(val);
                                                                    if (!globalLocations.includes(val)) {
                                                                        try {
                                                                            await addLocation(targetWarehouse, val);
                                                                            const locs = await getLocationsByWarehouse(targetWarehouse);
                                                                            setGlobalLocations(locs.map(l => l.name));
                                                                        } catch (err) {
                                                                            console.error(err);
                                                                        }
                                                                    }
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* 4. Selector de Cantidad (Proporcionado) */}
                                        <div className="flex flex-col gap-2 pt-2">
                                            <div className="flex justify-between items-center w-full">
                                                <label className="text-gray-500 dark:text-gray-400 font-semibold text-xs uppercase tracking-wider">
                                                    Cantidad
                                                </label>
                                                {(movementType === 'out' || movementType === 'transfer') && (
                                                    <button 
                                                        type="button" 
                                                        className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline" 
                                                        onClick={() => setQuantity(maxAvailableQuantity)}
                                                    >
                                                        MÁX: {maxAvailableQuantity}
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex items-center justify-center gap-3 py-2">
                                                <button
                                                    type="button"
                                                    className="w-12 h-12 flex items-center justify-center bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-lg text-gray-700 dark:text-gray-300 text-xl font-medium transition-colors"
                                                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                                >
                                                    -
                                                </button>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    className="h-12 w-24 text-center text-lg font-bold border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-950 focus:ring-2 focus:ring-blue-500 outline-none"
                                                    value={quantity}
                                                    onChange={e => setQuantity(e.target.value)}
                                                />
                                                <button
                                                    type="button"
                                                    className="w-12 h-12 flex items-center justify-center bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-lg text-gray-700 dark:text-gray-300 text-xl font-medium transition-colors"
                                                    onClick={() => setQuantity(Number(quantity) + 1)}
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>

                                        {/* MENSAJES DE ERROR/ÉXITO */}
                                        {message.text && (
                                            <div className={`p-4 rounded-xl text-sm font-semibold flex items-center gap-3 ${message.type === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
                                                {message.type === 'error' ? <AlertCircle className="w-5 h-5 flex-shrink-0" /> : <Check className="w-5 h-5 flex-shrink-0" />}
                                                {message.text}
                                            </div>
                                        )}

                                        {/* 5. Botón Final de Confirmación */}
                                        <button
                                            type="submit"
                                            disabled={processing || selectedVariant?.id?.startsWith('temp_') || selectedProduct?.id?.startsWith('temp_')}
                                            className="w-full flex items-center justify-center gap-2 py-4 text-lg font-bold rounded-xl bg-blue-600 text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                                        >
                                            {processing ? 'Procesando...' : 'Confirmar Movimiento'}
                                        </button>
                                    </div>
                                )}
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </Layout>
    );
};

export default StockMovementPDA;
