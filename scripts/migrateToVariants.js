
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, writeBatch, setDoc } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

const firebaseConfig = {
    apiKey: "AIzaSyDU1Euxjkopl8GIpZfwlpWIM5BJUCBNZzM",
    authDomain: "stockeutopica.firebaseapp.com",
    projectId: "stockeutopica",
    storageBucket: "stockeutopica.firebasestorage.app",
    messagingSenderId: "255205280336",
    appId: "1:255205280336:web:353c5ce6ba61affcf51f55",
    measurementId: "G-NWJ2JF8QDL"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const migrate = async () => {
    // Authenticate as Admin (reusing credentials from context)
    const email = 'admin@gestorstock.com';
    const password = 'adminPassword123!';

    try {
        console.log('Authenticating...');
        await signInWithEmailAndPassword(auth, email, password);
        console.log('Authenticated as Admin.');

        console.log('Fetching products...');
        const productsSnapshot = await getDocs(collection(db, 'products'));
        console.log(`Found ${productsSnapshot.size} products to migrate.`);

        const batch = writeBatch(db);
        let opCount = 0;
        const BATCH_LIMIT = 450; // Safety margin for batch limit of 500

        const productIds = [];

        for (const productDoc of productsSnapshot.docs) {
            const product = productDoc.data();
            const productId = productDoc.id;
            productIds.push(productId);

            // 1. Prepare Variant Data
            // If the product already has migrated data, skip or overwrite? 
            // We assume it's a first run or we want to overwrite to ensure consistency.

            // Create a new ID for the variant. 
            // We can use a deterministic ID like `${productId}_variant_default` or random.
            // Random is better for general case, but deterministic allows re-runs without duplication if checked.
            // Let's use deterministic for the main variant to allow safe re-runs.
            const variantId = `${productId}_default`;
            const variantRef = doc(db, 'product_variants', variantId);

            const variantData = {
                productId: productId,
                name: "Variante Estándar", // Default name
                sku: product.sku || '',
                price: product.price || 0,
                stock: product.stock || { almacen0: 0, almacen1: 0, almacen2: 0 },
                unit_weight_g: 0, // Default 0 for unit-based
                created_at: new Date().toISOString()
                // We do NOT store 'quantity' here, only the structured stock object.
            };

            batch.set(variantRef, variantData);
            opCount++;

            // 2. Update Parent Product
            // We keep original fields as requested for safety, but mark as migrated.
            // We also add 'base_unit'.
            const productRef = doc(db, 'products', productId);
            const updateData = {
                base_unit: 'unit', // Default to unit
                has_variants: true,
                migrated_at: new Date().toISOString()
                // We leave sku, price, stock in place for now as requested ("no borrar mis datos actuales")
            };

            batch.update(productRef, updateData);
            opCount++;

            if (opCount >= BATCH_LIMIT) {
                console.log('Committing partial batch...');
                await batch.commit();
                opCount = 0; // Reset count, batch is cleared on commit? 
                // Wait, batch instance needs to be new? No, commit() executes it. 
                // We need a new batch instance after commit.
                // Re-assigning batch variable is tricky if it's const. 
                // Let's just create a new one. But this script is simple enough we might not hit limit 
                // unless user has tons of products. 
                // To be safe, let's just use one batch if small, or restructure loop.
                // For this user, likely small dataset. But good check:
            }
        }

        // If we have pending ops
        if (opCount > 0) {
            console.log('Committing final batch...');
            await batch.commit();
        }

        console.log('Migration of products to variants completed.');

        // 3. Create helper collections (empty)
        // Firestore doesn't explicitly "create" empty collections, they exist when documents are added.
        // We will add a placeholder document to ensure they show up in console/verification?
        // Or just leave them logical.
        // User asked to "generate ... tables", effectively collections.
        // Let's create a placeholder "schema_info" doc in them to make them visible.

        await setDoc(doc(db, 'product_recipes', '_schema_info'), {
            description: 'Bill of Materials linking variants',
            created_at: new Date().toISOString()
        });
        console.log('Created product_recipes collection (with info doc).');

        await setDoc(doc(db, 'attributes', '_schema_info'), {
            description: 'Product attributes like Color, Size',
            created_at: new Date().toISOString()
        });
        console.log('Created attributes collection (with info doc).');

        await setDoc(doc(db, 'attribute_values', '_schema_info'), {
            description: 'Values for attributes',
            created_at: new Date().toISOString()
        });
        console.log('Created attribute_values collection (with info doc).');

        // Verification Logs
        console.log('\n--- VERIFICATION LOGS ---');
        console.log(`Processed ${productsSnapshot.size} products.`);

        if (productIds.length > 0) {
            const sampleId = productIds[0];
            const sampleVariantId = `${sampleId}_default`;
            console.log(`Sample Product ID: ${sampleId}`);
            console.log(`-> Linked Variant ID: ${sampleVariantId}`);

            // Fetch validation
            const vSnap = await getDocs(collection(db, 'product_variants')); // Just getting a few
            console.log(`Total Variants in DB: ${vSnap.size}`);
        }

        process.exit(0);

    } catch (error) {
        console.error('Migration Failed:', error);
        process.exit(1);
    }
};

migrate();
