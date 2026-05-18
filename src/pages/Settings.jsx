import React from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import BackupManager from '../components/BackupManager';
import LocationManager from '../components/LocationManager';
import { repairProductIds, exportStockForExcel } from '../services/productService';
import { Shield, Wrench, RefreshCw, Download, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';

const Settings = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const [repairing, setRepairing] = React.useState(false);
    const [exporting, setExporting] = React.useState(false);

    const handleRepairIds = async () => {
        if (!window.confirm("¿Ejecutar reparación de IDs? Esto escaneará todos los productos.")) return;

        setRepairing(true);
        try {
            const count = await repairProductIds();
            alert(`✅ Proceso completado.\n\nSe han reparado ${count} variantes corruptas.`);
            window.location.reload();
        } catch (error) {
            console.error(error);
            alert("❌ Error al reparar IDs. Revisa la consola.");
            setRepairing(false);
        }
    };

    const handleExportExcel = async () => {
        setExporting(true);
        try {
            // 1. Fetch Data
            const data = await exportStockForExcel();

            if (!data || !data.resumenGlobal || data.resumenGlobal.length === 0) {
                alert("No hay datos para exportar.");
                setExporting(false);
                return;
            }

            const wb = XLSX.utils.book_new();

            // Hoja 1: Resumen Global
            const ws1 = XLSX.utils.json_to_sheet(data.resumenGlobal);
            ws1['!cols'] = [
                { wch: 40 }, // Nombre del Producto
                { wch: 18 }, // Stock Almacén 1
                { wch: 18 }, // Stock Almacén 2
                { wch: 15 }  // Stock Total
            ];
            XLSX.utils.book_append_sheet(wb, ws1, "Resumen Global");

            // Hoja 2: Detalle por Ubicación
            const ws2 = XLSX.utils.json_to_sheet(data.detalleUbicacion);
            ws2['!cols'] = [
                { wch: 20 }, // Ubicación
                { wch: 40 }, // Producto
                { wch: 15 }, // Almacén
                { wch: 12 }  // Cantidad
            ];
            XLSX.utils.book_append_sheet(wb, ws2, "Detalle por Ubicación");

            // Hoja 3: 🚨 Sin Ubicar
            const ws3 = XLSX.utils.json_to_sheet(data.sinUbicar);
            ws3['!cols'] = [
                { wch: 40 }, // Producto
                { wch: 15 }, // Almacén
                { wch: 12 }  // Cantidad
            ];
            XLSX.utils.book_append_sheet(wb, ws3, "🚨 Sin Ubicar");

            // 4. Generate Filename
            const dateStr = format(new Date(), 'yyyy-MM-dd_HH-mm');
            const fileName = `inventario_pedidos_${dateStr}.xlsx`;

            // 5. Download
            XLSX.writeFile(wb, fileName);

        } catch (error) {
            console.error("Error exporting excel:", error);
            alert("❌ Error al generar el Excel.");
        } finally {
            setExporting(false);
        }
    };

    if (!isAdmin) {
        return (
            <Layout>
                <div className="flex flex-col items-center justify-center h-[50vh] text-center">
                    <Shield className="w-16 h-16 text-gray-300 mb-4" />
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">Acceso Restringido</h2>
                    <p className="text-gray-500 dark:text-gray-400">Solo los administradores pueden acceder a la configuración.</p>
                </div>
            </Layout>
        );
    }

    return (
        <Layout>
            <div className="max-w-4xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">Configuración</h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">Gestión del sistema y copias de seguridad.</p>
                </div>

                <div className="space-y-8">
                    {/* Backup Section */}
                    <section>
                        <h2 className="text-sm uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold mb-4 ml-1">
                            Base de Datos
                        </h2>
                        <BackupManager />
                    </section>

                    {/* Export Section */}
                    <section>
                        <h2 className="text-sm uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold mb-4 ml-1">
                            Exportar Datos
                        </h2>
                        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="font-bold text-gray-900 dark:text-white">Hoja de Pedidos</h3>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                        Descarga un Excel simple con Productos y Stock Total para realizar pedidos.
                                    </p>
                                </div>
                                <button
                                    onClick={handleExportExcel}
                                    disabled={exporting}
                                    className="flex items-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {exporting ? (
                                        <>
                                            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                                            Generando...
                                        </>
                                    ) : (
                                        <>
                                            <FileSpreadsheet className="w-4 h-4 mr-2" />
                                            Descargar .xlsx
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-sm uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold mb-4 ml-1">
                            Mantenimiento
                        </h2>
                        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="font-bold text-gray-900 dark:text-white">Reparación de IDs</h3>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                        Detecta y corrige productos que se guardaron con identificadores temporales.
                                    </p>
                                </div>
                                <button
                                    onClick={handleRepairIds}
                                    disabled={repairing}
                                    className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {repairing ? (
                                        <>
                                            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                                            Reparando...
                                        </>
                                    ) : (
                                        <>
                                            <Wrench className="w-4 h-4 mr-2" />
                                            Reparar IDs Temporales
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Location Management Section */}
                    <section>
                        <LocationManager />
                    </section>

                    {/* Future Sections (e.g., General Settings, etc.) */}
                </div>
            </div>
        </Layout>
    );
};

export default Settings;
