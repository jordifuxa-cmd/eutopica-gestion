import { db } from './firebase';
import { runTransaction, doc, collection, addDoc, Timestamp } from 'firebase/firestore';
import { addMovement } from './movementsService';

const VARIANTS_COLLECTION = 'product_variants';

/**
 * Adjusts the stock of a specific variant in a specific warehouse.
 * @param {string} variantId - The ID of the product variant.
 * @param {string} warehouseId - The warehouse ID (almacen0, almacen1, almacen2).
 * @param {number} newQuantity - The new absolute quantity for the warehouse.
 * @param {string} reason - Reason for adjustment.
 * @param {string} userId - User performing the action.
 */
export const adjustStock = async (variantId, warehouseId, newQuantity, reason, userId) => {
    if (!['almacen1', 'almacen2'].includes(warehouseId)) {
        throw new Error("Invalid Warehouse ID");
    }

    try {
        await runTransaction(db, async (transaction) => {
            const variantRef = doc(db, VARIANTS_COLLECTION, variantId);
            const variantDoc = await transaction.get(variantRef);

            if (!variantDoc.exists()) {
                throw new Error("Variant not found");
            }

            const data = variantDoc.data();
            const currentStock = data.stock || { almacen1: 0, almacen2: 0 };
            const oldQuantity = currentStock[warehouseId] || 0;
            const difference = newQuantity - oldQuantity;

            if (difference === 0) return; // No change

            // Update Stock Object
            const updatedStock = {
                ...currentStock,
                [warehouseId]: newQuantity
            };

            transaction.update(variantRef, { stock: updatedStock });

            // Log Movement (We can't use addMovement with transaction object easily unless we refactor it 
            // or just add it separately after. For strict consistency, we should do it inside.
            // But movementsService uses addDoc/setDoc. Let's do a manual add in transaction.)

            const movementRef = doc(collection(db, 'movements'));
            transaction.set(movementRef, {
                variantId,
                productId: data.productId, // Need to know parent? Useful for filtering
                warehouseId,
                type: difference > 0 ? 'adjustment_in' : 'adjustment_out',
                quantity: Math.abs(difference),
                previousStock: oldQuantity,
                newStock: newQuantity,
                reason,
                userId,
                timestamp: Timestamp.now()
            });
        });
    } catch (error) {
        console.error("Error adjusting stock:", error);
        throw error;
    }
};

/**
 * Transfers stock from one warehouse to another.
 * @param {string} variantId 
 * @param {string} fromWarehouse 
 * @param {string} toWarehouse 
 * @param {number} quantity 
 * @param {string} reason 
 * @param {string} userId 
 */
export const transferStock = async (variantId, fromWarehouse, toWarehouse, quantity, reason, userId) => {
    if (fromWarehouse === toWarehouse) throw new Error("Cannot transfer to same warehouse");
    if (quantity <= 0) throw new Error("Quantity must be positive");

    try {
        await runTransaction(db, async (transaction) => {
            const variantRef = doc(db, VARIANTS_COLLECTION, variantId);
            const variantDoc = await transaction.get(variantRef);

            if (!variantDoc.exists()) throw new Error("Variant not found");

            const data = variantDoc.data();
            const currentStock = data.stock || { almacen1: 0, almacen2: 0 };

            const fromStock = currentStock[fromWarehouse] || 0;
            if (fromStock < quantity) {
                throw new Error(`Insufficient stock in ${fromWarehouse}`);
            }

            const updatedStock = {
                ...currentStock,
                [fromWarehouse]: fromStock - quantity,
                [toWarehouse]: (currentStock[toWarehouse] || 0) + quantity
            };

            transaction.update(variantRef, { stock: updatedStock });

            // Log Transfer Movement
            const movementRef = doc(collection(db, 'movements'));
            transaction.set(movementRef, {
                variantId,
                productId: data.productId,
                fromWarehouse,
                toWarehouse,
                type: 'transfer',
                quantity,
                reason,
                userId,
                timestamp: Timestamp.now()
            });
        });
    } catch (error) {
        console.error("Error transferring stock:", error);
        throw error;
    }
};
