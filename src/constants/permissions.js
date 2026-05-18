export const PERMISSIONS = {
    // Inventory
    INVENTORY_VIEW: 'inventory.view',
    INVENTORY_CREATE: 'inventory.create',
    INVENTORY_EDIT: 'inventory.edit',
    INVENTORY_DELETE: 'inventory.delete',
    INVENTORY_STOCK_ADJUST: 'inventory.adjustment',

    // Stock Movements
    MOVEMENTS_VIEW: 'movements.view',
    MOVEMENTS_CREATE: 'movements.create',

    // Rentals & Events
    RENTALS_VIEW: 'rentals.view',
    RENTALS_CREATE: 'rentals.create',
    RENTALS_EDIT: 'rentals.edit',
    RENTALS_DELETE: 'rentals.delete',
    RENTALS_DISPATCH: 'rentals.dispatch', // Prepare/Ship
    RENTALS_RETURN: 'rentals.return',     // Receive

    // Machinery
    MACHINERY_VIEW: 'machinery.view',
    MACHINERY_MANAGE_BROKEN: 'machinery.broken.manage',

    // Users & Roles (Admin)
    USERS_VIEW: 'users.view',
    USERS_MANAGE: 'users.manage', // Create, Edit, Delete users
    ROLES_MANAGE: 'roles.manage', // Manage dynamic roles

    // Settings & System
    SETTINGS_ACCESS: 'settings.access',
    SETTINGS_BACKUP: 'settings.backup',

    // Recipes / Creation
    RECIPES_VIEW: 'recipes.view',
    RECIPES_MANAGE: 'recipes.manage'
};

export const PERMISSION_GROUPS = [
    {
        name: 'Inventario',
        permissions: [
            { id: PERMISSIONS.INVENTORY_VIEW, label: 'Ver Inventario' },
            { id: PERMISSIONS.INVENTORY_CREATE, label: 'Crear Productos' },
            { id: PERMISSIONS.INVENTORY_EDIT, label: 'Editar Productos' },
            { id: PERMISSIONS.INVENTORY_DELETE, label: 'Eliminar Productos' },
            { id: PERMISSIONS.INVENTORY_STOCK_ADJUST, label: 'Ajustes Manuales de Stock' },
        ]
    },
    {
        name: 'Movimientos',
        permissions: [
            { id: PERMISSIONS.MOVEMENTS_VIEW, label: 'Ver Historial' },
            { id: PERMISSIONS.MOVEMENTS_CREATE, label: 'Registrar Movimiento' },
        ]
    },
    {
        name: 'Alquileres (Eventos)',
        permissions: [
            { id: PERMISSIONS.RENTALS_VIEW, label: 'Ver Alquileres' },
            { id: PERMISSIONS.RENTALS_CREATE, label: 'Crear Evento' },
            { id: PERMISSIONS.RENTALS_EDIT, label: 'Editar Evento' },
            { id: PERMISSIONS.RENTALS_DELETE, label: 'Eliminar Evento' },
            { id: PERMISSIONS.RENTALS_DISPATCH, label: 'Enviar Material' },
            { id: PERMISSIONS.RENTALS_RETURN, label: 'Recepcionar Material' },
        ]
    },
    {
        name: 'Maquinaria',
        permissions: [
            { id: PERMISSIONS.MACHINERY_VIEW, label: 'Ver Maquinaria' },
            { id: PERMISSIONS.MACHINERY_MANAGE_BROKEN, label: 'Gestionar Reparaciones' },
        ]
    },
    {
        name: 'Usuarios y Sistema',
        permissions: [
            { id: PERMISSIONS.USERS_VIEW, label: 'Ver Usuarios' },
            { id: PERMISSIONS.USERS_MANAGE, label: 'Administrar Usuarios' },
            { id: PERMISSIONS.ROLES_MANAGE, label: 'Administrar Roles' },
            { id: PERMISSIONS.SETTINGS_ACCESS, label: 'Configuración Global' },
            { id: PERMISSIONS.SETTINGS_BACKUP, label: 'Copias de Seguridad' },
        ]
    },
    {
        name: 'Producción / Recetas',
        permissions: [
            { id: PERMISSIONS.RECIPES_VIEW, label: 'Ver Recetas' },
            { id: PERMISSIONS.RECIPES_MANAGE, label: 'Gestionar Recetas' },
        ]
    }
];
