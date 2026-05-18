import { db } from './firebase';
import { collection, addDoc, deleteDoc, doc, getDocs, getDoc, query, where, updateDoc } from 'firebase/firestore';

const COLLECTION_NAME = 'product_recipes';

/**
 * Get all ingredients (recipe) for a specific parent variant.
 * @param {string} parentVariantId 
 * @returns {Promise<Array>} List of ingredients with their quantities.
 */
export const getRecipe = async (parentVariantId) => {
    try {
        const q = query(
            collection(db, COLLECTION_NAME),
            where('parent_variant_id', '==', parentVariantId)
        );
        const snapshot = await getDocs(q);

        // Enhance: We might want to fetch ingredient details (name/sku) here,
        // but for now we return the relationship data.
        return snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
    } catch (error) {
        console.error("Error fetching recipe:", error);
        throw error;
    }
};

/**
 * Add an ingredient to a product variant.
 * Updates the parent variant's 'has_recipe' flag to true.
 * @param {string} parentVariantId 
 * @param {string} ingredientVariantId 
 * @param {number} quantity 
 */
export const addIngredient = async (parentVariantId, ingredientVariantId, quantity) => {
    try {
        // 1. Add relationship document
        const recipeData = {
            parent_variant_id: parentVariantId,
            ingredient_variant_id: ingredientVariantId,
            quantity: parseFloat(quantity),
            created_at: new Date().toISOString()
        };

        const docRef = await addDoc(collection(db, COLLECTION_NAME), recipeData);

        // 2. Update parent variant flag (Optimization)
        const parentRef = doc(db, 'product_variants', parentVariantId);
        await updateDoc(parentRef, {
            has_recipe: true
        });

        return { id: docRef.id, ...recipeData };
    } catch (error) {
        console.error("Error adding ingredient:", error);
        throw error;
    }
};

/**
 * Remove an ingredient from a recipe.
 * Checks if it was the last ingredient, and if so, sets 'has_recipe' to false.
 * @param {string} recipeId 
 * @param {string} parentVariantId - Passed to avoid extra fetch, or we can fetch the recipe doc first.
 */
export const removeIngredient = async (recipeId) => {
    try {
        // 1. Get the recipe doc first to know the parent (if not passed, but let's assume valid ID)
        const recipeRef = doc(db, COLLECTION_NAME, recipeId);
        const recipeSnap = await getDoc(recipeRef);

        if (!recipeSnap.exists()) {
            throw new Error("Recipe item not found");
        }

        const { parent_variant_id } = recipeSnap.data();

        // 2. Delete the doc
        await deleteDoc(recipeRef);

        // 3. Check if any ingredients remain for this parent
        const q = query(
            collection(db, COLLECTION_NAME),
            where('parent_variant_id', '==', parent_variant_id)
        );
        const snapshot = await getDocs(q);

        // 4. Update parent flag if empty
        if (snapshot.empty) {
            const parentRef = doc(db, 'product_variants', parent_variant_id);
            await updateDoc(parentRef, {
                has_recipe: false
            });
        }

        return { success: true, remaining: snapshot.size };
    } catch (error) {
        console.error("Error removing ingredient:", error);
        throw error;
    }
};
