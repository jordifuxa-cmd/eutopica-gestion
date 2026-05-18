import { useAuth } from '../contexts/AuthContext';

export const usePermission = (permissionRequired) => {
    const { user } = useAuth();

    // Safety check
    if (!user) return false;

    // Admin Override: If we implemented a specific 'SUPER_ADMIN' flag, check it here.
    // For now, relies on 'admin' role having all permissions in the DB.

    // Check if user.permissions array includes the required string
    if (user.permissions && Array.isArray(user.permissions)) {
        return user.permissions.includes(permissionRequired);
    }

    return false;
};

// Helper for checking multiple
export const usePermissions = (permissionsRequired = [], logic = 'AND') => {
    const { user } = useAuth();
    if (!user || !user.permissions) return false;

    if (logic === 'AND') {
        return permissionsRequired.every(p => user.permissions.includes(p));
    } else {
        // OR
        return permissionsRequired.some(p => user.permissions.includes(p));
    }
};
