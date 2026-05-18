import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToNotifications } from '../services/notificationService';
import { usePermission } from '../hooks/usePermission';
import { PERMISSIONS } from '../constants/permissions';
import {
    LayoutDashboard,
    Package,
    History,
    Users,
    LogOut,
    ChevronDown,
    ChevronRight,
    ArrowLeftRight,
    Calendar,
    CornerDownLeft,
    Sun,
    Moon,
    Wrench,
    AlertTriangle,
    FlaskConical,
    Lock,
    X,
    Bell,
    ClipboardList,
    Settings as SettingsIcon
} from 'lucide-react';

const Sidebar = ({ isMobileMenuOpen, setIsMobileMenuOpen, theme, toggleTheme }) => {
    const { user, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [expandedItems, setExpandedItems] = useState({});

    // DEBUG: Audit Permissions
    console.log('--- RBAC AUDIT ---');
    console.log('User Role:', user?.role);
    console.log('User Permissions:', user?.permissions);
    console.log('------------------');

    // Permissions
    const canViewInventory = usePermission(PERMISSIONS.INVENTORY_VIEW);
    const canViewMovements = usePermission(PERMISSIONS.MOVEMENTS_VIEW);
    const canViewRentals = usePermission(PERMISSIONS.RENTALS_VIEW);
    const canViewMachinery = usePermission(PERMISSIONS.MACHINERY_VIEW);
    const canViewRecipes = usePermission(PERMISSIONS.RECIPES_VIEW);
    const canViewUsers = usePermission(PERMISSIONS.USERS_VIEW);
    const canViewSettings = usePermission(PERMISSIONS.SETTINGS_ACCESS);

    // Password Gate State
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [passwordInput, setPasswordInput] = useState('');
    const [error, setError] = useState(null);

    const toggleExpand = (path) => {
        setExpandedItems(prev => ({
            ...prev,
            [path]: !prev[path]
        }));
    };

    const handleLogout = async () => {
        try {
            await logout();
            navigate('/login');
        } catch (error) {
            console.error("Failed to log out", error);
        }
    };

    const handleSubscribe = async () => {
        const success = await subscribeToNotifications(user?.uid);
        if (success) {
            alert("¡Notificaciones activadas! Recibirás alertas de nuevos alquileres.");
        } else {
            alert("No se pudieron activar las notificaciones. Verifica los permisos del navegador.");
        }
    };

    const handlePasswordSubmit = (e) => {
        e.preventDefault();
        if (passwordInput === '12345678') {
            setShowPasswordModal(false);
            setPasswordInput('');
            setError(null);
            navigate('/recipes');
            setIsMobileMenuOpen(false);
        } else {
            setError('Acceso denegado');
            setPasswordInput('');
        }
    };

    const navItems = [
        { path: '/dashboard', icon: LayoutDashboard, label: 'Inicio' },
        { path: '/pedidos', icon: ClipboardList, label: 'Pedidos' },
    ];

    if (canViewInventory) {
        const invSubItems = [{ path: '/inventory', icon: Package, label: 'Panel' }];
        if (canViewMovements) {
            // La ruta original "/movements" sigue disponible tecleándola en la URL por si hay emergencias
            invSubItems.push({ path: '/movements-pda', icon: ArrowLeftRight, label: 'Movimientos' });
        }
        // History access currently linked to movements or general inventory view context
        if (canViewMovements) invSubItems.push({ path: '/history', icon: History, label: 'Historial' });

        navItems.push({
            path: '/inventory',
            icon: Package,
            label: 'Inventario',
            subItems: invSubItems
        });
    }

    // Rentals Group
    if (canViewRentals) {
        navItems.push({
            path: '/rentals',
            icon: Package,
            label: 'Alquileres',
            subItems: [
                { path: '/rentals', icon: Package, label: 'Panel' },
                { path: '/rentals/calendar', icon: Calendar, label: 'Calendario' },
                { path: '/rentals/returns', icon: CornerDownLeft, label: 'Devoluciones' }
            ]
        });
    }

    // Recipes / Creation
    if (canViewRecipes) {
        navItems.push({
            path: '/recipes',
            icon: FlaskConical,
            label: 'Creación'
        });
    }

    // Machinery
    if (canViewMachinery) {
        navItems.push({
            path: '/machinery',
            icon: Wrench,
            label: 'Maquinaria',
            subItems: [
                { path: '/machinery/inventory', icon: Package, label: 'Inventario' },
                { path: '/machinery/broken', icon: AlertTriangle, label: 'Estropeadas' }
            ]
        });
    }

    // Admin / System
    if (canViewUsers) {
        navItems.push({ path: '/users', icon: Users, label: 'Usuarios' });
    }

    if (canViewSettings) {
        navItems.push({ path: '/settings', icon: SettingsIcon, label: 'Configuración' });
    }

    return (
        <>
            <aside className={`
                fixed xl:static inset-y-0 left-0 z-30 w-64 bg-slate-900 border-r border-slate-800 transform transition-transform duration-200 ease-in-out flex flex-col
                ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'}
            `}>
                {/* Logo Area */}
                <div className="p-6 h-20 flex items-center border-b border-slate-800/50">
                    <div className="flex flex-col">
                        <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                            Eutopica
                        </h1>
                        <span className="text-xs text-slate-400 mt-1 font-medium">Design by Fuxiflu</span>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto custom-scrollbar">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        // Check if active: either exact match or starts with path (for nested routes)
                        const isActive = location.pathname === item.path || (item.subItems && location.pathname.startsWith(item.path));
                        const isExpanded = expandedItems[item.path];

                        // Special styling for Password Protected item
                        const isProtected = item.label === 'Creación';

                        return (
                            <div key={item.path} className="mb-1">
                                <div
                                    onClick={() => {
                                        if (isProtected) {
                                            setShowPasswordModal(true);
                                            return;
                                        }

                                        if (item.subItems) {
                                            toggleExpand(item.path);
                                        } else {
                                            navigate(item.path);
                                            setIsMobileMenuOpen(false);
                                        }
                                    }}
                                    className={`
                                        flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer group
                                        ${isActive
                                            ? 'bg-gradient-to-r from-cyan-600/20 to-blue-600/20 text-white border-l-4 border-cyan-500'
                                            : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border-l-4 border-transparent'
                                        }
                                    `}
                                >
                                    <div className="flex items-center">
                                        <Icon className={`w-5 h-5 mr-3 transition-colors ${isActive ? 'text-cyan-400' : isProtected ? 'text-amber-500' : 'text-slate-500 group-hover:text-white'}`} />
                                        <span className="font-medium tracking-wide text-sm flex items-center gap-2">
                                            {item.label}
                                            {isProtected && <Lock className="w-3 h-3 text-amber-500/70" />}
                                        </span>
                                    </div>
                                    {item.subItems && (
                                        isExpanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />
                                    )}
                                </div>

                                {/* Submenu */}
                                {item.subItems && isExpanded && (
                                    <div className="ml-4 mt-2 mb-2 space-y-1 pl-4 border-l border-slate-700/50">
                                        {item.subItems.map((subItem) => {
                                            const SubIcon = subItem.icon;
                                            const isSubActive = location.pathname === subItem.path;
                                            return (
                                                <Link
                                                    key={subItem.path}
                                                    to={subItem.path}
                                                    onClick={() => setIsMobileMenuOpen(false)}
                                                    className={`
                                                        flex items-center px-4 py-2 rounded-lg transition-colors text-sm
                                                        ${isSubActive
                                                            ? 'text-cyan-400 bg-slate-800/50 font-medium'
                                                            : 'text-slate-400 hover:text-white hover:bg-slate-800/30'
                                                        }
                                                    `}
                                                >
                                                    <SubIcon className={`w-4 h-4 mr-3 ${isSubActive ? 'text-cyan-400' : 'text-slate-600'}`} />
                                                    <span>{subItem.label}</span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </nav>

                {/* User Profile & Actions */}
                <div className="p-4 border-t border-slate-800 bg-slate-900/50">
                    {/* Theme Toggle */}
                    <div className="flex items-center justify-between px-4 py-3 bg-slate-800/50 rounded-xl mb-4 border border-slate-700/50">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Modo</span>
                        <button
                            onClick={toggleTheme}
                            className="p-1.5 rounded-lg hover:bg-slate-700 transition-colors text-slate-300 hover:text-white"
                            aria-label="Alternar Tema"
                        >
                            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>
                    </div>

                    {/* User Profile */}
                    <Link to="/profile" className="flex items-center p-3 rounded-xl hover:bg-slate-800 transition-colors mb-2 group">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold mr-3 shadow-lg shadow-cyan-900/20">
                            {user?.email?.[0].toUpperCase()}
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-sm font-semibold text-white truncate group-hover:text-cyan-400 transition-colors">
                                {user?.name || user?.email}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
                        </div>
                    </Link>

                    {/* Logout and Notifications */}
                    <div className="flex gap-2 mt-4">
                        <button
                            onClick={handleSubscribe}
                            className="flex-1 flex items-center justify-center p-2 text-slate-400 hover:text-cyan-400 hover:bg-slate-800/50 rounded-lg transition-colors group"
                            title="Activar Notificaciones"
                        >
                            <Bell className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        </button>
                        <button
                            onClick={handleLogout}
                            className="flex-1 flex items-center justify-center p-2 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 rounded-lg transition-colors group"
                            title="Cerrar Sesión"
                        >
                            <LogOut className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        </button>
                    </div>
                </div>
            </aside>

            {/* PASSWORD MODAL */}
            {showPasswordModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-700 transform transition-all scale-100">
                        <div className="p-6">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <div className="p-2 bg-amber-500/20 rounded-lg">
                                        <Lock className="w-5 h-5 text-amber-500" />
                                    </div>
                                    Acceso Restringido
                                </h3>
                                <button
                                    onClick={() => {
                                        setShowPasswordModal(false);
                                        setPasswordInput('');
                                        setError(null);
                                    }}
                                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
                                Esta sección está protegida. Por favor, introduce la clave de acceso para continuar.
                            </p>

                            <form onSubmit={handlePasswordSubmit}>
                                <div className="space-y-4">
                                    <input
                                        type="password"
                                        autoFocus
                                        placeholder="········"
                                        className={`w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 border ${error ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-700'} rounded-xl text-center text-lg tracking-widest font-bold focus:ring-2 focus:ring-amber-500 outline-none dark:text-white transition-all`}
                                        value={passwordInput}
                                        onChange={(e) => {
                                            setPasswordInput(e.target.value);
                                            setError(null);
                                        }}
                                    />

                                    {error && (
                                        <div className="flex items-center justify-center gap-2 text-rose-500 animate-shake">
                                            <AlertTriangle className="w-4 h-4" />
                                            <span className="text-xs font-bold">{error}</span>
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold rounded-xl shadow-lg shadow-orange-900/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                                    >
                                        <Lock className="w-4 h-4" />
                                        Desbloquear
                                    </button>
                                </div>
                            </form>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-900/50 p-3 text-center border-t border-slate-100 dark:border-slate-700/50">
                            <p className="text-[10px] text-slate-400">Área segura • Solo personal autorizado</p>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default Sidebar;
