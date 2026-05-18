
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, doc, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

// --- CONFIG (Copied from migrateToVariants.js) ---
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

// --- TEST DATA ---
const TEST_PARENT_ID = "TEST_PARENT_VARIANT_001"; // We will create this
const TEST_INGREDIENT_ID = "TEST_INGREDIENT_VARIANT_001";
const COLLECTION_NAME = 'product_recipes';

const verify = async () => {
    // Authenticate
    const email = 'admin@gestorstock.com';
    const password = 'adminPassword123!';

    try {
        console.log("1. Authenticating...");
        await signInWithEmailAndPassword(auth, email, password);
        console.log("   Authenticated.");

        // 0. Setup: Create Dummy Parent Variant if needed
        console.log("2. Setup Test Data...");
        const parentRef = doc(db, 'product_variants', TEST_PARENT_ID);
        await updateDoc(parentRef, { name: "Test Parent Cake", has_recipe: false }).catch(async () => {
            // If update fails (doc doesn't exist), set it
            const { setDoc } = await import('firebase/firestore');
            await setDoc(parentRef, { name: "Test Parent Cake", has_recipe: false });
        });
        console.log("   Test Parent setup complete.");

        // 1. IMPORT SERVICE LOGIC (Simulated here since we can't easily import ES module from src in this script context without package.json tweaks)
        // We will REPLICATE the service logic here to test the DATABASE behavior.
        // If we were in a proper test runner we'd import. For this script, we test the operations.

        // --- TEST ADD ---
        console.log("3. Testing ADD Ingredient...");
        const recipeData = {
            parent_variant_id: TEST_PARENT_ID,
            ingredient_variant_id: TEST_INGREDIENT_ID,
            quantity: 50,
            created_at: new Date().toISOString()
        };
        const recipeRef = await addDoc(collection(db, COLLECTION_NAME), recipeData);
        console.log(`   Added recipe doc: ${recipeRef.id}`);

        // Update parent flag
        await updateDoc(parentRef, { has_recipe: true });
        console.log("   Updated parent has_recipe: true");

        // Verify
        const parentSnap = await getDoc(parentRef);
        if (parentSnap.data().has_recipe !== true) throw new Error("Parent flag not set to true!");
        console.log("   [PASS] Parent flag verification.");

        // --- TEST GET ---
        console.log("4. Testing GET Recipe...");
        const { query, where, getDocs } = await import('firebase/firestore');
        const q = query(collection(db, COLLECTION_NAME), where('parent_variant_id', '==', TEST_PARENT_ID));
        const snapshot = await getDocs(q);
        console.log(`   Found ${snapshot.size} ingredients.`);
        if (snapshot.size !== 1) throw new Error(`Expected 1 ingredient, found ${snapshot.size}`);
        console.log("   [PASS] Get verification.");

        // --- TEST REMOVE ---
        console.log("5. Testing REMOVE Ingredient...");
        await deleteDoc(recipeRef);
        console.log("   Deleted recipe doc.");

        // Check if empty
        const snapshotAfter = await getDocs(q);
        if (snapshotAfter.empty) {
            await updateDoc(parentRef, { has_recipe: false });
            console.log("   Updated parent has_recipe: false");
        }

        // Verify Parent Final State
        const parentSnapFinal = await getDoc(parentRef);
        if (parentSnapFinal.data().has_recipe !== false) throw new Error("Parent flag not reset to false!");
        console.log("   [PASS] Parent flag reset verification.");

        // CLEANUP
        console.log("6. Cleanup...");
        await deleteDoc(parentRef); // Remove dummy parent
        console.log("    Cleanup done.");

        console.log("\nSuccess! All recipe DB operations verified.");
        process.exit(0);

    } catch (e) {
        console.error("Verification Failed:", e);
        process.exit(1);
    }
};

verify();
