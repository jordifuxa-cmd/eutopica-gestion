import { db } from './firebase';
import { collection, doc, getDocs, setDoc, query, where, addDoc, orderBy, deleteDoc, updateDoc } from 'firebase/firestore';

const COLLECTION_NAME = 'locations';

/**
 * Fetches all locations for a specific warehouse.
 * @param {string} warehouseId - 'almacen0', 'almacen1', etc.
 * @returns {Promise<Array>} List of location objects { id, name, warehouseId }
 */
export const getLocationsByWarehouse = async (warehouseId) => {
    try {
        const q = query(
            collection(db, COLLECTION_NAME),
            where('warehouseId', '==', warehouseId)
            // orderBy('name') // Requires index, use client side sort if error
        );
        const querySnapshot = await getDocs(q);
        const locations = [];
        querySnapshot.forEach((doc) => {
            locations.push({ id: doc.id, ...doc.data() });
        });
        // Client-side sort to avoid index requirement immediately
        return locations.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    } catch (error) {
        console.error(`Error fetching locations for ${warehouseId}:`, error);
        return [];
    }
};

/**
 * Adds a new location to the global list if it doesn't exist.
 * @param {string} warehouseId
 * @param {string} name 
 */
export const addLocation = async (warehouseId, name) => {
    if (!name || !warehouseId) return null;
    const trimmedName = name.trim();

    // Check availability (Mock unique check or real?)
    // Real check
    const q = query(
        collection(db, COLLECTION_NAME),
        where('warehouseId', '==', warehouseId),
        where('name', '==', trimmedName)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        // Already exists
        return { id: snap.docs[0].id, ...snap.docs[0].data() };
    }

    const docRef = await addDoc(collection(db, COLLECTION_NAME), {
        warehouseId,
        name: trimmedName,
        createdAt: new Date().toISOString()
    });
    return { id: docRef.id, warehouseId, name: trimmedName };
};


/**
 * Updates a location name
 */
export const updateLocation = async (id, newName) => {
    if (!newName) return;
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, { name: newName.trim() });
};

/**
 * Deletes a location (optional, for management)
 */
export const deleteLocation = async (id) => {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
};

/**
 * MIGRATION UTIL
 * Scans all products/variants, collects unique locations, and saves them to 'locations' collection.
 */
export const syncLocationsFromProducts = async () => {
    console.log("Starting Location Migration...");
    const uniqueLocs = new Set(); // Strings like "almacen0:Shelf A"

    // 1. Fetch all products
    const productsSnap = await getDocs(collection(db, 'products'));
    productsSnap.docs.forEach(d => {
        const data = d.data();
        if (data.locations) {
            data.locations.forEach(l => {
                if (l.name && l.warehouse && l.warehouse !== 'almacen0') {
                    uniqueLocs.add(`${l.warehouse}:::${l.name.trim()}`);
                }
            });
        }
    });

    // 2. Fetch all variants
    const variantsSnap = await getDocs(collection(db, 'product_variants'));
    variantsSnap.docs.forEach(d => {
        const data = d.data();
        if (data.locations) {
            data.locations.forEach(l => {
                if (l.name && l.warehouse && l.warehouse !== 'almacen0') {
                    uniqueLocs.add(`${l.warehouse}:::${l.name.trim()}`);
                }
            });
        }
    });

    console.log(`Found ${uniqueLocs.size} unique locations to sync.`);

    // 3. Save to DB
    const batchPromises = [];
    for (const item of uniqueLocs) {
        const [wh, name] = item.split(':::');
        batchPromises.push(addLocation(wh, name));
    }

    await Promise.all(batchPromises);
    console.log("Location Migration Complete.");
};
