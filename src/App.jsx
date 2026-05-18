import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import QuickFinder from './components/QuickFinder'; // Imported QuickFinder
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import ProductFormPage from './pages/ProductFormPage';
import StockMovement from './pages/StockMovement';
import StockMovementPDA from './pages/StockMovementPDA';
import HistoryLog from './pages/HistoryLog';
import UserManagement from './pages/UserManagement';
import UserProfile from './pages/UserProfile'; // Added this line
import Rentals from './pages/Rentals';
import RentalReturns from './pages/RentalReturns';
import Recipes from './pages/Recipes'; // Added Recipes
import Pedidos from './pages/Pedidos';
import Availability from './pages/Availability';
import BrokenMachinery from './pages/BrokenMachinery';
import Settings from './pages/Settings';
import RoleManager from './pages/RoleManager';

import { DetailDrawerProvider, useDetailDrawer } from './contexts/DetailDrawerContext'; // Import Context
import VariantDetailDrawer from './components/VariantDetailDrawer'; // Import Drawer
import { PERMISSIONS } from './constants/permissions';

// Component to handle global drawer rendering to access context
const GlobalDrawerRenderer = () => {
  const { isOpen, selectedVariant, closeDrawer } = useDetailDrawer();
  return (
    <>
      {isOpen && selectedVariant && (
        <VariantDetailDrawer
          variant={selectedVariant}
          onClose={closeDrawer}
        />
      )}
    </>
  );
};

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <DetailDrawerProvider> {/* Wrap with Provider */}
          <Router>
            <QuickFinder />
            <GlobalDrawerRenderer /> {/* Render Global Drawer */}
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inventory"
                element={
                  <ProtectedRoute>
                    <Inventory />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inventory/add"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.INVENTORY_CREATE}>
                    <ProductFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inventory/edit/:id"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.INVENTORY_EDIT}>
                    <ProductFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/movements"
                element={
                  <ProtectedRoute>
                    <StockMovement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/movements-pda"
                element={
                  <ProtectedRoute>
                    <StockMovementPDA />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/history"
                element={
                  <ProtectedRoute>
                    <HistoryLog />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.USERS_VIEW}>
                    <UserManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users/roles"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.ROLES_MANAGE}>
                    <RoleManager />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <UserProfile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/rentals"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.RENTALS_VIEW}>
                    <Rentals />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/rentals/calendar"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.RENTALS_VIEW}>
                    <Rentals />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/rentals/returns"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.RENTALS_RETURN}>
                    <RentalReturns />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pedidos"
                element={
                  <ProtectedRoute>
                    <Pedidos />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/machinery/inventory"
                element={
                  <ProtectedRoute>
                    <Availability />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recipes"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.RECIPES_VIEW}>
                    <Recipes />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/machinery/broken"
                element={
                  <ProtectedRoute>
                    <BrokenMachinery />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute requiredPermission={PERMISSIONS.SETTINGS_ACCESS}>
                    <Settings />
                  </ProtectedRoute>
                }
              />
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Router>
        </DetailDrawerProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
