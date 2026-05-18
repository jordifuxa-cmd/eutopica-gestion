import React from 'react';
import { Box } from 'lucide-react';

const LocationCell = ({ locations }) => {
    // 1. Handle Empty State
    const activeLocations = locations?.filter(l => l.quantity > 0) || [];

    if (activeLocations.length === 0) {
        return <span className="text-gray-300 text-xs italic opacity-50 select-none">-</span>;
    }

    // Sort to ensure consistency? (Optional, maybe by quantity desc or name)
    // Let's assume passed order is fine (usually creation order).

    const primaryLocation = activeLocations[0];
    const otherLocations = activeLocations.slice(1);
    const hasMore = otherLocations.length > 0;

    return (
        <div className="flex items-center gap-2">
            {/* Primary Chip */}
            <div className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800 transition-colors hover:bg-blue-100 dark:hover:bg-blue-900/50">
                <span className="truncate max-w-[80px] sm:max-w-[120px]" title={primaryLocation.name}>
                    {primaryLocation.name}
                </span>
                <span className="ml-1.5 opacity-70 border-l border-blue-200 dark:border-blue-700 pl-1.5 font-bold">
                    {primaryLocation.quantity}
                </span>
            </div>

            {/* "+ X More" Indicator with Tooltip */}
            {hasMore && (
                <div className="relative group">
                    <span className="text-[10px] font-semibold text-gray-500 cursor-help hover:text-gray-800 dark:hover:text-gray-200 transition-colors border-b border-dotted border-gray-400">
                        +{otherLocations.length} más
                    </span>

                    {/* Tooltip */}
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover:block w-48 z-50">
                        <div className="bg-gray-900 text-white text-xs rounded-lg py-2 px-3 shadow-xl relative">
                            {/* Triangle Arrow */}
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900"></div>

                            {/* List Content */}
                            <div className="flex flex-col gap-1 max-h-32 overflow-y-auto custom-scrollbar">
                                <span className="font-bold text-gray-400 text-[10px] uppercase mb-1 border-b border-gray-700 pb-1">
                                    Otras Ubicaciones
                                </span>
                                {otherLocations.map((loc, idx) => (
                                    <div key={idx} className="flex justify-between items-center">
                                        <span className="truncate max-w-[100px] text-gray-200" title={loc.name}>
                                            {loc.name}
                                        </span>
                                        <span className="font-mono font-bold text-blue-300">
                                            {loc.quantity}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LocationCell;
