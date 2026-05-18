import { db } from './firebase';
import { collection, addDoc, query, orderBy, getDocs, Timestamp, where, limit } from 'firebase/firestore';

// We now primarily use 'movements', but we keep 'history' for legacy reads if needed.
const MOVEMENTS_COLLECTION = 'movements';
const LEGACY_HISTORY_COLLECTION = 'history';

/**
 * Adds a history entry. Now redirects to 'movements' collection to unify data.
 */
export const addHistoryEntry = async (entryData) => {
    // entryData: { type, productId, quantity, userId, reason, warehouseId, sourceWarehouse, targetWarehouse }
    const data = {
        ...entryData,
        timestamp: Timestamp.now()
    };
    return await addDoc(collection(db, MOVEMENTS_COLLECTION), data);
};

/**
 * Fetches history from BOTH 'movements' (new) and 'history' (legacy) collections.
 * Merges and sorts them by date descending.
 */
export const getHistory = async () => {
    try {
        // 1. Fetch NEW movements
        const qMovements = query(collection(db, MOVEMENTS_COLLECTION), orderBy('timestamp', 'desc'));
        const snapMovements = await getDocs(qMovements);
        const movementsData = snapMovements.docs.map(doc => ({ id: doc.id, ...doc.data(), _source: 'movements' }));

        // 2. Fetch OLD history (Legacy)
        // Optimization: Maybe limit legacy if dataset is huge? For now, fetch all as per request to see everything.
        const qHistory = query(collection(db, LEGACY_HISTORY_COLLECTION), orderBy('timestamp', 'desc'));
        const snapHistory = await getDocs(qHistory);
        const historyData = snapHistory.docs.map(doc => ({ id: doc.id, ...doc.data(), _source: 'history' }));

        // 3. Merge
        const allData = [...movementsData, ...historyData];

        // 4. Sort Combined Data (Newest First)
        allData.sort((a, b) => {
            const timeA = a.timestamp?.seconds || 0;
            const timeB = b.timestamp?.seconds || 0;
            return timeB - timeA;
        });

        return allData;

    } catch (error) {
        console.error("Error fetching combined history:", error);
        return [];
    }
};

/**
 * Fetch history by item (variant or product). Updated to look in both collections or just movements?
 * For consistency, we should probably look in 'movements' primarily, as that's where new stuff is.
 * If we need legacy per-item history, we'd need to query both too.
 * Assuming user wants to see EVERYTHING for a product, we'll query both.
 */
export const getHistoryByItem = async (itemId, isVariant = false, limitCount = 5) => {
    try {
        // Helper to query a generic collection
        const fetchFromCollection = async (collectionName) => {
            const q = query(
                collection(db, collectionName),
                where(isVariant ? 'variantId' : 'productId', '==', itemId),
                orderBy('timestamp', 'desc'),
                limit(limitCount)
            );
            const snap = await getDocs(q);
            return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        };

        // Parallel fetch
        const [movements, legacy] = await Promise.all([
            fetchFromCollection(MOVEMENTS_COLLECTION),
            fetchFromCollection(LEGACY_HISTORY_COLLECTION)
        ]);

        // Merge and sort
        const combined = [...movements, ...legacy].sort((a, b) => {
            const timeA = a.timestamp?.seconds || 0;
            const timeB = b.timestamp?.seconds || 0;
            return timeB - timeA;
        });

        // Slice to limit
        return combined.slice(0, limitCount);

    } catch (e) {
        console.error("Error fetching history for item:", e);
        return [];
    }
};
