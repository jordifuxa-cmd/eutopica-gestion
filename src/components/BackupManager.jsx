import React, { useState, useRef } from 'react';
import { db } from '../services/firebase';
import { collection, getDocs, writeBatch, doc } from 'firebase/firestore';
import { Download, Upload, AlertTriangle, FileJson, CheckCircle, Loader2 } from 'lucide-react';

const COLLECTIONS_TO_BACKUP = [
    'products',
    'product_variants',
    'locations',
    'users',
    'rentals',
    'history',
    'movements',
    'product_recipes'
];

const BackupManager = () => {
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState('');
    const [progress, setProgress] = useState(0);
    const [totalToProcess, setTotalToProcess] = useState(0);
    const fileInputRef = useRef(null);

    const handleExport = async () => {
        setLoading(true);
        setStatus('Preparando descarga...');
        try {
            const backupData = {
                metadata: {
                    timestamp: new Date().toISOString(),
                    version: '1.0',
                    collections: COLLECTIONS_TO_BACKUP
                }
            };

            for (const colName of COLLECTIONS_TO_BACKUP) {
                setStatus(`Descargando colección: ${colName}...`);
                const snapshot = await getDocs(collection(db, colName));
                backupData[colName] = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }));
            }

            const fileName = `firestore-backup-${new Date().toISOString().split('T')[0]}.json`;
            const jsonStr = JSON.stringify(backupData, null, 2);
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);

            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setStatus('Backup descargado correctamente.');
        } catch (error) {
            console.error("Error exporting backup:", error);
            setStatus(`Error al exportar: ${error.message}`);
        } finally {
            setLoading(false);
            setTimeout(() => setStatus(''), 5000);
        }
    };

    const handleImportClick = () => {
        if (window.confirm("⚠️ ADVERTENCIA CRÍTICA ⚠️\n\nEstás a punto de RESTAURAR datos en la base de datos de producción.\n\n- Esto SOBREESCRIBIRÁ los documentos existentes que coincidan con los IDs del backup.\n- Los datos nuevos creados después del backup se mantendrán (no es un borrado total).\n\n¿Estás 100% seguro de que quieres continuar?")) {
            fileInputRef.current.click();
        }
    };

    const handleFileChange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                await processImport(data);
            } catch (error) {
                console.error("JSON Parse Error:", error);
                setStatus('Error: El archivo no es un JSON válido.');
            } finally {
                if (fileInputRef.current) fileInputRef.current.value = '';
            }
        };
        reader.readAsText(file);
    };

    const processImport = async (data) => {
        setLoading(true);
        setProgress(0);

        try {
            // Count total docs to provide progress
            let totalDocs = 0;
            COLLECTIONS_TO_BACKUP.forEach(key => {
                if (data[key]) totalDocs += data[key].length;
            });
            setTotalToProcess(totalDocs);

            if (totalDocs === 0) {
                throw new Error("El archivo no contiene datos válidos de las colecciones esperadas.");
            }

            let processedCount = 0;

            for (const colName of COLLECTIONS_TO_BACKUP) {
                if (!data[colName] || !Array.isArray(data[colName])) continue;

                const docs = data[colName];
                const chunks = [];
                // Chunk size 400 (safe limit < 500)
                for (let i = 0; i < docs.length; i += 400) {
                    chunks.push(docs.slice(i, i + 400));
                }

                for (const chunk of chunks) {
                    const batch = writeBatch(db);
                    chunk.forEach(item => {
                        const { id, ...docData } = item;
                        if (!id) return;
                        const docRef = doc(db, colName, id);
                        batch.set(docRef, docData); // Overwrite/Merge logic
                    });

                    await batch.commit();
                    processedCount += chunk.length;

                    // Update UI
                    setProgress(processedCount);
                    setStatus(`Restaurando ${colName}: ${processedCount} / ${totalDocs} documentos...`);
                }
            }

            setStatus('✅ Restauración completada con éxito.');
        } catch (error) {
            console.error("Import Error:", error);
            setStatus(`❌ Error crítico durante la importación: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-xl">
                    <Download className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">Copias de Seguridad</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Descarga o restaura toda la base de datos de Firestore.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Export Card */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 bg-gray-50 dark:bg-gray-800/50 hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <FileJson className="w-8 h-8 text-green-500" />
                        <span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full font-bold">JSON</span>
                    </div>
                    <h3 className="font-bold text-gray-900 dark:text-white mb-2">Exportar Base de Datos</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 h-10">
                        Genera un archivo JSON con todos los productos, variantes, historial y usuarios.
                    </p>
                    <button
                        onClick={handleExport}
                        disabled={loading}
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-sm transition-all flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        {loading ? 'Procesando...' : 'Descargar Backup'}
                    </button>
                </div>

                {/* Import Card */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 bg-gray-50 dark:bg-gray-800/50 hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                        <AlertTriangle className="w-8 h-8 text-amber-500" />
                        <span className="bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-full font-bold">ZONA PELIGROSA</span>
                    </div>
                    <h3 className="font-bold text-gray-900 dark:text-white mb-2">Restaurar Base de Datos</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 h-10">
                        Sobreescribe los datos actuales con un archivo de backup previo.
                    </p>

                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept="application/json"
                        className="hidden"
                    />

                    <button
                        onClick={handleImportClick}
                        disabled={loading}
                        className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg shadow-sm transition-all flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        {loading ? 'Restaurando...' : 'Restaurar en Firestore'}
                    </button>
                </div>
            </div>

            {/* Status & Progress */}
            {status && (
                <div className="mt-6 p-4 bg-gray-100 dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 animate-fadeIn">
                    <div className="flex items-center gap-3">
                        {loading ? <Loader2 className="w-5 h-5 text-blue-500 animate-spin" /> : <CheckCircle className="w-5 h-5 text-green-500" />}
                        <span className="font-medium text-gray-700 dark:text-gray-300 text-sm">{status}</span>
                    </div>
                    {totalToProcess > 0 && loading && (
                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 mt-3 overflow-hidden">
                            <div
                                className="bg-blue-600 h-2.5 rounded-full transition-all duration-300 ease-out"
                                style={{ width: `${(progress / totalToProcess) * 100}%` }}
                            ></div>
                        </div>
                    )}
                </div>
            )}

            <div className="mt-8 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-900/30 rounded-lg">
                <h4 className="font-bold text-blue-800 dark:text-blue-300 text-sm mb-2">Colecciones Incluidas:</h4>
                <div className="flex flex-wrap gap-2">
                    {COLLECTIONS_TO_BACKUP.map(col => (
                        <span key={col} className="text-xs bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 px-2 py-1 rounded font-mono">
                            {col}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default BackupManager;
