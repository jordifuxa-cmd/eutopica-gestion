
import React, { useState, useEffect, useRef } from 'react';
import { getVariantsForSelector } from '../services/productService';
import { formatStock } from '../utils/stockFormatter';
import { Search, X, MapPin, Box, ArrowRight } from 'lucide-react';
import { useDetailDrawer } from '../contexts/DetailDrawerContext'; // Import hook

const QuickFinder = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [allItems, setAllItems] = useState([]);
    const [results, setResults] = useState([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef(null);
    const listRef = useRef(null);

    // Global Drawer Hook
    const { openDrawer } = useDetailDrawer();

    // Load Data once on mount (or when opening to ensure fresh data?)
    // For performance, let's load on mount and maybe refresh when opening if needed.
    useEffect(() => {
        const fetchData = async () => {
            try {
                const items = await getVariantsForSelector();
                setAllItems(items);
            } catch (error) {
                console.error("QuickFinder Error fetching data:", error);
            }
        };
        fetchData();
    }, []);

    // Keyboard Shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Toggle with Ctrl+K or Cmd+K
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsOpen((prev) => !prev);
            }

            // Close with Esc
            if (e.key === 'Escape' && isOpen) {
                setIsOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    // Focus input when opened
    useEffect(() => {
        if (isOpen) {
            // Simple timeout to ensure modal is rendered
            setTimeout(() => {
                inputRef.current?.focus();
            }, 100);
            setQuery('');
            setResults([]);
            setSelectedIndex(0);
        }
    }, [isOpen]);

    // Search Logic
    useEffect(() => {
        if (!query.trim()) {
            setResults([]);
            return;
        }

        const lowerQuery = query.toLowerCase();

        // Limpiamos las ubicaciones con stock 0 antes de buscar
        const cleanItems = allItems.map(item => ({
            ...item,
            locations: item.locations ? item.locations.filter(loc => Number(loc.quantity) > 0) : []
        }));

        // Filter logic
        const filtered = cleanItems.filter(item => {
            const nameMatch = item.full_name?.toLowerCase().includes(lowerQuery) || item.name?.toLowerCase().includes(lowerQuery);
            const skuMatch = item.sku?.toLowerCase().includes(lowerQuery);
            const variantMatch = item.variant_name?.toLowerCase().includes(lowerQuery);

            // Location Match
            // Check if any location in the array matches (partially or fully)
            // item.locations is array of { warehouse, name, quantity }
            const locationMatch = item.locations?.some(loc => loc.name && loc.name.toLowerCase().includes(lowerQuery));

            return nameMatch || skuMatch || variantMatch || locationMatch;
        });

        // Limit results for performance
        setResults(filtered.slice(0, 50));
        setSelectedIndex(0);

    }, [query, allItems]);

    // Handle Result Selection
    const handleSelect = (item) => {
        setIsOpen(false);
        // Construct a minimal variant object that VariantDetailDrawer expects
        const variantPayload = {
            id: item.variant_id || item.product_id,
            name: item.full_name || item.name,
            sku: item.sku,
            stock: item.stock,
            locations: item.locations
        };
        openDrawer(variantPayload);
    };

    // Keyboard Navigation in List
    const handleListKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => (prev < results.length - 1 ? prev + 1 : prev));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => (prev > 0 ? prev - 1 : prev));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (results[selectedIndex]) {
                handleSelect(results[selectedIndex]);
            }
        }
    };

    // Auto-scroll to selected item
    useEffect(() => {
        if (listRef.current && results.length > 0) {
            const selectedElement = listRef.current.children[selectedIndex];
            if (selectedElement) {
                selectedElement.scrollIntoView({ block: 'nearest' });
            }
        }
    }, [selectedIndex, results]);


    if (!isOpen) {
        return (
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 z-50 p-4 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transition-all hover:scale-105 active:scale-95 flex items-center justify-center"
                aria-label="Búsqueda Rápida"
                title="Buscador (Ctrl+K)"
            >
                <Search size={24} />
            </button>
        );
    }

    return (
        <div className="fixed inset-0 z-[9999] flex items-start justify-center pt-[15vh] px-4 backdrop-blur-sm bg-black/40 transition-opacity">

            {/* Click outside to close */}
            <div className="absolute inset-0" onClick={() => setIsOpen(false)}></div>

            <div className="relative w-full max-w-2xl bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col max-h-[70vh] animate-in fade-in zoom-in-95 duration-200">

                {/* Header / Input */}
                <div className="flex items-center p-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <Search className="text-gray-400 mr-3" size={20} />
                    <input
                        ref={inputRef}
                        type="text"
                        className="flex-1 bg-transparent text-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none"
                        placeholder="¿Qué buscas? (Nombre, SKU o Ubicación 'A-01')..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleListKeyDown}
                    />
                    <button
                        onClick={() => setIsOpen(false)}
                        className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                    >
                        <span className="sr-only">Cerrar</span>
                        <kbd className="hidden sm:inline-block px-2 py-0.5 text-xs font-semibold text-gray-500 bg-gray-100 border border-gray-200 rounded mr-2 dark:bg-gray-800 dark:border-gray-700">ESC</kbd>
                        <X size={20} />
                    </button>
                </div>

                {/* Results List */}
                <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-600" ref={listRef}>

                    {results.length === 0 && query.trim() !== '' && (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                            <p>No se encontraron resultados para "{query}"</p>
                        </div>
                    )}

                    {results.length === 0 && query.trim() === '' && (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                            <p className="text-sm">Empieza a escribir para buscar productos o ubicaciones.</p>
                            <div className="mt-4 flex justify-center gap-2 text-xs">
                                <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-gray-500 border border-gray-200 dark:border-gray-700">Confeti</span>
                                <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-gray-500 border border-gray-200 dark:border-gray-700">A-05</span>
                                <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-gray-500 border border-gray-200 dark:border-gray-700">SKU-123</span>
                            </div>
                        </div>
                    )}

                    {results.map((item, index) => {
                        // Check if this item is a location match
                        const isLocationMatch = query && item.locations?.some(loc => loc.name?.toLowerCase().includes(query.toLowerCase()));

                        return (
                            <div
                                key={`${item.id}-${index}`}
                                onClick={() => handleSelect(item)}
                                className={`group flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors ${index === selectedIndex
                                    ? 'bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-500'
                                    : 'hover:bg-gray-50 dark:hover:bg-gray-800/50 border-l-4 border-transparent'
                                    }`}
                            >
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <div className={`p-2 rounded-lg ${index === selectedIndex ? 'bg-blue-100 dark:bg-blue-800 text-blue-600 dark:text-blue-200' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                                        <Box size={20} />
                                    </div>

                                    <div className="min-w-0">
                                        <h4 className={`text-base font-medium truncate ${index === selectedIndex ? 'text-blue-900 dark:text-blue-100' : 'text-gray-900 dark:text-gray-100'}`}>
                                            {item.full_name || item.name}
                                        </h4>
                                        <div className="flex flex-wrap items-center gap-2 mt-1">
                                            <span className="text-xs text-gray-500 font-mono bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded">
                                                {item.sku}
                                            </span>

                                            {/* Location Chips */}
                                            {item.locations && item.locations.filter(loc => Number(loc.quantity) > 0).length > 0 ? (
                                                item.locations
                                                .filter(loc => Number(loc.quantity) > 0)
                                                .map((loc, i) => {
                                                    // Highlight logic
                                                    const isMatch = query && loc.name?.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
                                                    return (
                                                        <span
                                                            key={i}
                                                            className={`flex items-center gap-1 text-xs px-1.5 py-0.5 rounded border ${isMatch
                                                                ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-800'
                                                                : 'bg-gray-50 text-gray-500 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700'
                                                                }`}
                                                        >
                                                            <MapPin size={10} />
                                                            {loc.name}: {formatStock(loc.quantity, item.base_unit || 'unit')}
                                                        </span>
                                                    );
                                                })
                                            ) : (
                                                <span className="text-xs text-gray-400 italic">Sin ubicación</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center pl-2">
                                    <ArrowRight size={18} className={`transform transition-transform ${index === selectedIndex ? 'translate-x-0 opacity-100 text-blue-500' : '-translate-x-2 opacity-0'}`} />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="p-2 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50 flex justify-between items-center text-xs text-gray-500 dark:text-gray-400 px-4">
                    <div className="flex gap-4">
                        <span><kbd className="font-sans bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded px-1">↵</kbd> seleccionar</span>
                        <span><kbd className="font-sans bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded px-1">↑↓</kbd> navegar</span>
                        <span><kbd className="font-sans bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded px-1">esc</kbd> cerrar</span>
                    </div>
                    <div>
                        QuickFinder v1.0
                    </div>
                </div>
            </div>
        </div>
    );
};

export default QuickFinder;
