import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { Link } from 'react-router-dom'; // Add Link
import { getAllUsers, updateUserRole, createNewUser, deleteUser, updateUserName } from '../services/userService';
import { getAllRoles } from '../services/rolesService'; // Add roles service
import { Users, Shield, ShieldAlert, Plus, X, Pencil, Trash2, Key, Lock, Settings } from 'lucide-react'; // Add Icons
import { useAuth } from '../contexts/AuthContext';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../services/firebase';
import { usePermission } from '../hooks/usePermission';
import { PERMISSIONS } from '../constants/permissions';

const UserManagement = () => {
    const { user: currentUser } = useAuth();
    const canManageRoles = usePermission(PERMISSIONS.ROLES_MANAGE);

    // Data State
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]); // Dynamic roles
    const [loading, setLoading] = useState(true);

    // UI State
    const [showModal, setShowModal] = useState(false);
    const [processing, setProcessing] = useState(false);

    // Edit Modal State
    const [showEditModal, setShowEditModal] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [newName, setNewName] = useState('');

    // Form State
    const [newUser, setNewUser] = useState({
        email: '',
        password: '',
        name: '',
        role: 'staff' // Default to staff ID
    });

    useEffect(() => {
        initData();
    }, []);

    const initData = async () => {
        try {
            const [usersData, rolesData] = await Promise.all([
                getAllUsers(),
                getAllRoles()
            ]);
            setUsers(usersData);
            setRoles(rolesData);
        } catch (error) {
            console.error("Error fetching data:", error);
        } finally {
            setLoading(false);
        }
    };

    // Helper to get role name from ID
    const getRoleName = (roleId) => {
        const role = roles.find(r => r.id === roleId);
        return role ? role.name : 'Rol Desconocido';
    };

    const handleRoleChange = async (uid, newRole) => {
        try {
            await updateUserRole(uid, newRole);
            setUsers(users.map(u => u.uid === uid ? { ...u, role: newRole } : u));
        } catch (error) {
            console.error("Error updating role:", error);
            alert("Error al actualizar el rol del usuario");
        }
    };

    const handleCreateUser = async (e) => {
        e.preventDefault();
        setProcessing(true);
        try {
            await createNewUser(newUser.email, newUser.password, newUser.name, newUser.role);
            await createNewUser(newUser.email, newUser.password, newUser.name, newUser.role);
            await initData(); // Refresh list
            setShowModal(false);
            setNewUser({ email: '', password: '', name: '', role: 'employee' }); // Reset form
            alert("Usuario creado exitosamente");
        } catch (error) {
            alert("Error al crear usuario: " + error.message);
        } finally {
            setProcessing(false);
        }
    };

    const handleDeleteUser = async (uid) => {
        if (window.confirm("¿Estás seguro de que quieres eliminar este usuario? Esta acción no se puede deshacer.")) {
            try {
                await deleteUser(uid);
                setUsers(users.filter(u => u.uid !== uid));
                alert("Usuario eliminado exitosamente");
            } catch (error) {
                console.error("Error deleting user:", error);
                alert("Error al eliminar usuario");
            }
        }
    };

    const openEditModal = (user) => {
        setEditingUser(user);
        setNewName(user.name || '');
        setShowEditModal(true);
    };

    const handleUpdateName = async (e) => {
        e.preventDefault();
        if (!editingUser) return;

        setProcessing(true);
        try {
            await updateUserName(editingUser.uid, newName);
            setUsers(users.map(u => u.uid === editingUser.uid ? { ...u, name: newName } : u));
            setShowEditModal(false);
            setEditingUser(null);
            alert("Nombre actualizado exitosamente");
        } catch (error) {
            console.error("Error updating name:", error);
            alert("Error al actualizar el nombre");
        } finally {
            setProcessing(false);
        }
    };

    const handleResetPassword = async (email) => {
        if (window.confirm(`¿Enviar correo de restablecimiento de contraseña a ${email}?`)) {
            try {
                await sendPasswordResetEmail(auth, email);
                alert(`Se ha enviado un correo de restablecimiento a ${email}`);
            } catch (error) {
                console.error("Error sending password reset email:", error);
                alert("Error al enviar el correo: " + error.message);
            }
        }
    };

    return (
        <Layout>
            <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gestión de Usuarios</h1>
                    <p className="text-gray-500 dark:text-gray-400">Administrar usuarios y roles del sistema</p>
                </div>
                <div className="flex gap-3">
                    {canManageRoles && (
                        <Link
                            to="/users/roles"
                            className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                        >
                            <Lock className="w-5 h-5 mr-2" />
                            Gestionar Roles
                        </Link>
                    )}
                    <button
                        onClick={() => setShowModal(true)}
                        className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                        <Plus className="w-5 h-5 mr-2" />
                        Añadir Usuario
                    </button>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                        <thead className="bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-300 uppercase font-medium">
                            <tr>
                                <th className="px-6 py-3">Usuario</th>
                                <th className="px-6 py-3">Email</th>
                                <th className="px-6 py-3">Rol</th>
                                <th className="px-6 py-3">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {loading ? (
                                <tr>
                                    <td colSpan="4" className="px-6 py-8 text-center">Cargando usuarios...</td>
                                </tr>
                            ) : (
                                users.map((user) => (
                                    <tr key={user.uid} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                                        <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                                            <div className="flex items-center">
                                                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold mr-3">
                                                    {user.email?.[0].toUpperCase()}
                                                </div>
                                                {user.name ? (
                                                    <span className="font-medium text-gray-900 dark:text-white">{user.name}</span>
                                                ) : (
                                                    <span className="italic text-gray-400">Usuario sin nombre</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">{user.email}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${user.role === 'admin'
                                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400'
                                                : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                                                }`}>
                                                {user.role === 'admin' ? <ShieldAlert className="w-3 h-3 mr-1" /> : <Users className="w-3 h-3 mr-1" />}
                                                {getRoleName(user.role)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            {user.uid !== currentUser.uid && (
                                                <div className="flex items-center space-x-2">
                                                    <select
                                                        value={user.role || 'staff'}
                                                        onChange={(e) => handleRoleChange(user.uid, e.target.value)}
                                                        className="text-sm border rounded p-1 dark:bg-gray-700 dark:border-gray-600 dark:text-white max-w-[120px]"
                                                    >
                                                        {roles.map(role => (
                                                            <option key={role.id} value={role.id}>
                                                                {role.name}
                                                            </option>
                                                        ))}
                                                    </select>

                                                    <button
                                                        onClick={() => openEditModal(user)}
                                                        className="p-1 text-blue-600 hover:bg-blue-50 rounded dark:text-blue-400 dark:hover:bg-blue-900/30"
                                                        title="Editar Nombre"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>

                                                    <button
                                                        onClick={() => handleDeleteUser(user.uid)}
                                                        className="p-1 text-red-600 hover:bg-red-50 rounded dark:text-red-400 dark:hover:bg-red-900/30"
                                                        title="Eliminar Usuario"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>

                                                    <button
                                                        onClick={() => handleResetPassword(user.email)}
                                                        className="p-1 text-yellow-600 hover:bg-yellow-50 rounded dark:text-yellow-400 dark:hover:bg-yellow-900/30"
                                                        title="Restablecer Contraseña"
                                                    >
                                                        <Key className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Create User Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6 relative">
                        <button
                            onClick={() => setShowModal(false)}
                            className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        >
                            <X className="w-6 h-6" />
                        </button>

                        <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-white">Crear Nuevo Usuario</h2>

                        <form onSubmit={handleCreateUser} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newUser.name}
                                    onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                                <input
                                    type="email"
                                    required
                                    className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newUser.email}
                                    onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contraseña</label>
                                <input
                                    type="password"
                                    required
                                    minLength="6"
                                    className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newUser.password}
                                    onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Rol</label>
                                <select
                                    className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newUser.role}
                                    onChange={e => setNewUser({ ...newUser, role: e.target.value })}
                                >
                                    {roles.map(role => (
                                        <option key={role.id} value={role.id}>
                                            {role.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="pt-4 flex justify-end space-x-3">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="px-4 py-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                                >
                                    {processing ? 'Creando...' : 'Crear Usuario'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Name Modal */}
            {showEditModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-sm w-full p-6 relative">
                        <button
                            onClick={() => setShowEditModal(false)}
                            className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        >
                            <X className="w-6 h-6" />
                        </button>

                        <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-white">Editar Nombre</h2>

                        <form onSubmit={handleUpdateName} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full p-2.5 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newName}
                                    onChange={e => setNewName(e.target.value)}
                                />
                            </div>

                            <div className="pt-4 flex justify-end space-x-3">
                                <button
                                    type="button"
                                    onClick={() => setShowEditModal(false)}
                                    className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="px-4 py-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                                >
                                    {processing ? 'Guardando...' : 'Guardar Cambios'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </Layout>
    );
};

export default UserManagement;
