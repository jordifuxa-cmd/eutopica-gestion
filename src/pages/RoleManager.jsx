import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { getAllRoles, createRole, updateRole, deleteRole } from '../services/rolesService';
import { PERMISSION_GROUPS } from '../constants/permissions';
import { Plus, X, Shield, Lock, Trash2, Save, Check } from 'lucide-react';

const RoleManager = () => {
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedRole, setSelectedRole] = useState(null);
    const [isCreating, setIsCreating] = useState(false);

    // Form State
    const [formData, setFormData] = useState({ name: '', permissions: [] });

    useEffect(() => {
        fetchRoles();
    }, []);

    const fetchRoles = async () => {
        try {
            const data = await getAllRoles();
            setRoles(data);
            // Select first role by default if none selected
            if (!selectedRole && data.length > 0) {
                // Determine which to select (maybe 'admin' or first)
                setSelectedRole(data.find(r => r.id === 'admin') || data[0]);
            }
        } catch (error) {
            console.error("Error fetching roles:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectRole = (role) => {
        setSelectedRole(role);
        setIsCreating(false);
        setFormData({ name: role.name, permissions: role.permissions || [] });
    };

    const handleStartCreate = () => {
        setSelectedRole(null);
        setIsCreating(true);
        setFormData({ name: '', permissions: [] });
    };

    const togglePermission = (permId) => {
        const currentPerms = formData.permissions;
        if (currentPerms.includes(permId)) {
            setFormData({ ...formData, permissions: currentPerms.filter(p => p !== permId) });
        } else {
            setFormData({ ...formData, permissions: [...currentPerms, permId] });
        }
    };

    const handleSave = async () => {
        if (!formData.name.trim()) return alert("El nombre del rol es obligatorio.");

        try {
            if (isCreating) {
                const newRole = await createRole(formData);
                setRoles([...roles, newRole]);
                setSelectedRole(newRole);
                setIsCreating(false);
                alert("Rol creado correctamente.");
            } else {
                if (!selectedRole) return;
                await updateRole(selectedRole.id, formData);
                setRoles(roles.map(r => r.id === selectedRole.id ? { ...r, ...formData } : r));
                setSelectedRole({ ...selectedRole, ...formData }); // Update local view
                alert("Rol actualizado correctamente.");
            }
        } catch (error) {
            console.error("Error saving role:", error);
            alert("Error al guardar: " + error.message);
        }
    };

    const handleDelete = async () => {
        if (!selectedRole || isCreating) return;
        if (selectedRole.isSystem) return alert("No se pueden eliminar roles de sistema.");

        if (window.confirm(`¿Seguro que quieres eliminar el rol '${selectedRole.name}'?`)) {
            try {
                await deleteRole(selectedRole.id);
                const newRoles = roles.filter(r => r.id !== selectedRole.id);
                setRoles(newRoles);
                setSelectedRole(newRoles[0] || null);
            } catch (error) {
                console.error("Delete error:", error);
                alert(error.message);
            }
        }
    };

    return (
        <Layout>
            <div className="flex flex-col h-[calc(100vh-100px)]">
                <div className="mb-6 flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gestor de Roles y Permisos</h1>
                        <p className="text-gray-500 dark:text-gray-400">Define qué pueden hacer los usuarios en el sistema.</p>
                    </div>
                </div>

                <div className="flex flex-1 gap-6 overflow-hidden">
                    {/* LEFT: Role List */}
                    <div className="w-1/3 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
                        <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-900/20">
                            <h2 className="font-bold text-gray-700 dark:text-gray-200">Roles</h2>
                            <button
                                onClick={handleStartCreate}
                                className="p-1.5 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="overflow-y-auto flex-1 p-2 space-y-2">
                            {roles.map(role => (
                                <div
                                    key={role.id}
                                    onClick={() => handleSelectRole(role)}
                                    className={`p-3 rounded-xl cursor-pointer transition-all border ${selectedRole?.id === role.id && !isCreating
                                            ? 'bg-blue-50 border-blue-200 shadow-sm dark:bg-blue-900/20 dark:border-blue-800'
                                            : 'hover:bg-gray-50 border-transparent dark:hover:bg-gray-700/30'
                                        }`}
                                >
                                    <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2 rounded-lg ${role.isSystem ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                                                {role.isSystem ? <Shield className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                                            </div>
                                            <div>
                                                <h3 className={`font-bold text-sm ${selectedRole?.id === role.id && !isCreating ? 'text-blue-700 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}>
                                                    {role.name}
                                                </h3>
                                                <p className="text-xs text-gray-400">
                                                    {role.permissions?.length || 0} permisos
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {isCreating && (
                                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 shadow-bold dark:bg-blue-900/20 dark:border-blue-800">
                                    <span className="text-blue-600 dark:text-blue-300 font-bold text-sm">+ Nuevo Rol</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* RIGHT: Permission Matrix */}
                    <div className="w-2/3 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col flex-1">
                        {(selectedRole || isCreating) ? (
                            <>
                                {/* Header */}
                                <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                    <div className="w-full">
                                        <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Nombre del Rol</label>
                                        <input
                                            type="text"
                                            className="w-full text-xl font-bold bg-transparent border-b-2 border-transparent hover:border-gray-200 focus:border-blue-500 outline-none text-gray-900 dark:text-white transition-colors"
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Nombre del Rol..."
                                            disabled={selectedRole?.isSystem && selectedRole?.id === 'admin'} // Admin name locked safely
                                        />
                                    </div>
                                    <div className="flex gap-2 shrink-0">
                                        {selectedRole && !selectedRole.isSystem && !isCreating && (
                                            <button
                                                onClick={handleDelete}
                                                className="px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg font-medium transition-colors border border-red-100"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                        <button
                                            onClick={handleSave}
                                            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-lg shadow-blue-200 dark:shadow-none transition-all active:scale-95 flex items-center gap-2"
                                        >
                                            <Save className="w-4 h-4" />
                                            Guardar
                                        </button>
                                    </div>
                                </div>

                                {/* Matrix Content */}
                                <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        {PERMISSION_GROUPS.map(group => (
                                            <div key={group.name} className="bg-gray-50 dark:bg-gray-700/30 rounded-xl p-5 border border-gray-100 dark:border-gray-700/50">
                                                <h3 className="font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                                                    {group.name}
                                                </h3>
                                                <div className="space-y-3">
                                                    {group.permissions.map(perm => {
                                                        const isChecked = formData.permissions.includes(perm.id);
                                                        const isDisabled = selectedRole?.id === 'admin' && !isCreating; // Admin always has all

                                                        return (
                                                            <label key={perm.id} className={`flex items-start cursor-pointer group/perm ${isDisabled ? 'opacity-70 cursor-not-allowed' : ''}`}>
                                                                <div className="relative flex items-center mt-0.5">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="peer sr-only"
                                                                        checked={isChecked}
                                                                        onChange={() => !isDisabled && togglePermission(perm.id)}
                                                                        disabled={isDisabled}
                                                                    />
                                                                    <div className={`
                                                                        w-5 h-5 border-2 rounded transition-all flex items-center justify-center
                                                                        ${isChecked
                                                                            ? 'bg-blue-500 border-blue-500 text-white'
                                                                            : 'bg-white border-gray-300 dark:bg-gray-700 dark:border-gray-500 text-transparent hover:border-blue-400'
                                                                        }
                                                                    `}>
                                                                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                                    </div>
                                                                </div>
                                                                <span className="ml-3 text-sm text-gray-600 dark:text-gray-300 group-hover/perm:text-gray-900 dark:group-hover/perm:text-white transition-colors">
                                                                    {perm.label}
                                                                </span>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                <Shield className="w-16 h-16 mb-4 opacity-20" />
                                <p>Selecciona un rol para editar o crea uno nuevo</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Layout>
    );
};

export default RoleManager;
