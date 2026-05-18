
/**
 * Formats a stock quantity based on the base unit.
 * 
 * @param {number} quantity - The quantity to format.
 * @param {string} baseUnit - The base unit of the product ('unit' or 'gram').
 * @returns {string} The formatted string.
 */
export const formatStock = (quantity, baseUnit = 'unit') => {
    // Handle null/undefined/NaN gracefully
    const qty = Number(quantity);
    if (isNaN(qty)) return "0";

    const integerQty = Math.floor(qty);

    if (baseUnit === 'gram') {
        // As requested: treat the raw value as Kilos directly, without division
        return `${integerQty} kg`;
    }

    // Default: unit
    return integerQty.toString();
};
