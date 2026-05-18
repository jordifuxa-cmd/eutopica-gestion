import { db } from './firebase';
import { collection, doc, getDocs, getDoc, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { PERMISSIONS } from '../constants/permissions';

const COLLECTION_NAME = 'roles';

export const getAllRoles = async () => {
    const snap = await getDocs(collection(db, COLLECTION_NAME));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const createRole = async (roleData) => {
    // Auto-generate ID if not provided, or use logic for slug
    const newDocRef = doc(collection(db, COLLECTION_NAME));
    const payload = {
        name: roleData.name,
        permissions: roleData.permissions || [],
        isSystem: false,
        createdAt: new Date().toISOString()
    };
    await setDoc(newDocRef, payload);
    return { id: newDocRef.id, ...payload };
};

export const updateRole = async (id, data) => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, data);
    return { id, ...data };
};

export const deleteRole = async (id) => {
    // Security check: Don't delete system roles (admin) in client side (also enforced by rules theoretically)
    const docRef = doc(db, COLLECTION_NAME, id);
    const snap = await getDoc(docRef);
    if (snap.exists() && snap.data().isSystem) {
        throw new Error("No se pueden eliminar roles de sistema.");
    }
    await deleteDoc(docRef);
};

// --- INITIALIZATION / MIGRATION ---
export const initSystemRoles = async () => {
    const rolesToInit = [
        {
            id: 'admin',
            name: 'Administrador',
            isSystem: true,
            permissions: Object.values(PERMISSIONS) // All permissions
        },
        {
            id: 'event_manager',
            name: 'Gestor de Eventos',
            isSystem: true,
            permissions: [
                PERMISSIONS.INVENTORY_VIEW,
                PERMISSIONS.MOVEMENTS_VIEW,
                PERMISSIONS.MOVEMENTS_CREATE,
                PERMISSIONS.RENTALS_VIEW,
                PERMISSIONS.RENTALS_CREATE,
                PERMISSIONS.RENTALS_EDIT,
                PERMISSIONS.RENTALS_DISPATCH,
                PERMISSIONS.RENTALS_RETURN,
                PERMISSIONS.MACHINERY_VIEW,
                PERMISSIONS.RECIPES_VIEW,
                PERMISSIONS.USERS_VIEW // Read-only users view usually
            ]
        },
        {
            id: 'staff', // Replaces 'employee' or maps to it
            name: 'Personal (Staff)',
            isSystem: true,
            permissions: [
                PERMISSIONS.INVENTORY_VIEW,
                PERMISSIONS.RENTALS_VIEW,
                PERMISSIONS.MACHINERY_VIEW
            ]
        }
    ];

    for (const role of rolesToInit) {
        const docRef = doc(db, COLLECTION_NAME, role.id);
        const snap = await getDoc(docRef);
        if (!snap.exists()) {
            console.log(`Initializing system role: ${role.name}`);
            await setDoc(docRef, role);
        }
    }
};
