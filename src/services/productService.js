import { db } from './firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, getDocs, getDoc, query, where, writeBatch, onSnapshot } from 'firebase/firestore';
import Papa from 'papaparse';

const COLLECTION_NAME = 'products';

export const getAllProducts = async () => {
    // 1. Fetch Products
    const productsSnapshot = await getDocs(collection(db, COLLECTION_NAME));
    const productsMap = {};
    productsSnapshot.docs.forEach(docSnap => {
        productsMap[docSnap.id] = { id: docSnap.id, ...docSnap.data(), variants: [] };
    });

    // 2. Fetch All Variants
    // Optimization: In a real app with thousands of products, we would query by productId or use a Collection Group query carefully.
    // Given the context of "17 products", fetching all variants is safe and fast.
    const variantsSnapshot = await getDocs(collection(db, 'product_variants'));

    variantsSnapshot.docs.forEach(variantSnap => {
        const variantData = variantSnap.data();
        const productId = variantData.productId;

        if (productsMap[productId]) {
            productsMap[productId].variants.push({ id: variantSnap.id, ...variantData });
        }
    });

    // 3. Process and Return
    return Object.values(productsMap).map(product => {
        // Calculate total stock from variants
        let totalStock = 0;
        let aggregatedStock = { almacen1: 0, almacen2: 0 };

        // Sum stock from all variants
        if (product.variants && product.variants.length > 0) {
            product.variants.forEach(variant => {
                const stock = variant.stock || { almacen1: 0, almacen2: 0 };

                aggregatedStock.almacen1 += (stock.almacen1 || 0);
                aggregatedStock.almacen2 += (stock.almacen2 || 0);

                totalStock += (stock.almacen1 || 0) + (stock.almacen2 || 0);
            });
        } else {
            // Fallback for non-migrated
            const stock = product.stock || { almacen1: 0, almacen2: 0 };
            aggregatedStock = { ...stock };
            totalStock = (stock.almacen1 || 0) + (stock.almacen2 || 0);
        }


        return {
            ...product,
            quantity: totalStock, // Aggregated quantity for table sort/display
            stock: aggregatedStock, // Aggregated breakdown for simple views
            base_unit: product.base_unit || 'unit'
        };
    });
};



// --- REAL-TIME SUBSCRIPTION ---
export const subscribeToProducts = (onUpdate) => {
    let productsMap = {};
    let variantsMap = {}; // { [productId]: [variants] }
    let initialized = { products: false, variants: false };

    // Helper to merge and notify
    const mergeAndNotify = () => {
        if (!initialized.products || !initialized.variants) return;

        const merged = Object.values(productsMap).map(product => {
            // Attach variants specific to this product
            const productVariants = variantsMap[product.id] || [];

            // Re-use aggregation logic from getAllProducts
            let totalStock = 0;
            let aggregatedStock = { almacen1: 0, almacen2: 0 };

            if (productVariants.length > 0) {
                productVariants.forEach(variant => {
                    const stock = variant.stock || { almacen1: 0, almacen2: 0 };
                    aggregatedStock.almacen1 += (stock.almacen1 || 0);
                    aggregatedStock.almacen2 += (stock.almacen2 || 0);
                    totalStock += (stock.almacen1 || 0) + (stock.almacen2 || 0);
                });
            } else {
                const stock = product.stock || { almacen1: 0, almacen2: 0 };
                aggregatedStock = { ...stock };
                totalStock = (stock.almacen1 || 0) + (stock.almacen2 || 0);
            }


            return {
                ...product,
                variants: productVariants,
                quantity: totalStock,
                stock: aggregatedStock,
                base_unit: product.base_unit || 'unit'
            };
        });

        onUpdate(merged);
    };

    const unsubProducts = onSnapshot(collection(db, COLLECTION_NAME), (snap) => {
        const newMap = {};
        snap.forEach(docSnap => {
            newMap[docSnap.id] = { id: docSnap.id, ...docSnap.data() };
        });
        productsMap = newMap;
        initialized.products = true;
        mergeAndNotify();
    }, (error) => console.error("Error subscribing to products:", error));

    const unsubVariants = onSnapshot(collection(db, 'product_variants'), (snap) => {
        const newVariantsByProduct = {};
        snap.forEach(docSnap => {
            const vData = docSnap.data();
            const pid = vData.productId;
            if (pid) {
                if (!newVariantsByProduct[pid]) newVariantsByProduct[pid] = [];
                newVariantsByProduct[pid].push({ id: docSnap.id, ...vData });
            }
        });
        variantsMap = newVariantsByProduct;
        initialized.variants = true;
        mergeAndNotify();
    }, (error) => console.error("Error subscribing to variants:", error));

    return () => {
        unsubProducts();
        unsubVariants();
    };
};

export const getProductById = async (id) => {
    const docRef = doc(db, COLLECTION_NAME, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        const data = docSnap.data();

        // Fetch Variants
        const variantsQuery = query(collection(db, 'product_variants'), where('productId', '==', id));
        const variantsSnap = await getDocs(variantsQuery);
        const variants = variantsSnap.docs.map(v => ({ id: v.id, ...v.data() }));

        // Calculate total stock (fallback to variants sum if variants exist, else legacy stock)
        let totalStock = 0;
        if (variants.length > 0) {
            totalStock = variants.reduce((sum, v) => sum + (v.stock?.almacen1 || 0) + (v.stock?.almacen2 || 0), 0);
        } else {
            totalStock = (data.stock?.almacen1 || 0) + (data.stock?.almacen2 || 0);
        }

        return { id: docSnap.id, ...data, variants, quantity: totalStock };
    } else {
        return null;
    }
};

export const addProduct = async (productData) => {
    // Ensure stock object exists
    const data = {
        ...productData,
        stock: productData.stock || { almacen1: 0, almacen2: 0 },
        created_at: new Date().toISOString()
    };
    const docRef = await addDoc(collection(db, COLLECTION_NAME), data);
    return { id: docRef.id, ...data };
};

export const updateProduct = async (id, updateData) => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, updateData);
    return { id, ...updateData };
};

export const deleteProduct = async (id) => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    return id;
};

// --- NEW FUNCTION: Create Product + Variants Logic ---
export const createProductWithVariants = async (productData, variantsList) => {
    const batch = writeBatch(db);

    // 1. Create Parent Product
    const newProductRef = doc(collection(db, COLLECTION_NAME));
    const productId = newProductRef.id;

    const productPayload = {
        ...productData,
        has_variants: variantsList && variantsList.length > 0,
        created_at: new Date().toISOString()
    };
    // Ensure base_unit is set
    productPayload.base_unit = productPayload.base_unit || 'unit';

    batch.set(newProductRef, productPayload);

    // 2. Create Variants
    variantsList.forEach(variant => {
        const newVariantRef = doc(collection(db, 'product_variants'));

        // Ensure stock is a valid object with 3 warehouses
        const stockObj = variant.stock || { almacen1: 0, almacen2: 0 };
        // Fallback for legacy 'stock_initial' - defaults to almacen1 now
        if (typeof variant.stock_initial !== 'undefined' && !variant.stock) {
            stockObj.almacen1 = parseInt(variant.stock_initial);
        }

        const variantPayload = {
            productId: productId, // Link to parent product
            stock: stockObj,
            locations: variant.locations || [], // Ensure locations are saved
            sku: variant.sku || '',
            name: variant.name || '',
            price: variant.price || 0,
            min_stock: variant.min_stock || 0,
            created_at: new Date().toISOString()
        };
        batch.set(newVariantRef, variantPayload);
    });

    await batch.commit();
    return { id: productId, ...productPayload };
};

export const updateProductWithVariants = async (productId, productData, variantsList) => {
    const batch = writeBatch(db);

    // 1. Update Parent
    const productRef = doc(db, COLLECTION_NAME, productId);

    // Ensure has_variants is TRUE if we are saving variants
    const hasVariants = variantsList && variantsList.length > 0;

    // Use batch for atomicity instead of direct updateDoc
    batch.update(productRef, {
        ...productData,
        has_variants: hasVariants
    });

    // 2. Handle Variants
    // Fetch existing logic
    const q = query(collection(db, 'product_variants'), where('productId', '==', productId));
    const snap = await getDocs(q);
    const existingIds = snap.docs.map(d => d.id);

    variantsList.forEach(variant => {
        if (variant.id && existingIds.includes(variant.id)) {
            // Update
            const vRef = doc(db, 'product_variants', variant.id);
            const { id, ...vData } = variant; // exclude ID from data
            batch.update(vRef, vData);
        } else {
            // Create
            // Create
            const newVRef = doc(collection(db, 'product_variants'));
            // Strip ID explicitly if it exists (e.g. temp IDs)
            const { id, ...variantWithoutId } = variant;
            const vData = {
                productId: productId,
                ...variantWithoutId
            };
            batch.set(newVRef, vData);
        }
    });

    // Delete removed variants
    const incomingIds = variantsList.map(v => v.id).filter(id => id);
    const toDeleteIds = existingIds.filter(id => !incomingIds.includes(id));

    toDeleteIds.forEach(id => {
        const dRef = doc(db, 'product_variants', id);
        batch.delete(dRef);
    });

    await batch.commit();
    return { id: productId };
};

export const updateVariant = async (variantId, updateData) => {
    const docRef = doc(db, 'product_variants', variantId);
    await updateDoc(docRef, updateData);
    return { id: variantId, ...updateData };
};

// --- NEW FUNCTION: Get Unique Locations ---
export const getAllUniqueLocations = async () => {
    // This is inefficient on large scale but fine for MVP
    // We need to fetch all products and variants and extract unique location names from their 'locations' array
    const productsSnap = await getDocs(collection(db, COLLECTION_NAME));
    const variantsSnap = await getDocs(collection(db, 'product_variants'));

    const locationsSet = new Set();

    const processLocations = (docData) => {
        if (docData.locations && Array.isArray(docData.locations)) {
            docData.locations.forEach(loc => {
                if (loc.name) locationsSet.add(loc.name);
            });
        }
    };

    productsSnap.docs.forEach(d => processLocations(d.data()));
    variantsSnap.docs.forEach(d => processLocations(d.data()));

    return Array.from(locationsSet).sort();
};

export const getVariantsForSelector = async () => {
    console.log("--- START getVariantsForSelector ---");

    // 1. Get all products (parents)
    const productsSnap = await getDocs(collection(db, COLLECTION_NAME));
    const productsMap = {};
    productsSnap.docs.forEach(d => {
        productsMap[d.id] = { id: d.id, ...d.data() };
    });
    console.log(`Total Products fetched: ${productsSnap.size}`);

    // 2. Get all variants
    const variantsSnap = await getDocs(collection(db, 'product_variants'));
    console.log(`Total Variants fetched: ${variantsSnap.size}`);

    // Identify which products are parents (have variants)
    const parentProductIds = new Set();
    const selectorItems = [];

    // 3. Process Variants FIRST
    variantsSnap.docs.forEach(vSnap => {
        const vData = vSnap.data();
        // Robust ID comparison: Ensure we look up by string key
        const parentId = String(vData.productId);
        const parent = productsMap[parentId];

        if (parent) {
            parentProductIds.add(parent.id); // Mark this product as a parent

            console.log(`> Variant Match: ${vData.name} -> Parent: ${parent.name} (ID: ${parent.id})`);

            selectorItems.push({
                id: vSnap.id,
                variant_id: vSnap.id,
                product_id: parent.id,
                full_name: `${parent.name} - ${vData.name || 'Sin Variante'}`.trim(),
                name: parent.name,
                variant_name: vData.name,
                sku: vData.sku || parent.sku || 'SIN-SKU',
                stock: vData.stock || { almacen1: 0, almacen2: 0 },
                locations: vData.locations || [], // Inject locations
                type: parent.product_type || 'rental',
                base_unit: parent.base_unit || 'unit'
            });
        } else {
            console.warn(`! Orphan Variant: ${vData.name} (ID: ${vSnap.id}) - ParentID from variant: ${vData.productId} not found in products.`);
        }
    });

    // 4. Process Products (only those that are NOT parents)
    Object.values(productsMap).forEach(p => {
        // Robust ID check
        if (!parentProductIds.has(p.id)) {
            // It's a simple product (no variants found)
            selectorItems.push({
                id: p.id,
                variant_id: null,
                product_id: p.id,
                full_name: p.name,
                name: p.name,
                variant_name: null,
                sku: p.sku || 'SIN-SKU',
                sku: p.sku || 'SIN-SKU',
                stock: p.stock || { almacen1: 0, almacen2: 0 },
                locations: p.locations || [], // Inject locations
                type: p.product_type || 'rental',
                base_unit: p.base_unit || 'unit'
            });
        } else {
            console.log(`Skipping Parent Product: ${p.name} (ID: ${p.id}) because it has variants.`);
        }
    });

    console.log(`Final Selector Items Count: ${selectorItems.length}`);
    console.log("--- END getVariantsForSelector ---");
    return selectorItems;
};


// --- BULK IMPORT/EXPORT LOGIC ---

export const transformProductsToCSV = (products) => {
    const rows = [];

    products.forEach(product => {
        const hasVariants = product.variants && product.variants.length > 0;

        if (hasVariants) {
            product.variants.forEach(variant => {
                // Find locations for each warehouse
                const locA1 = variant.locations?.find(l => l.warehouse === 'almacen1');
                const locA2 = variant.locations?.find(l => l.warehouse === 'almacen2');

                rows.push({
                    product_id: product.id,
                    variant_id: variant.id,
                    product_name: product.name || '',
                    variant_name: variant.name || '',
                    sku: variant.sku || product.sku || '',
                    price: product.price || 0,
                    // Stock & Location A1
                    stock_a1: variant.stock?.almacen1 || 0,
                    location_a1: locA1 ? locA1.name : '',
                    // Stock & Location A2
                    stock_a2: variant.stock?.almacen2 || 0,
                    location_a2: locA2 ? locA2.name : '',

                    product_type: product.product_type || 'rental'
                });
            });
        } else {
            // Simple Product (Treat as single variant row or master row)
            // Use product stock and locations
            const locA1 = product.locations?.find(l => l.warehouse === 'almacen1');
            const locA2 = product.locations?.find(l => l.warehouse === 'almacen2');

            rows.push({
                product_id: product.id,
                variant_id: '',
                product_name: product.name || '',
                variant_name: '', // No variant name
                sku: product.sku || '',
                price: product.price || 0,
                // Stock & Location A1
                stock_a1: product.stock?.almacen1 || 0,
                location_a1: locA1 ? locA1.name : '',
                // Stock & Location A2
                stock_a2: product.stock?.almacen2 || 0,
                location_a2: locA2 ? locA2.name : '',

                product_type: product.product_type || 'rental'
            });
        }
    });

    return rows;
};

export const bulkImportProducts = async (file) => {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: async (results) => {
                try {
                    const rows = results.data;
                    if (!rows || rows.length === 0) {
                        return resolve({ created: 0, updated: 0 });
                    }

                    // 1. Group by product_id to handle parent updates once and batch variants
                    // Map<productId, Array<Row>>
                    const groups = {};
                    const newProducts = []; // Rows that don't have product_id (NEW Creation scenario unlikely via this complex CSV but handling it)

                    rows.forEach(row => {
                        const pid = row.product_id ? row.product_id.trim() : null;
                        if (pid) {
                            if (!groups[pid]) groups[pid] = [];
                            groups[pid].push(row);
                        } else {
                            // If no product_id, we can't really link to master structure easily without name matching.
                            // For this "Expert" mode, we assume product_id IS PRESENT for updates.
                            // If simpler import is needed, fallback logic would look here.
                            // For now, skip or log.
                            console.warn("Skipping row without product_id:", row);
                        }
                    });

                    // 2. Process Batches
                    // Firestore limit: 500 ops per batch.
                    // Each group might trigger 1 parent update + N variant upserts.
                    // Let's process comfortably in chunks of operations.

                    const groupKeys = Object.keys(groups);
                    let opsCount = 0;
                    let batch = writeBatch(db);
                    let createdCount = 0;
                    let updatedCount = 0;

                    const commitBatch = async () => {
                        if (opsCount > 0) {
                            await batch.commit();
                            batch = writeBatch(db);
                            opsCount = 0;
                        }
                    };

                    for (const pid of groupKeys) {
                        const productRows = groups[pid];
                        if (productRows.length === 0) continue;

                        // Use the first row to update parent-level generic info if needed
                        const masterRow = productRows[0];
                        const productRef = doc(db, COLLECTION_NAME, pid);

                        // Update Parent
                        // Only update generic fields if present and valid
                        const parentUpdate = {};
                        if (masterRow.product_name) parentUpdate.name = masterRow.product_name;
                        if (masterRow.price) parentUpdate.price = parseFloat(masterRow.price) || 0;
                        // Don't update parent stock directly, it's aggregated from variants.

                        batch.update(productRef, parentUpdate);
                        opsCount++;
                        updatedCount++; // Count parent as 1 update

                        // Process Variants
                        for (const row of productRows) {
                            const variantId = row.variant_id ? row.variant_id.trim() : null;

                            // Construct Data
                            const stockA1 = parseInt(row.stock_a1) || 0;
                            const stockA2 = parseInt(row.stock_a2) || 0;

                            const locations = [];
                            if (row.location_a1) locations.push({ warehouse: 'almacen1', name: row.location_a1, quantity: stockA1 });
                            if (row.location_a2) locations.push({ warehouse: 'almacen2', name: row.location_a2, quantity: stockA2 });

                            const variantData = {
                                name: row.variant_name || row.product_name || 'Variante', // Fallback
                                sku: row.sku || '',
                                stock: {
                                    almacen1: stockA1,
                                    almacen2: stockA2
                                },
                                locations: locations
                            };

                            // Upsert Variant
                            if (variantId) {
                                const vRef = doc(db, 'product_variants', variantId);
                                batch.update(vRef, variantData);
                                opsCount++;
                            } else {
                                // Create new variant for this product
                                const newVRef = doc(collection(db, 'product_variants'));
                                batch.set(newVRef, {
                                    productId: pid,
                                    ...variantData,
                                    created_at: new Date().toISOString()
                                });
                                opsCount++;
                                // Also need to set has_variants = true on parent if not already?
                                // The batch.update on parent above handles basic data, we might assume has_variants is handled by creation flow
                                // But to be safe, valid import could enforce it.
                                batch.update(productRef, { has_variants: true });
                                opsCount++;
                            }
                        }

                        if (opsCount >= 400) {
                            await commitBatch();
                        }
                    }

                    await commitBatch();
                    resolve({ created: createdCount, updated: updatedCount });

                } catch (error) {
                    console.error("Bulk Import Error:", error);
                    reject(error);
                }
            },
            error: (error) => reject(error)
        });
    });
};



// --- LOCATION SAFETY CHECK ---
export const checkLocationHasStock = async (warehouseId, locationName) => {
    // This scans all products. 
    // Optimization: If dataset grows, we need a Collection Group Query on 'locations' if we structure it that way,
    // OR maintain a counter on the location document itself.
    // For now: Client-side scan of products/variants.

    const productsSnap = await getDocs(collection(db, COLLECTION_NAME));
    const variantsSnap = await getDocs(collection(db, 'product_variants'));

    let hasStock = false;
    let itemsFound = [];

    const checkLocations = (item, type) => {
        if (item.locations) {
            item.locations.forEach(loc => {
                if (loc.warehouse === warehouseId && loc.name === locationName && Number(loc.quantity) > 0) {
                    hasStock = true;
                    itemsFound.push(`${item.name} (${type}) - Cant: ${loc.quantity}`);
                }
            });
        }
    };

    productsSnap.docs.forEach(d => checkLocations({ ...d.data(), name: d.data().name || 'Producto' }, 'Producto'));
    variantsSnap.docs.forEach(d => checkLocations({ ...d.data(), name: d.data().name || 'Variante' }, 'Variante'));

    return { hasStock, itemsFound };
};

// --- ID REPAIR TOOL ---
export const repairProductIds = async () => {
    console.log("--- STARTING ID REPAIR ---");
    const batch = writeBatch(db);
    let count = 0;
    let scanned = 0;

    // 1. Scan Variants (Most common issue)
    const variantsSnap = await getDocs(collection(db, 'product_variants'));
    scanned = variantsSnap.size;

    variantsSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        // Check if the stored 'id' field inside the data is corrupt (starts with temp_)
        // The ACTUAL document ID (docSnap.id) is always correct in Firestore.
        // We just need to make sure the data field matches it.
        if (data.id && String(data.id).startsWith('temp_')) {
            const ref = doc(db, 'product_variants', docSnap.id);
            // Overwrite the 'id' field with the real document ID
            batch.update(ref, { id: docSnap.id });
            count++;
            console.log(`Repaired Variant: ${data.name} (Old: ${data.id} -> New: ${docSnap.id})`);
        }
    });

    if (count > 0) {
        await batch.commit();
    }

    console.log(`--- REPAIR COMPLETE. Updates: ${count} / Scanned: ${scanned} ---`);
    return count;
};

// --- EXCEL EXPORT HELPERS ---
export const exportStockForExcel = async () => {
    // 1. Re-use getAllProducts to get the aggregated view
    // This is efficient enough for now and ensures consistency with other views
    const products = await getAllProducts();

    // 2. Arrays para las diferentes hojas
    const rowsGlobal = [];
    const rowsUbicacion = [];

    products.forEach(p => {
        if (p.variants && p.variants.length > 0) {
            p.variants.forEach(v => {
                const s1 = v.stock?.almacen1 || 0;
                const s2 = v.stock?.almacen2 || 0;
                const total = s1 + s2;
                const pName = `${p.name} - ${v.name}`;

                rowsGlobal.push({
                    'Nombre del Producto': pName,
                    'Stock Almacén 1': s1,
                    'Stock Almacén 2': s2,
                    'Stock Total': total
                });

                if (v.locations && Array.isArray(v.locations)) {
                    v.locations.forEach(loc => {
                        const qty = Number(loc.quantity);
                        if (qty > 0) {
                            rowsUbicacion.push({
                                'Ubicación': loc.name || 'Sin Ubicación',
                                'Producto': pName,
                                'Almacén': loc.warehouse === 'almacen1' ? 'Almacén 1' : loc.warehouse === 'almacen2' ? 'Almacén 2' : loc.warehouse,
                                'Cantidad': qty
                            });
                        }
                    });
                }

                const assignA1 = (v.locations || []).filter(l => l.warehouse === 'almacen1').reduce((sum, l) => sum + Number(l.quantity), 0);
                const assignA2 = (v.locations || []).filter(l => l.warehouse === 'almacen2').reduce((sum, l) => sum + Number(l.quantity), 0);

                const unassignedA1 = s1 - assignA1;
                const unassignedA2 = s2 - assignA2;

                if (unassignedA1 > 0) {
                    rowsUbicacion.push({
                        'Ubicación': 'Sin Ubicación',
                        'Producto': pName,
                        'Almacén': 'Almacén 1',
                        'Cantidad': unassignedA1
                    });
                }
                if (unassignedA2 > 0) {
                    rowsUbicacion.push({
                        'Ubicación': 'Sin Ubicación',
                        'Producto': pName,
                        'Almacén': 'Almacén 2',
                        'Cantidad': unassignedA2
                    });
                }
            });
        } else {
            const s1 = p.stock?.almacen1 || 0;
            const s2 = p.stock?.almacen2 || 0;
            const pName = p.name;

            rowsGlobal.push({
                'Nombre del Producto': pName,
                'Stock Almacén 1': s1,
                'Stock Almacén 2': s2,
                'Stock Total': p.quantity
            });

            if (p.locations && Array.isArray(p.locations)) {
                p.locations.forEach(loc => {
                    const qty = Number(loc.quantity);
                    if (qty > 0) {
                        rowsUbicacion.push({
                            'Ubicación': loc.name || 'Sin Ubicación',
                            'Producto': pName,
                            'Almacén': loc.warehouse === 'almacen1' ? 'Almacén 1' : loc.warehouse === 'almacen2' ? 'Almacén 2' : loc.warehouse,
                            'Cantidad': qty
                        });
                    }
                });
            }

            const assignA1 = (p.locations || []).filter(l => l.warehouse === 'almacen1').reduce((sum, l) => sum + Number(l.quantity), 0);
            const assignA2 = (p.locations || []).filter(l => l.warehouse === 'almacen2').reduce((sum, l) => sum + Number(l.quantity), 0);

            const unassignedA1 = s1 - assignA1;
            const unassignedA2 = s2 - assignA2;

            if (unassignedA1 > 0) {
                rowsUbicacion.push({
                    'Ubicación': 'Sin Ubicación',
                    'Producto': pName,
                    'Almacén': 'Almacén 1',
                    'Cantidad': unassignedA1
                });
            }
            if (unassignedA2 > 0) {
                rowsUbicacion.push({
                    'Ubicación': 'Sin Ubicación',
                    'Producto': pName,
                    'Almacén': 'Almacén 2',
                    'Cantidad': unassignedA2
                });
            }
        }
    });

    // 3. Ordenar
    rowsGlobal.sort((a, b) => a['Nombre del Producto'].localeCompare(b['Nombre del Producto']));
    rowsUbicacion.sort((a, b) => a['Ubicación'].localeCompare(b['Ubicación']));

    // 4. Hoja 3: Sin Ubicar
    const rowsSinUbicar = rowsUbicacion
        .filter(r => r['Ubicación'] === 'Sin Ubicación' || !r['Ubicación'])
        .map(r => ({
            'Producto': r['Producto'],
            'Almacén': r['Almacén'],
            'Cantidad': r['Cantidad']
        }));

    return {
        resumenGlobal: rowsGlobal,
        detalleUbicacion: rowsUbicacion,
        sinUbicar: rowsSinUbicar
    };
};
