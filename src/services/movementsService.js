import { db } from './firebase';
import { collection, addDoc, doc, Timestamp, query, where, orderBy, limit, getDocs } from 'firebase/firestore';

const COLLECTION_NAME = 'movements';

/**
 * Adds a movement entry to the database.
 * @param {Object} movementData - The data for the movement.
 * @param {Object} [batch] - Optional Firestore write batch.
 */
export const addMovement = async (movementData, batch = null) => {
    const data = {
        ...movementData,
        timestamp: Timestamp.now()
    };

    if (batch) {
        const newDocRef = doc(collection(db, COLLECTION_NAME));
        batch.set(newDocRef, data);
        return newDocRef;
    } else {
        return await addDoc(collection(db, COLLECTION_NAME), data);
    }
};


/**
 * Fetches the latest stock movements for a specific variant.
 * @param {string} variantId - The ID of the variant.
 * @param {number} limitCount - Number of records to fetch (default: 5).
 * @returns {Promise<Array>} List of movement objects.
 */
export const getMovementsByVariantId = async (variantId, limitCount = 5) => {
    try {
        console.log("--- DEBUG START: getMovementsByVariantId ---");

        // 1. DEBUG PROBE: Fetch 1 random document to verify field names
        try {
            const probeQ = query(collection(db, COLLECTION_NAME), limit(1));
            const probeSnap = await getDocs(probeQ);
            if (!probeSnap.empty) {
                console.log("SCHEMA CHECK - First movement found:", probeSnap.docs[0].data());
            } else {
                console.log("SCHEMA CHECK - No movements collection found or empty.");
            }
        } catch (err) {
            console.error("SCHEMA CHECK FAILED:", err);
        }

        // 2. ACTUAL QUERY: Single WHERE clause, no sorting/limits on server
        console.log(`Querying movements where variantId == ${variantId}`);
        const q = query(
            collection(db, COLLECTION_NAME),
            where('variantId', '==', variantId)
        );

        const snapshot = await getDocs(q);
        const movements = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        console.log(`Movimientos encontrados (Raw count): ${movements.length}`);
        if (movements.length > 0) {
            console.log("Sample movement (Raw):", movements[0]);
        }

        // 3. JS Client-side Sort (Newest first)
        movements.sort((a, b) => {
            const timeA = a.timestamp?.seconds || 0;
            const timeB = b.timestamp?.seconds || 0;
            return timeB - timeA;
        });

        const result = movements.slice(0, limitCount);
        console.log("--- DEBUG END ---");
        return result;

    } catch (error) {
        console.error("Error fetching movements for variant:", error);
        return [];
    }
};

/**
 * Calculates the real-time stock for a variant/product based on its entire movement history.
 * @param {string} variantCode - The ID of the variant (or product ID if no variant).
 * @returns {Promise<Object>} The stock map.
 */
export const getRealTimeStock = async (variantCode) => {
    try {
        // Query ALL movements for this item (no limit)
        const q = query(
            collection(db, COLLECTION_NAME),
            where('variantId', '==', variantCode)
        );

        const snapshot = await getDocs(q);
        const movements = snapshot.docs.map(doc => doc.data());

        // Initialize Structure
        const stockMap = {
            almacen1: { total: 0, locations: {} },
            almacen2: { total: 0, locations: {} }
        };

        const ensureWh = (whId) => {
            if (!stockMap[whId]) stockMap[whId] = { total: 0, locations: {} };
        };

        movements.forEach(mov => {
            const qty = Number(mov.quantity) || 0;
            const type = mov.type;

            const update = (whId, locName, delta) => {
                if (!whId) return;
                ensureWh(whId);
                stockMap[whId].total += delta;
                const safeLoc = locName || 'Sin Ubicar';
                stockMap[whId].locations[safeLoc] = (stockMap[whId].locations[safeLoc] || 0) + delta;
            };

            if (type === 'in' || type === 'adjustment_in') {
                update(mov.warehouseId, mov.locationName, qty);
            }
            else if (type === 'out' || type === 'adjustment_out') {
                update(mov.warehouseId, mov.locationName, -qty);
            }
            else if (type === 'transfer') {
                update(mov.sourceWarehouse, mov.sourceLocationName, -qty);
                update(mov.targetWarehouse, mov.targetLocationName, qty);
            }
        });

        // console.log("Calculated Real-Time Stock:", stockMap);
        return stockMap;

    } catch (error) {
        console.error("Error calculating real-time stock:", error);
        return null;
    }
};
