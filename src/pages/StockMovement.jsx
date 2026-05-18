import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { getAllProducts, updateProduct } from '../services/productService';
import { normalizeText } from '../utils/textUtils';
import { addMovement } from '../services/movementsService';
import { useAuth } from '../contexts/AuthContext';
import { ArrowDown, ArrowUp, Search, ArrowRightLeft, Package, Check, AlertCircle, MapPin, Plus } from 'lucide-react';
import { db } from '../services/firebase';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { getLocationsByWarehouse, addLocation, syncLocationsFromProducts } from '../services/locationService';
import LocationCombobox from '../components/LocationCombobox';

const StockMovement = () => {
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedVariant, setSelectedVariant] = useState(null);

    const [movementType, setMovementType] = useState('in'); // 'in', 'out', 'transfer'
    const [quantity, setQuantity] = useState(1);

    // Warehouse State
    const [sourceWarehouse, setSourceWarehouse] = useState('almacen1');
    const [targetWarehouse, setTargetWarehouse] = useState('almacen1');

    // Location State (NEW)
    // sourceLocation: 'unassigned' | locationId
    const [sourceLocation, setSourceLocation] = useState('unassigned');

    // targetLocation: 'unassigned' | locationName (String for global)
    // NOTE: We are shifting logic. targetLocation in state will now hold the ID or Name?
    // The previous logic used ID from product.locations.
    // The NEW logic: We pick a "Global Location" (which has an ID and Name).
    // But when we save to the product, we really just need the Name (and Quantity).
    // Let's store the NAME in `targetLocation` if it's simpler, or ID if we want strict relation.
    // Given the prompt "Si creo la ubicación 'Estantería 5'... esta debe aparecer...", it implies string matching.
    // Let's stick to Name for the product-link for now to avoid breaking the existing "Item Location = {warehouse, name, quantity}" structure entirely.
    // OR we store GlobalLocationId in the product? No, "The locations appear to be linked to a specific product".
    // We want the *Option* to be global.
    const [targetLocation, setTargetLocation] = useState('unassigned'); // Will hold ID or 'unassigned'
    const [globalLocations, setGlobalLocations] = useState([]); // List of available locations for target warehouse
    const [newTargetLocationName, setNewTargetLocationName] = useState(''); // For creating new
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
                setNewTargetLocationName('');
                
                // Clear the generic ID from route state so it doesn't loop on manual page refresh
                navigate(location.pathname, { replace: true, state: {} });
            }
        }
    }, [products, location.state, navigate, location.pathname]);

    const handleProductSelect = (product) => {
        setSelectedProduct(product);
        if (product.variants && product.variants.length > 0) {
            setSelectedVariant(product.variants[0]);
        } else {
            setSelectedVariant(null);
        }
        resetForm();
    };

    // Load Global Locations on Mount or Warehouse Change
    useEffect(() => {
        const loadLocations = async () => {
            if (movementType === 'in' || movementType === 'transfer') {
                const locs = await getLocationsByWarehouse(targetWarehouse);
                setGlobalLocations(locs.map(l => l.name));
            }
        };
        loadLocations();
    }, [targetWarehouse, movementType]);

    // One-time migration trigger (optional, or run on mount silently if needed)
    useEffect(() => {
        // Simple check to see if we should migrate (e.g. if no locations exist globally yet?)
        // For safety, let's just log it or add a hidden trigger. 
        // User asked to "apply this change". I will run it once on mount safely.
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
        setNewTargetLocationName('');
    };

    // --- HELPERS ---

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

    // START FIX: Consistent Source of Truth
    // 1. Get ALL locations for the current warehouse (this is the master list)
    const availableSourceLocations = getLocationsForWarehouse(sourceWarehouse);

    // 2. Derive max quantity based on selection from that master list
    const maxAvailableQuantity = (() => {
        if (!sourceWarehouse) return 0;

        // Case A: Unassigned
        if (sourceLocation === 'unassigned') {
            return getUnassignedStock(sourceWarehouse);
        }

        // Case B: Specific Location
        // CRITICAL FIX: We look up the ID in the SAME array that populates the dropdown.
        // We use String() comparison to ensure no type mismatches (number vs string).
        const loc = availableSourceLocations.find(l => String(l.id) === String(sourceLocation));

        return loc ? Number(loc.quantity) : 0;
    })();
    // END FIX

    const getLocName = (whId, locId) => {
        if (locId === 'unassigned') return 'Sin Ubicar';
        // Try to find in current item locations
        const loc = getLocationsForWarehouse(whId).find(l => String(l.id) === String(locId));
        return loc ? loc.name : 'Desconocida';
    };




    // --- AUTO-SELECTION EFFECT (NEW) ---
    // Fixes the bug where "Max: 0" appears because the state is 'unassigned' (hidden in dropdown)
    // but the browser shows the first option visually.
    useEffect(() => {
        if (!sourceWarehouse) return;

        // Check if "Sin Ubicación" is running out of stock or valid?
        const unassignedStock = getUnassignedStock(sourceWarehouse);
        const hasUnassigned = unassignedStock > 0;

        // If currently 'unassigned' but that option should be hidden (0 stock),
        // AND we have other valid locations, select the first one automatically.
        if (sourceLocation === 'unassigned' && !hasUnassigned && availableSourceLocations.length > 0) {
            // Sort to match dropdown order if needed? Dropdown sorts by name.
            // Let's sort to be safe and match visual.
            const sorted = [...availableSourceLocations]
                .filter(loc => Number(loc.quantity) > 0)
                .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

            if (sorted.length > 0) {
                setSourceLocation(sorted[0].id);
            }
        }
    }, [sourceWarehouse, sourceLocation, availableSourceLocations, getUnassignedStock]);
    // Note: getUnassignedStock is stable (defined inside helper or outside? Inside component -> created new every render?
    // It is created inside component => new function every render => potentially unstable.
    // However, the condition `sourceLocation === 'unassigned'` breaks the loop after 1 update.

    // --- END AUTO-SELECTION ---

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedProduct) return;
        const item = getTargetItem();

        // VALIDATIONS
        const qty = parseInt(quantity);
        if (qty <= 0) return;

        // Validation: Source Availability
        if (movementType === 'out' || movementType === 'transfer') {
            // Re-calculate or use the derived variable if valid in this scope?
            // Since handleSubmit is async/callback, stick to function or recalculate.
            // Let's use the robust logic here too.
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

            // Prepare Data Clones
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

            // LOGIC: OUT (Decrement)
            const handleOut = () => {
                newStock[sourceWarehouse] -= qty;

                if (sourceLocation !== 'unassigned') {
                    // Update specific location
                    const locIndex = newLocations.findIndex(l => String(l.id) === String(sourceLocation));
                    if (locIndex >= 0) {
                        const loc = { ...newLocations[locIndex] };
                        loc.quantity = Number(loc.quantity) - qty;
                        if (loc.quantity <= 0) {
                            // Optional: Remove location if 0? Or keep empty? 
                            // Creating requirement says "Gestionar stock", usually keep if 0 or remove?
                            // Let's remove if 0 to clean up, or keep if preferred. Let's keep for now for stability.
                            newLocations[locIndex] = loc;
                        } else {
                            newLocations[locIndex] = loc;
                        }
                    }
                }
            };

            // LOGIC: IN (Increment)
            const handleIn = () => {
                newStock[targetWarehouse] = (newStock[targetWarehouse] || 0) + qty;

                if (isCreatingLocation) {
                    // Legacy flag, probably unused now with Combobox but let's keep logic clean
                } else if (targetLocation !== 'unassigned') {
                    // targetLocation is now a NAME string (or ID, but current logic uses name for product linking likely)
                    // The PRODUCT stores { id: uuid, warehouse, name, quantity }
                    // We need to find if this product ALREADY has this location assigned to increment it, 
                    // OR add a new entry to array locally.

                    // Check if product already has this location defined
                    // We compare by NAME because 'targetLocation' from combobox is a name string
                    const existingLocIndex = newLocations.findIndex(l => l.name === targetLocation && l.warehouse === targetWarehouse);

                    if (existingLocIndex >= 0) {
                        const loc = { ...newLocations[existingLocIndex] };
                        loc.quantity = Number(loc.quantity) + qty;
                        newLocations[existingLocIndex] = loc;
                    } else {
                        // Location exists Globally (we selected it), but NOT on this product yet.
                        // Add it to product.
                        newLocations.push({
                            id: uuidv4(),
                            warehouse: targetWarehouse,
                            name: targetLocation,
                            quantity: qty
                        });
                    }
                }
                // If 'unassigned', we just incremented total stock (newStock) above, and touched no location. Correct.
            };

            // EXECUTE BY TYPE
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

            // INTERNAL TRANSFER SAFETY CHECK
            // If SourceWH == TargetWH, newStock[WH] should be unchanged mathematically.
            // (Total - Qty + Qty = Total). valid.

            // DB UPDATE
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

            // LOCAL STATE UPDATE
            // Refetch or manual update? Manual for speed.
            const updatedProducts = products.map(p => {
                if (p.id === selectedProduct.id) {
                    let updatedP = { ...p };
                    if (isVariant) {
                        updatedP.variants = p.variants.map(v => v.id === item.id ? { ...v, ...updatePayload } : v);
                        // Recalc total for product card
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
            setNewTargetLocationName('');
            setIsCreatingLocation(false);
            // Optionally reset locations to unassigned?
            // setSourceLocation('unassigned');

        } catch (error) {
            console.error(error);
            setMessage({ type: 'error', text: error.message });
        } finally {
            setProcessing(false);
        }
    };

    return (
        <Layout>
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Centro de Movimientos</h1>
                <p className="text-gray-500 dark:text-gray-400 mt-1">Control de stock y ubicaciones</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">

                {/* --- LEFT COL: LIST --- */}
                <div className="lg:col-span-1 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col h-[700px]">
                    <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 z-10">
                        <div className="relative">
                            <Search className="absolute left-4 top-3.5 h-5 w-5 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Buscar producto..."
                                className="w-full pl-12 pr-4 py-3 bg-gray-50 dark:bg-gray-900 border-0 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-blue-500 transition-all"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="overflow-y-auto flex-1 p-2 space-y-1">
                        {loading ? (
                            <div className="text-center py-10 text-gray-400">Cargando...</div>
                        ) : (
                            products.filter(p => normalizeText(p.name).includes(normalizeText(searchTerm))).map(product => {
                                const isSelected = selectedProduct?.id === product.id;
                                return (
                                    <button
                                        key={product.id}
                                        onClick={() => handleProductSelect(product)}
                                        className={`w-full text-left p-4 rounded-xl transition-all duration-200 flex justify-between items-center min-h-[4rem] ${isSelected
                                            ? 'bg-blue-50 dark:bg-blue-900/20 shadow-sm ring-1 ring-blue-500/20'
                                            : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                                            }`}
                                    >
                                        <div className={isSelected ? 'pl-2' : ''}>
                                            <p className={`font-bold text-base ${isSelected ? 'text-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-200'}`}>
                                                {product.name}
                                            </p>
                                            <p className="text-xs text-gray-400 font-mono mt-0.5">{product.sku || 'SIN SKU'}</p>
                                        </div>
                                        <span className="text-xs font-bold px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
                                            {product.quantity}
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* --- RIGHT COL: FORM --- */}
                <div className="lg:col-span-2">
                    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden min-h-[500px]">
                        {!selectedProduct ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-400 p-10">
                                <ArrowRightLeft className="w-16 h-16 mb-4 opacity-20" />
                                <p>Selecciona un producto</p>
                            </div>
                        ) : (
                            <div className="p-8">
                                {/* Header */}
                                <div className="mb-6 pb-6 border-b border-gray-100 dark:border-gray-700">
                                    <span className="text-xs font-bold uppercase text-gray-400">Editando</span>
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                        {selectedProduct.name}
                                        {selectedVariant && <span className="text-blue-500 font-normal"> / {selectedVariant.name}</span>}
                                    </h2>
                                </div>

                                <form onSubmit={handleSubmit} className="space-y-6">

                                    {/* SELECCION DE VARIANTE (SI HAY) */}
                                    {selectedProduct.variants?.length > 0 && (
                                        <div className="bg-blue-50 dark:bg-blue-900/10 p-3 rounded-xl border border-blue-100 dark:border-blue-900/30">
                                            <label className="text-xs font-bold text-blue-800 dark:text-blue-300 mb-1 block">Variante</label>
                                            <select
                                                className="w-full bg-transparent font-semibold text-blue-900 dark:text-blue-100 outline-none"
                                                value={selectedVariant?.id || ''}
                                                onChange={(e) => {
                                                    const v = selectedProduct.variants.find(v => v.id === e.target.value);
                                                    setSelectedVariant(v);
                                                    resetForm();
                                                }}
                                            >
                                                {selectedProduct.variants.map(v => (
                                                    <option key={v.id} value={v.id}>{v.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* MOVEMENT TYPE TABS */}
                                    <div className="grid grid-cols-3 gap-3">
                                        {[
                                            { id: 'in', label: 'ENTRADA', icon: ArrowDown, color: 'emerald' },
                                            { id: 'out', label: 'SALIDA', icon: ArrowUp, color: 'rose' },
                                            { id: 'transfer', label: 'TRANSFER', icon: ArrowRightLeft, color: 'cyan' },
                                        ].map(type => (
                                            <button
                                                key={type.id}
                                                type="button"
                                                onClick={() => setMovementType(type.id)}
                                                className={`p-4 rounded-xl border flex flex-col items-center gap-2 transition-all h-24 justify-center ${movementType === type.id
                                                    ? `bg-${type.color}-50 border-${type.color}-500 text-${type.color}-700 ring-2 ring-${type.color}-500 shadow-md`
                                                    : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'
                                                    }`}
                                            >
                                                <type.icon className="w-5 h-5" />
                                                <span className="text-sm font-bold uppercase tracking-wide">{type.label}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* MESSAGE */}
                                    {message.text && (
                                        <div className={`p-3 rounded-lg text-sm font-medium flex items-center gap-2 ${message.type === 'error' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'
                                            }`}>
                                            {message.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                            {message.text}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50 dark:bg-gray-800/50 p-6 rounded-2xl border border-gray-100 dark:border-gray-700">

                                        {/* --- SOURCE SECTION (Out & Transfer) --- */}
                                        {(movementType === 'out' || movementType === 'transfer') && (
                                            <div className="space-y-3">
                                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 flex items-center gap-2">
                                                    Origen <span className="text-rose-500 text-xs">(Salida)</span>
                                                </label>

                                                {/* Warehouse */}
                                                <select
                                                    className="w-full p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-base font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                                    value={sourceWarehouse}
                                                    onChange={e => {
                                                        setSourceWarehouse(e.target.value);
                                                        setSourceLocation('unassigned'); // Reset loc on warehouse change
                                                    }}
                                                >
                                                    <option value="almacen1">Almacén 1</option>
                                                    <option value="almacen2">Almacén 2</option>
                                                </select>

                                                {/* Location Selector */}
                                                <div className="relative">
                                                    <MapPin className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                                                    <select
                                                        className="w-full pl-10 p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-base focus:ring-2 focus:ring-blue-500 outline-none"
                                                        value={sourceLocation}
                                                        onChange={e => setSourceLocation(e.target.value)}
                                                    >
                                                        {getUnassignedStock(sourceWarehouse) > 0 && (
                                                            <option value="unassigned">
                                                                Sin Ubicación ({getUnassignedStock(sourceWarehouse)})
                                                            </option>
                                                        )}
                                                        {availableSourceLocations
                                                            .filter(loc => Number(loc.quantity) > 0)
                                                            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
                                                            .map(loc => (
                                                                <option key={loc.id} value={loc.id}>
                                                                    {loc.name} ({loc.quantity})
                                                                </option>
                                                            ))}
                                                    </select>
                                                </div>
                                            </div>
                                        )}

                                        {/* --- TARGET SECTION (In & Transfer) --- */}
                                        {(movementType === 'in' || movementType === 'transfer') && (
                                            <div className="space-y-3">
                                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300 flex items-center gap-2">
                                                    Destino <span className="text-emerald-500 text-xs">(Entrada)</span>
                                                </label>

                                                {/* Warehouse */}
                                                <select
                                                    className="w-full p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-base font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                                    value={targetWarehouse}
                                                    onChange={e => {
                                                        setTargetWarehouse(e.target.value);
                                                        setTargetLocation('unassigned');
                                                        setIsCreatingLocation(false);
                                                    }}
                                                >
                                                    <option value="almacen1">Almacén 1</option>
                                                    <option value="almacen2">Almacén 2</option>
                                                </select>

                                                {/* Global Location Selector */}
                                                <div className="space-y-2">
                                                    <label className="text-xs font-semibold text-gray-500 uppercase">Ubicación Global</label>
                                                    <LocationCombobox
                                                        value={targetLocation === 'unassigned' ? '' : targetLocation}
                                                        options={globalLocations}
                                                        placeholder="Buscar o Crear Ubicación..."
                                                        onChange={async (val) => {
                                                            if (!val) {
                                                                setTargetLocation('unassigned');
                                                                return;
                                                            }
                                                            // If val is not in globalLocations, it means we might want to create it
                                                            // LocationCombobox returns the string typed or selected.
                                                            setTargetLocation(val);

                                                            // Check if new and create immediately if desired, or wait for submit?
                                                            // "Asegúrate de que al crear... desde el desplegable, esta se guarde... disponible globalmente"
                                                            // LocationCombobox handles "Create X" by passing strings. 
                                                            // We should ensure it's added to global DB.
                                                            if (!globalLocations.includes(val)) {
                                                                // It's a new one typed by user
                                                                try {
                                                                    await addLocation(targetWarehouse, val);
                                                                    // Refresh list
                                                                    const locs = await getLocationsByWarehouse(targetWarehouse);
                                                                    setGlobalLocations(locs.map(l => l.name));
                                                                } catch (err) {
                                                                    console.error("Error auto-creating location:", err);
                                                                }
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* --- QUANTITY --- */}
                                        <div className="space-y-3 col-span-1 md:col-span-2 border-t border-gray-100 dark:border-gray-700 pt-4">
                                            <div className="flex justify-between items-center">
                                                <label className="text-sm font-bold text-gray-700 dark:text-gray-300">Cantidad</label>
                                                {(movementType === 'out' || movementType === 'transfer') && (
                                                    <span className="text-xs text-blue-600 font-bold cursor-pointer hover:underline" onClick={() => setQuantity(maxAvailableQuantity)}>
                                                        Máx: {maxAvailableQuantity}
                                                    </span>
                                                )}
                                            </div>
                                            <input
                                                type="number"
                                                min="1"
                                                className="w-full p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-2xl font-bold font-mono outline-none focus:ring-2 focus:ring-blue-500"
                                                value={quantity}
                                                onChange={e => setQuantity(e.target.value)}
                                            />
                                        </div>

                                    </div>

                                    {/* TEMP ID SAFETY CHECK */}
                                    {(selectedVariant?.id?.startsWith('temp_') || selectedProduct?.id?.startsWith('temp_')) && (
                                        <div className="mb-4 p-3 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg flex items-center gap-2 animate-pulse">
                                            <AlertCircle className="w-5 h-5" />
                                            <span className="font-bold text-sm">Sincronizando producto, espera un segundo...</span>
                                        </div>
                                    )}

                                    {/* Action Button */}
                                    <button
                                        type="submit"
                                        disabled={processing || selectedVariant?.id?.startsWith('temp_') || selectedProduct?.id?.startsWith('temp_')}
                                        className={`w-full py-4 rounded-xl text-white font-bold shadow-lg transition-transform active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed ${movementType === 'in' ? 'bg-emerald-600 hover:bg-emerald-500' :
                                            movementType === 'out' ? 'bg-rose-600 hover:bg-rose-500' :
                                                'bg-cyan-600 hover:bg-cyan-500'
                                            }`}
                                    >
                                        {processing ? 'Procesando...' : (
                                            movementType === 'in' ? 'CONFIRMAR ENTRADA' :
                                                movementType === 'out' ? 'CONFIRMAR SALIDA' : 'CONFIRMAR TRANSFERENCIA'
                                        )}
                                    </button>

                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Layout>
    );
};

export default StockMovement;
