import React, { useState, useEffect } from 'react';
import { Search, Plus, Trash2, Package, ArrowRight, Save, FlaskConical, X, Loader2, Sparkles } from 'lucide-react';
import { getVariantsForSelector, createProductWithVariants } from '../services/productService';
import { getRecipe, addIngredient, removeIngredient } from '../services/recipeService';
import { normalizeText } from '../utils/textUtils';

const Recipes = () => {
    // State
    const [variants, setVariants] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedParent, setSelectedParent] = useState(null);
    const [ingredients, setIngredients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingRecipe, setLoadingRecipe] = useState(false);

    // Create Modal State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [newProductData, setNewProductData] = useState({
        name: '',
        sku: '',
        price: '0'
    });

    // Form State for Adding Ingredient
    const [selectedIngredientToAdd, setSelectedIngredientToAdd] = useState('');
    const [quantityToAdd, setQuantityToAdd] = useState(1);

    // Load initial data
    useEffect(() => {
        loadVariants();
    }, []);

    const loadVariants = async () => {
        try {
            const data = await getVariantsForSelector();
            setVariants(data);
            return data; // Return for chaining
        } catch (error) {
            console.error("Error loading variants:", error);
            return [];
        } finally {
            setLoading(false);
        }
    };

    // Load recipe when parent changes
    useEffect(() => {
        if (selectedParent) {
            loadRecipe(selectedParent.variant_id); // Ensure we use variant_id
        } else {
            setIngredients([]);
        }
    }, [selectedParent]);

    const loadRecipe = async (parentId) => {
        setLoadingRecipe(true);
        try {
            const data = await getRecipe(parentId);

            // Map ingredients to include name/details from 'variants' list
            // This avoids extra DB calls if we already have the variant catalog loaded
            const enhancedIngredients = data.map(item => {
                const variantInfo = variants.find(v => v.variant_id === item.ingredient_variant_id);
                return {
                    ...item,
                    name: variantInfo ? variantInfo.full_name : 'Unknown Variant',
                    sku: variantInfo ? variantInfo.sku : '???',
                    stock: variantInfo ? variantInfo.stock : {}
                };
            });

            setIngredients(enhancedIngredients);
        } catch (error) {
            console.error("Error loading recipe:", error);
        } finally {
            setLoadingRecipe(false);
        }
    };

    const handleCreateProduct = async (e) => {
        e.preventDefault();
        setCreating(true);
        try {
            // 1. Create structure matching 'createProductWithVariants'
            const productPayload = {
                name: newProductData.name,
                sku: newProductData.sku,
                base_unit: 'unit',
                category: 'General', // Default
                product_type: 'sale', // Default
                price: parseFloat(newProductData.price) || 0
            };

            const variantPayload = [{
                name: 'Estándar', // Default variant name
                sku: newProductData.sku,
                stock_initial: 0, // Start with 0 stock
            }];

            const result = await createProductWithVariants(productPayload, variantPayload);

            // 2. Refresh List and Select
            const updatedVariants = await loadVariants();

            // 3. Find the new variant (It will have a new ID, but we can match by SKU or Parent ID)
            // The result helper returns parent ID. We need to find the variant derived from it.
            // Since we know the SKU, let's find by SKU + ParentID match in the new list.
            const newVariant = updatedVariants.find(v => v.product_id === result.id);

            if (newVariant) {
                setSelectedParent(newVariant);
            }

            setIsCreateModalOpen(false);
            setNewProductData({ name: '', sku: '', price: '0' });

        } catch (error) {
            console.error("Error creating product:", error);
            alert("Error al crear el producto. Revisa la consola.");
        } finally {
            setCreating(false);
        }
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!selectedParent || !selectedIngredientToAdd || quantityToAdd <= 0) return;

        // Prevent adding itself
        if (selectedIngredientToAdd === selectedParent.variant_id) {
            alert("No puedes usar el mismo producto como ingrediente.");
            return;
        }

        try {
            await addIngredient(selectedParent.variant_id, selectedIngredientToAdd, quantityToAdd);
            // Refresh
            loadRecipe(selectedParent.variant_id);
            // Reset form
            setSelectedIngredientToAdd('');
            setQuantityToAdd(1);
        } catch (error) {
            console.error("Error adding ingredient:", error);
            alert("Error al añadir ingrediente");
        }
    };

    const handleRemove = async (recipeId) => {
        if (!confirm("¿Seguro que quieres eliminar este ingrediente?")) return;
        try {
            await removeIngredient(recipeId);
            loadRecipe(selectedParent.variant_id);
        } catch (error) {
            console.error("Error removing ingredient:", error);
        }
    };

    // Filter variants for left panel
    const filteredVariants = variants.filter(v =>
        normalizeText(v.full_name).includes(normalizeText(searchTerm)) ||
        normalizeText(v.sku).includes(normalizeText(searchTerm))
    );

    return (
        <div className="flex flex-col h-[calc(100vh-theme('spacing.24'))] gap-6">
            <div className="flex items-center gap-3 mb-2">
                <div className="p-3 bg-indigo-100 dark:bg-indigo-900/30 rounded-xl">
                    <FlaskConical className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Gestor de Recetas</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Define la composición de tus productos compuestos (Kits / BOM)</p>
                </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
                {/* LEFT PANEL: Parent Selector */}
                <div className="w-full lg:w-1/3 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-100 dark:border-gray-700 space-y-3">
                        <div className="flex justify-between items-center">
                            <h2 className="font-semibold text-gray-700 dark:text-gray-200">1. Selecciona Producto Padre</h2>
                        </div>

                        {/* SEARCH */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Buscar por nombre o SKU..."
                                className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        {/* CREATE BUTTON */}
                        <button
                            onClick={() => setIsCreateModalOpen(true)}
                            className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 border border-indigo-200 dark:border-indigo-800 border-dashed"
                        >
                            <Plus className="w-4 h-4" />
                            Crear Nuevo Producto Receta
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                        {loading ? (
                            <div className="p-4 text-center text-gray-400">Cargando catálogo...</div>
                        ) : filteredVariants.length === 0 ? (
                            <div className="p-4 text-center text-gray-400">No se encontraron productos</div>
                        ) : (
                            filteredVariants.map(variant => (
                                <button
                                    key={variant.variant_id || variant.id}
                                    onClick={() => setSelectedParent(variant)}
                                    className={`w-full text-left p-3 rounded-lg text-sm transition-all ${selectedParent?.variant_id === variant.variant_id
                                        ? 'bg-indigo-50 dark:bg-indigo-900/40 border-indigo-200 dark:border-indigo-700 ring-1 ring-indigo-500'
                                        : 'hover:bg-gray-50 dark:hover:bg-gray-700/50 border border-transparent'
                                        }`}
                                >
                                    <div className="flex justify-between items-start mb-1">
                                        <span className={`font-medium line-clamp-1 ${selectedParent?.variant_id === variant.variant_id ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-700 dark:text-gray-300'}`}>
                                            {variant.full_name}
                                        </span>
                                        {/* TODO: Add badge if has_recipe once available in variant data */}
                                    </div>
                                    <div className="flex justify-between items-center text-xs text-gray-500">
                                        <span>SKU: {variant.sku}</span>
                                        {/* Optional: Show stock */}
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* RIGHT PANEL: Recipe Editor */}
                <div className="w-full lg:w-2/3 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col flex-1 overflow-hidden">
                    {!selectedParent ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 text-center">
                            <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700/50 rounded-full flex items-center justify-center mb-4">
                                <Package className="w-8 h-8 opacity-50" />
                            </div>
                            <p className="text-lg font-medium text-gray-500 dark:text-gray-400">Selecciona un producto para editar su receta</p>
                            <p className="text-sm mt-2 max-w-xs">Configura qué materiales se consumen al producir o vender este artículo.</p>
                        </div>
                    ) : (
                        <>
                            <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h2 className="text-lg font-bold text-gray-800 dark:text-white flex items-center gap-2">
                                            Ingredientes para <span className="text-indigo-600 dark:text-indigo-400">{selectedParent.name}</span>
                                        </h2>
                                        <p className="text-sm text-gray-500 italic dark:text-gray-400">Variante: {selectedParent.variant_name || 'Estándar'}</p>
                                    </div>
                                    {/* Action buttons could go here */}
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 bg-gray-50/30 dark:bg-gray-900/20">
                                {loadingRecipe ? (
                                    <div className="text-center py-10 text-gray-500">Cargando ingredientes...</div>
                                ) : ingredients.length === 0 ? (
                                    <div className="text-center py-12 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                                        <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No hay ingredientes definidos</p>
                                        <p className="text-sm text-gray-400 mt-1">Añade materiales usando el formulario de abajo.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {ingredients.map(ing => (
                                            <div key={ing.id} className="group flex items-center justify-between p-4 bg-white dark:bg-gray-700/40 border border-gray-100 dark:border-gray-600 rounded-xl shadow-sm hover:shadow-md transition-shadow">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-lg">
                                                        {ing.quantity}
                                                    </div>
                                                    <div>
                                                        <h4 className="font-semibold text-gray-800 dark:text-gray-200">{ing.name}</h4>
                                                        <p className="text-xs text-gray-500">SKU: {ing.sku}</p>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => handleRemove(ing.id)}
                                                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                                    title="Eliminar Ingrediente"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Add Form */}
                            <div className="p-5 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 uppercase tracking-wider">Añadir Ingrediente</h3>
                                <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-3">
                                    <div className="flex-1">
                                        <select
                                            className="w-full p-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white"
                                            value={selectedIngredientToAdd}
                                            onChange={(e) => setSelectedIngredientToAdd(e.target.value)}
                                            required
                                        >
                                            <option value="">Selecciona un material...</option>
                                            {variants
                                                .filter(v => v.variant_id !== selectedParent.variant_id) // Exclude current parent
                                                .sort((a, b) => a.full_name.localeCompare(b.full_name))
                                                .map(v => (
                                                    <option key={v.variant_id} value={v.variant_id}>
                                                        {v.full_name} ({v.sku})
                                                    </option>
                                                ))}
                                        </select>
                                    </div>
                                    <div className="w-32">
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            placeholder="Cant."
                                            className="w-full p-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white"
                                            value={quantityToAdd}
                                            onChange={(e) => setQuantityToAdd(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg shadow-sm shadow-indigo-200 dark:shadow-none transition-colors flex items-center justify-center gap-2"
                                    >
                                        <Plus className="w-5 h-5" />
                                        <span>Añadir</span>
                                    </button>
                                </form>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* QUICK CREATE MODAL */}
            {isCreateModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 dark:border-gray-700 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-indigo-500" />
                                Nuevo Producto
                            </h3>
                            <button
                                onClick={() => setIsCreateModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateProduct} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre del Producto</label>
                                <input
                                    type="text"
                                    className="w-full p-2 rounded-lg bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                                    placeholder="Ej: Cañón Confeti XL"
                                    value={newProductData.name}
                                    onChange={e => setNewProductData({ ...newProductData, name: e.target.value })}
                                    required
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SKU (Código)</label>
                                <input
                                    type="text"
                                    className="w-full p-2 rounded-lg bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                                    placeholder="Ej: CAN-XL-01"
                                    value={newProductData.sku}
                                    onChange={e => setNewProductData({ ...newProductData, sku: e.target.value })}
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Precio Alquiler (Opcional)</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">€</span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        className="w-full pl-8 pr-3 p-2 rounded-lg bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                                        value={newProductData.price}
                                        onChange={e => setNewProductData({ ...newProductData, price: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={creating}
                                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                                >
                                    {creating ? (
                                        <>
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                            Creando...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-5 h-5" />
                                            Guardar y Configurar
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Recipes;
