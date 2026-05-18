import React, { useState, useEffect, useRef } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { normalizeText } from '../utils/textUtils';

const LocationCombobox = ({ value, onChange, options = [], placeholder = "Seleccionar ubicación...", disabled = false }) => {
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);

    // Filter options based on query
    const filteredOptions = query === ''
        ? options
        : options.filter((option) =>
            normalizeText(option).includes(normalizeText(query))
        );

    // Handle click outside to close
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Sync internal query with external value if provided (initial load)
    useEffect(() => {
        if (value && !isOpen) {
            // If value matches an option, set query to that option? 
            // Or just keep query separate? 
            // For a combobox, usually the input shows the value.
            setQuery(value);
        }
    }, [value, isOpen]);

    const handleSelect = (optionValue) => {
        onChange(optionValue);
        setQuery(optionValue);
        setIsOpen(false);
    };

    const handleCreate = () => {
        if (query.trim()) {
            onChange(query.trim());
            setIsOpen(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            // If there's a perfect match, select it? Or if user explicitly wants to create?
            // "Make it intuitive: type new name -> enter -> created"
            // If the query matches an option exactly, select it.
            // If not, create it.
            const exactMatch = options.find(o => normalizeText(o) === normalizeText(query));
            if (exactMatch) {
                handleSelect(exactMatch);
            } else {
                handleCreate();
            }
        }
    };

    return (
        <div className="relative w-full" ref={containerRef}>
            <div className="relative w-full cursor-default overflow-hidden rounded-lg bg-gray-50 dark:bg-gray-800 text-left border border-gray-200 dark:border-gray-700 focus-within:border-purple-500 focus-within:ring-2 focus-within:ring-purple-500 sm:text-sm shadow-sm transition-all duration-200">
                <input
                    className="w-full border-none py-2.5 pl-3 pr-10 text-sm leading-5 text-gray-900 dark:text-gray-100 bg-transparent focus:ring-0 outline-none placeholder-gray-400 dark:placeholder-gray-500"
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setIsOpen(true);
                        if (event.target.value === '') onChange('');
                    }}
                    onKeyDown={handleKeyDown}
                    onBlur={() => {
                        if (query) {
                            const exactMatch = options.find(o =>
                                o.trim().toLowerCase() === query.trim().toLowerCase()
                            );
                            if (exactMatch) {
                                onChange(exactMatch);
                                setQuery(exactMatch);
                            }
                        }
                    }}
                    value={query}
                    placeholder={placeholder}
                    disabled={disabled}
                    onFocus={() => setIsOpen(true)}
                />
                <div className="absolute inset-y-0 right-0 flex items-center pr-2">
                    <ChevronsUpDown
                        className="h-5 w-5 text-gray-400"
                        aria-hidden="true"
                        onClick={() => !disabled && setIsOpen(!isOpen)}
                    />
                </div>
            </div>

            {isOpen && (
                <div className="absolute mt-1 max-h-60 w-full overflow-auto rounded-xl bg-white dark:bg-gray-800 py-1 text-base shadow-xl border border-gray-100 dark:border-gray-700 ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm z-50">

                    {/* OPTION A: Existing Matches */}
                    {filteredOptions.map((option, idx) => (
                        <div
                            key={idx}
                            className={`relative cursor-pointer select-none py-3 pl-10 pr-4 transition-colors duration-150 ${option === value
                                ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-900 dark:text-purple-100'
                                : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/80 hover:text-gray-900 dark:hover:text-white'
                                }`}
                            onClick={() => handleSelect(option)}
                        >
                            <span className={`block truncate ${option === value ? 'font-bold' : 'font-normal'}`}>
                                {option}
                            </span>
                            {option === value ? (
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-purple-600 dark:text-purple-400">
                                    <Check className="h-5 w-5" aria-hidden="true" />
                                </span>
                            ) : null}
                        </div>
                    ))}

                    {/* OPTION B: Create New (Always visible if query is not empty and not an exact match) */}
                    {query !== '' && !options.some(o => normalizeText(o) === normalizeText(query)) && (
                        <div
                            className="relative cursor-pointer select-none py-3 px-4 text-blue-600 dark:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700/80 hover:text-blue-500 flex items-center gap-2 border-t border-gray-100 dark:border-gray-700 font-bold transition-colors duration-150"
                            onClick={handleCreate}
                        >
                            <Plus className="w-4 h-4" />
                            <span>Crear "{query}"</span>
                        </div>
                    )}

                    {/* Fallback for Empty List + Empty Query */}
                    {filteredOptions.length === 0 && query === '' && (
                        <div className="py-8 px-4 text-gray-400 dark:text-gray-500 italic text-sm text-center">
                            Empieza a escribir para buscar...
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default LocationCombobox;
