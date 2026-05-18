/**
 * Normalizes text by converting to lowercase and removing diacritics (accents).
 * Useful for accent-insensitive search.
 * @param {string} text - The text to normalize.
 * @returns {string} - The normalized text.
 */
export const normalizeText = (text) => {
    if (!text) return '';
    return text.toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
};
