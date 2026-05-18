import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedRoute = ({ children, requiredRole, requiredPermission }) => {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="flex items-center justify-center h-screen">Loading...</div>;
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // Check for Role (Legacy or Specific)
    if (requiredRole) {
        const hasRole = Array.isArray(requiredRole)
            ? requiredRole.includes(user.role)
            : user.role === requiredRole;

        if (!hasRole) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    // Check for Permission (New System)
    if (requiredPermission) {
        // If user has no permissions array, access is denied
        if (!user.permissions || !Array.isArray(user.permissions)) {
            return <Navigate to="/dashboard" replace />;
        }

        const hasPermission = user.permissions.includes(requiredPermission);

        if (!hasPermission) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return children;
};

export default ProtectedRoute;
