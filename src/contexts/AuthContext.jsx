import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '../services/firebase';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { initSystemRoles } from '../services/rolesService';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Init system roles on mount to ensure DB consistency
        initSystemRoles().catch(console.error);

        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (firebaseUser) {
                try {
                    const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
                    let rolePermissions = [];
                    let roleName = 'Sin Rol';

                    if (userDoc.exists()) {
                        const userData = userDoc.data();

                        // FETCH ROLE PERMISSIONS
                        // The user.role field should now store the Role ID (e.g., 'admin', 'staff', 'custom_id')
                        // Fallback: If legacy user has no role, default to 'staff'
                        const roleId = userData.role || 'staff';

                        try {
                            const roleDoc = await getDoc(doc(db, "roles", roleId));
                            if (roleDoc.exists()) {
                                rolePermissions = roleDoc.data().permissions || [];
                                roleName = roleDoc.data().name;
                            } else {
                                // If role ID doesn't exist in 'roles' collection yet (maybe migration lag), 
                                // we could try to map legacy strings -> permissions manually or just leave empty.
                                // But initSystemRoles should have covered 'admin'/'staff'.
                                console.warn(`Role '${roleId}' not found in DB.`);
                            }
                        } catch (roleErr) {
                            console.error("Error fetching role def:", roleErr);
                        }

                        setUser({
                            ...firebaseUser,
                            ...userData,
                            role: roleId, // Keep tracking the ID
                            roleName: roleName,
                            permissions: rolePermissions // ATTACH PERMISSIONS
                        });
                    } else {
                        // Fallback if user doc doesn't exist yet
                        // Attempt to give default 'staff' role permissions
                        const staffRole = await getDoc(doc(db, "roles", "staff"));
                        const staffPerms = staffRole.exists() ? staffRole.data().permissions : [];

                        setUser({ ...firebaseUser, role: 'staff', permissions: staffPerms });
                    }
                } catch (error) {
                    console.error("Error fetching user data/role:", error);
                    setUser(firebaseUser);
                }
            } else {
                setUser(null);
            }
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    const login = (email, password) => {
        return signInWithEmailAndPassword(auth, email, password);
    };

    const logout = () => {
        return signOut(auth);
    };

    const refreshUser = async () => {
        if (user) {
            try {
                const userDoc = await getDoc(doc(db, "users", user.uid));
                if (userDoc.exists()) {
                    const userData = userDoc.data();
                    setUser({ ...user, ...userData, role: userData.role || 'staff' });
                }
            } catch (error) {
                console.error("Error refreshing user data:", error);
            }
        }
    };

    const value = {
        user,
        loading,
        login,
        logout,
        refreshUser
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};
