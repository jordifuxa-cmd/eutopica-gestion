import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { addProduct, getProductById, updateProduct, createProductWithVariants, updateProductWithVariants, getAllProducts } from '../services/productService';
import { Save, ArrowLeft, Plus, Trash2, Box, Tag, Ruler } from 'lucide-react';

const ProductFormPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const isEditMode = !!id;

    // --- FORM STATE ---
    // Section 1: Global
    const [globalData, setGlobalData] = useState({
        name: '',
        description: '',
        category: '',
        subcategory: '',
        location: '', // Legacy header location field, kept if needed for simple products or reference
        base_unit: 'unit',
        product_type: 'sale', // 'sale' (Consumable) or 'rental' (Machinery)
    });

    // Section 2: Variants
    const [variants, setVariants] = useState([]);

    // Temp state for new variant input
    const [newVariant, setNewVariant] = useState({
        name: '',
        sku: '',
        price: '',
        min_stock: '',
        stock_a0: '',
        stock_a1: '',
        stock_a2: ''
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const initData = async () => {
            setLoading(true);
            try {
                // If Edit Mode, Fetch Product
                if (isEditMode) {
                    const productData = await getProductById(id);
                    if (productData) {
                        setGlobalData({
                            ...productData,
                            ...productData,
                        });

                        if (productData.variants) {
                            const mappedVariants = productData.variants.map(v => {
                                // Map DB Object { almacen0, almacen1, almacen2 } to form fields
                                let s0 = v.stock?.almacen0 || 0;
                                let s1 = v.stock?.almacen1 || 0;
                                let s2 = v.stock?.almacen2 || 0;

                                if (productData.base_unit === 'gram') {
                                    s0 = s0 / 1000;
                                    s1 = s1 / 1000;
                                    s2 = s2 / 1000;
                                }

                                return {
                                    ...v,
                                    stock_a0: s0,
                                    stock_a1: s1,
                                    stock_a2: s2
                                };
                            });
                            setVariants(mappedVariants);
                        }
                    } else {
                        setError('Producto no encontrado');
                    }
                }
            } catch (err) {
                console.error(err);
                setError('Error al cargar datos');
            } finally {
                setLoading(false);
            }
        };

        initData();
    }, [id, isEditMode]);

    // --- HANDLERS ---
    const handleGlobalChange = (e) => {
        const { name, value } = e.target;
        setGlobalData(prev => ({ ...prev, [name]: value }));
    };

    const handleVariantChange = (e) => {
        const { name, value } = e.target;
        setNewVariant(prev => ({ ...prev, [name]: value }));
    };

    const addVariant = () => {
        if (!newVariant.sku) {
            alert("El SKU es obligatorio para la variante.");
            return;
        }

        const variantToAdd = {
            ...newVariant,
            id: 'temp_' + Date.now(),
            stock_a0: parseFloat(newVariant.stock_a0 || 0),
            stock_a1: parseFloat(newVariant.stock_a1 || 0),
            stock_a2: parseFloat(newVariant.stock_a2 || 0)
        };

        setVariants([...variants, variantToAdd]);
        setNewVariant({
            name: '', sku: '', price: '', min_stock: '',
            stock_a0: '',
            stock_a1: '',
            stock_a2: ''
        });
    };

    const handleVariantRowChange = (id, field, value) => {
        setVariants(prevVariants => prevVariants.map(v => {
            if (v.id === id) {
                return { ...v, [field]: value };
            }
            return v;
        }));
    };

    const removeVariant = (id) => {
        setVariants(variants.filter(v => v.id !== id));
    };

    const getTotalStockPreview = () => {
        return variants.reduce((acc, curr) => {
            const sum = (parseFloat(curr.stock_a0) || 0) + (parseFloat(curr.stock_a1) || 0) + (parseFloat(curr.stock_a2) || 0);
            return acc + sum;
        }, 0);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (variants.length === 0) {
            setError('Debes añadir al menos una variante.');
            setLoading(false);
            return;
        }

        try {
            // Prepare variants for saving
            const variantsToSave = variants.map(v => {
                let s0 = parseFloat(v.stock_a0 || 0);
                let s1 = parseFloat(v.stock_a1 || 0);
                let s2 = parseFloat(v.stock_a2 || 0);

                if (globalData.base_unit === 'gram') {
                    s0 = s0 * 1000;
                    s1 = s1 * 1000;
                    s2 = s2 * 1000;
                }

                const variantObj = {
                    ...v,
                    stock: {
                        almacen0: s0,
                        almacen1: s1,
                        almacen2: s2
                    }
                };

                // CRITICAL: Handle Location Preservation
                // If it's a NEW temp variant, we must initialize locations array to empty to avoid undefined issues in service
                // If it's an EXISTING variant, we omit 'locations' key so Firestore batch.update PRESERVES existing DB locations
                if (String(variantObj.id).startsWith('temp_')) {
                    variantObj.locations = [];
                } else {
                    delete variantObj.locations; // Ensure we don't send it, just in case it lingered in state
                }

                // Cleanup UI Helper fields
                delete variantObj.stock_a0;
                delete variantObj.stock_a1;
                delete variantObj.stock_a2;

                return variantObj;
            });

            const productPayload = {
                ...globalData,
                ...globalData,
            };

            if (isEditMode) {
                await updateProductWithVariants(id, productPayload, variantsToSave);
            } else {
                await createProductWithVariants(productPayload, variantsToSave);
            }

            // FORCE REFRESH: Ensure global state/cache has the real IDs
            await getAllProducts();

            navigate('/inventory');
        } catch (err) {
            console.error(err);
            setError('Error al guardar producto: ' + err.message);
            setLoading(false);
        }
    };

    if (loading && isEditMode) {
        return <Layout><div className="flex justify-center items-center h-64">Cargando...</div></Layout>;
    }

    return (
        <Layout>
            <div className="max-w-4xl mx-auto pb-20">
                <div className="flex items-center mb-6">
                    <button onClick={() => navigate('/inventory')} className="mr-4 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                        <ArrowLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                    </button>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        {isEditMode ? 'Editar Producto (Global)' : 'Crear Producto con Variantes'}
                    </h1>
                </div>

                {error && (
                    <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded-lg border border-red-200 dark:border-red-800">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* SECTION 1: GLOBAL SPECS */}
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4 md:p-6">
                        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center">
                            <Box className="w-5 h-5 mr-2 text-blue-500" />
                            1. Especificaciones Globales
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="col-span-1 md:col-span-1">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre del Producto</label>
                                <input type="text" name="name" required className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={globalData.name} onChange={handleGlobalChange} placeholder="ej: Cañón Confeti" />
                            </div>

                            <div className="col-span-1 md:col-span-1 flex flex-col gap-6">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Tipo de Producto</label>
                                    <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                                        <label className="flex items-start cursor-pointer">
                                            <input
                                                type="radio"
                                                name="product_type"
                                                value="sale"
                                                checked={globalData.product_type === 'sale'}
                                                onChange={handleGlobalChange}
                                                className="mt-0.5 w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500 flex-shrink-0"
                                            />
                                            <span className="ml-2 text-sm text-gray-700 dark:text-gray-300 leading-tight">Consumible (Venta)</span>
                                        </label>
                                        <label className="flex items-start cursor-pointer">
                                            <input
                                                type="radio"
                                                name="product_type"
                                                value="rental"
                                                checked={globalData.product_type === 'rental'}
                                                onChange={handleGlobalChange}
                                                className="mt-0.5 w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500 flex-shrink-0"
                                            />
                                            <span className="ml-2 text-sm text-gray-700 dark:text-gray-300 leading-tight">Maquinaria (Alquilable)</span>
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Unidad Base</label>
                                    <select name="base_unit" className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white font-medium" value={globalData.base_unit} onChange={handleGlobalChange}>
                                        <option value="unit">Unidad (Piezas, Cajas)</option>
                                        <option value="gram">Peso (Granel - Se calculará en GR)</option>
                                    </select>
                                    <p className="text-xs text-gray-400 mt-1">Define cómo se descontará el stock.</p>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Categoría</label>
                                <input type="text" name="category" className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={globalData.category} onChange={handleGlobalChange} />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Subcategoría</label>
                                <input type="text" name="subcategory" className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={globalData.subcategory} onChange={handleGlobalChange} />
                            </div>



                            <div className="col-span-1 md:col-span-2">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Descripción</label>
                                <textarea name="description" rows="2" className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={globalData.description} onChange={handleGlobalChange}></textarea>
                            </div>
                        </div>
                    </div>

                    {/* SECTION 2: VARIANTS */}
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4 md:p-6">
                        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center">
                            <Tag className="w-5 h-5 mr-2 text-green-500" />
                            2. Variantes del Producto
                        </h2>

                        {/* New Variant Form */}
                        <div className="bg-gray-50 dark:bg-gray-700/30 p-4 rounded-lg border border-gray-200 dark:border-gray-600 mb-6">
                            <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-3 uppercase tracking-wide">
                                Añadir Nueva Variante
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Nombre (ej: Rojo, 80cm)</label>
                                    <input type="text" name="name" className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={newVariant.name} onChange={handleVariantChange} placeholder="Estándar" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">SKU (Código Único)</label>
                                    <input type="text" name="sku" className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={newVariant.sku} onChange={handleVariantChange} />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Precio (€)</label>
                                    <input type="number" name="price" className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white" value={newVariant.price} placeholder="0.00" onChange={handleVariantChange} />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Min. Alerta (Stock)</label>
                                    <input type="number" name="min_stock" className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white font-bold text-amber-600" value={newVariant.min_stock} placeholder="5" onChange={handleVariantChange} />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Stock Inicial ({globalData.base_unit === 'gram' ? 'KG' : 'Und'})</label>
                                    <div className="flex gap-2">
                                        <input type="number" name="stock_a0" placeholder="A0 Cant." className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm" value={newVariant.stock_a0} onChange={handleVariantChange} />
                                        <input type="number" name="stock_a1" placeholder="A1 Cant." className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm" value={newVariant.stock_a1} onChange={handleVariantChange} />
                                        <input type="number" name="stock_a2" placeholder="A2 Cant." className="w-full p-2.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm" value={newVariant.stock_a2} onChange={handleVariantChange} />
                                    </div>
                                </div>
                            </div>
                            <div className="mt-4 flex justify-between items-center">
                                <div className="text-sm text-gray-500">
                                    Total a añadir: <span className="font-bold text-gray-800 dark:text-gray-200">
                                        {((parseFloat(newVariant.stock_a0) || 0) + (parseFloat(newVariant.stock_a1) || 0) + (parseFloat(newVariant.stock_a2) || 0))}
                                    </span> {globalData.base_unit === 'gram' ? 'kg' : 'ud'}
                                </div>
                                <button type="button" onClick={addVariant} className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded shadow-sm transition-colors">
                                    <Plus className="w-4 h-4 mr-1" />
                                    Añadir
                                </button>
                            </div>
                        </div>

                        {/* Variants List */}
                        {variants.length > 0 ? (
                            <div className="overflow-x-auto -mx-4 md:mx-0">
                                <div className="inline-block min-w-full align-middle md:px-0 px-4">
                                    <table className="min-w-full text-left text-sm">
                                        <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-500 uppercase font-bold text-xs">
                                            <tr>
                                                <th className="px-4 py-2 w-1/4 min-w-[120px]">Nombre</th>
                                                <th className="px-4 py-2 w-1/4 min-w-[100px]">SKU</th>
                                                <th className="px-4 py-2 w-1/6 min-w-[90px]">Precio (€)</th>
                                                <th className="px-4 py-2 w-1/6 min-w-[90px]">Min. Alerta</th>
                                                <th className="px-4 py-2 w-1/3 min-w-[200px]">Stock (A0 / A1 / A2)</th>
                                                <th className="px-4 py-2 text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                            {variants.map((v) => (
                                                <tr key={v.id}>
                                                    <td className="px-4 py-2 align-top">
                                                        <input
                                                            type="text"
                                                            value={v.name}
                                                            onChange={(e) => handleVariantRowChange(v.id, 'name', e.target.value)}
                                                            className="w-full bg-transparent border-b border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none text-gray-900 dark:text-white"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-2 align-top">
                                                        <input
                                                            type="text"
                                                            value={v.sku}
                                                            onChange={(e) => handleVariantRowChange(v.id, 'sku', e.target.value)}
                                                            className="w-full bg-transparent border-b border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none font-mono text-gray-600 dark:text-gray-400"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-2 align-top">
                                                        <input
                                                            type="number"
                                                            value={v.price}
                                                            onChange={(e) => handleVariantRowChange(v.id, 'price', e.target.value)}
                                                            className="w-full bg-transparent border-b border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none text-gray-900 dark:text-white"
                                                            placeholder="0"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-2 align-top">
                                                        <input
                                                            type="number"
                                                            value={v.min_stock}
                                                            onChange={(e) => handleVariantRowChange(v.id, 'min_stock', e.target.value)}
                                                            className="w-full bg-transparent border-b border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none text-amber-600 font-bold"
                                                            placeholder="0"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-2">
                                                        <div className="flex gap-2 items-center">
                                                            <div className="flex flex-col gap-1">
                                                                <input
                                                                    type="number"
                                                                    placeholder="A0"
                                                                    value={v.stock_a0}
                                                                    onChange={(e) => handleVariantRowChange(v.id, 'stock_a0', e.target.value)}
                                                                    className="w-16 p-1 text-xs border rounded bg-white dark:bg-gray-700 dark:border-gray-600 dark:text-white text-center"
                                                                />
                                                                <span className="text-[10px] text-center text-gray-400">A0</span>
                                                            </div>
                                                            <div className="flex flex-col gap-1">
                                                                <input
                                                                    type="number"
                                                                    placeholder="A1"
                                                                    value={v.stock_a1}
                                                                    onChange={(e) => handleVariantRowChange(v.id, 'stock_a1', e.target.value)}
                                                                    className="w-16 p-1 text-xs border rounded bg-white dark:bg-gray-700 dark:border-gray-600 dark:text-white text-center"
                                                                />
                                                                <span className="text-[10px] text-center text-gray-400">A1</span>
                                                            </div>
                                                            <div className="flex flex-col gap-1">
                                                                <input
                                                                    type="number"
                                                                    placeholder="A2"
                                                                    value={v.stock_a2}
                                                                    onChange={(e) => handleVariantRowChange(v.id, 'stock_a2', e.target.value)}
                                                                    className="w-16 p-1 text-xs border rounded bg-white dark:bg-gray-700 dark:border-gray-600 dark:text-white text-center"
                                                                />
                                                                <span className="text-[10px] text-center text-gray-400">A2</span>
                                                            </div>
                                                        </div>
                                                        <div className="text-xs font-bold text-gray-500 pt-1 mt-1 border-t border-gray-100 dark:border-gray-700">
                                                            Total: {((parseFloat(v.stock_a0) || 0) + (parseFloat(v.stock_a1) || 0) + (parseFloat(v.stock_a2) || 0))}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2 text-right align-top">
                                                        <button type="button" onClick={() => removeVariant(v.id)} className="text-red-500 hover:text-red-700 p-2">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            {/* Summary Row */}
                                            <tr className="bg-blue-50/50 dark:bg-blue-900/10 font-bold">
                                                <td colSpan="4" className="px-4 py-2 text-right text-blue-800 dark:text-blue-300">TOTAL GLOBAL:</td>
                                                <td className="px-4 py-2 text-blue-800 dark:text-blue-300">
                                                    {getTotalStockPreview()}
                                                    <span className="text-xs ml-1">{globalData.base_unit === 'gram' ? 'kg' : 'ud'}</span>
                                                </td>
                                                <td></td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-8 text-gray-400 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg mx-4 md:mx-0">
                                <Ruler className="w-8 h-8 mx-auto mb-2 opacity-50" />
                                <p>No has añadido variantes todavía.</p>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end pt-4 gap-4 px-4 md:px-0">
                        <button type="button" onClick={() => navigate('/inventory')} className="px-5 py-2.5 text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg dark:bg-gray-700 dark:text-white dark:border-gray-600 transition-colors">
                            Cancelar
                        </button>
                        <button type="submit" disabled={loading} className="flex items-center px-6 py-2.5 text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-md transition-transform transform active:scale-95 disabled:opacity-50">
                            <Save className="w-5 h-5 mr-2" />
                            {loading ? 'Guardando...' : 'Guardar Todo'}
                        </button>
                    </div>
                </form>
            </div>
        </Layout>
    );
};

export default ProductFormPage;
