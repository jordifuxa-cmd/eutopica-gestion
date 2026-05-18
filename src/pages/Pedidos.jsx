import React, { useState, useEffect } from 'react';
import { Upload, PackageSearch, PlusCircle, CheckCircle2, Printer, X, Loader2, AlertTriangle, Pencil, Trash2, Truck, Undo2, ArchiveRestore, History, Paperclip } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToOrders, createFakeOrder, updateOrderStatus, createOrder, updateFullOrder, deleteOrder, deleteOrderPermanently, archivePreparedOrders, uploadShippingLabel, cleanUpExpiredLabels } from '../services/ordersService';
import { analizarAlbaranPDF } from '../services/aiService';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const Pedidos = () => {
  const [activeTab, setActiveTab] = useState('gestion'); // 'gestion', 'historial' or 'almacen'
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('pedidos_cache');
      if (saved) {
        return JSON.parse(saved).map(o => ({
          ...o,
          fecha: new Date(o.fecha)
        }));
      }
    } catch (e) {
      console.error("Error loading cached orders:", e);
    }
    return [];
  });
  
  // Modal State
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [previewOrder, setPreviewOrder] = useState(null);
  const [checkedItems, setCheckedItems] = useState([]);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [uploadingLabelId, setUploadingLabelId] = useState(null);

  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    const unsubscribe = subscribeToOrders((newOrders) => {
      setOrders(newOrders);
      try {
        localStorage.setItem('pedidos_cache', JSON.stringify(newOrders));
      } catch (e) {
        console.error("Error saving orders cache:", e);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleOpenPicking = (order) => {
    setSelectedOrder(order);
    setCheckedItems([]);
  };

  const handleToggleItem = (index) => {
    setCheckedItems(prev => 
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
  };

  const handleCompleteOrder = async () => {
    if (selectedOrder) {
      await updateOrderStatus(selectedOrder.id, 'Preparado');
      setSelectedOrder(null);
      setCheckedItems([]);
    }
  };

  const handleConfirmPreview = async () => {
    if (previewOrder) {
      if (previewOrder.id) {
        await updateFullOrder(previewOrder.id, previewOrder);
      } else {
        await createOrder(previewOrder);
      }
      setPreviewOrder(null);
    }
  };

  const handleEditOrder = (order) => {
    // Deep copy to avoid mutating the original until saved
    setPreviewOrder(JSON.parse(JSON.stringify(order)));
  };

  const handleDeleteOrder = async (orderId) => {
    if (window.confirm("¿Estás seguro de que quieres eliminar este pedido? Esta acción no se puede deshacer.")) {
      await deleteOrder(orderId);
    }
  };

  const handlePermanentDelete = async (order) => {
    if (window.confirm("¿Eliminar este pedido DEFINITIVAMENTE? Se borrarán también los archivos adjuntos en Storage y no se podrá recuperar.")) {
      try {
        await deleteOrderPermanently(order);
      } catch (error) {
        console.error("Error deleting order:", error);
        alert("Error al eliminar el pedido.");
      }
    }
  };

  const handleCancelPreview = () => {
    setPreviewOrder(null);
  };

  const handleRevertOrder = async (e, orderId) => {
    e.stopPropagation();
    if (window.confirm("¿Devolver este pedido a la lista de pendientes?")) {
      await updateOrderStatus(orderId, 'Pendiente');
    }
  };

  const handleArchiveDaily = async () => {
    if (window.confirm("¿Confirmar que todos los paquetes han sido recogidos? Esto archivará los pedidos preparados y los ocultará de las listas activas.")) {
      await archivePreparedOrders();
    }
  };

  const handleRestoreOrder = async (orderId) => {
    if (window.confirm("¿Estás seguro de que quieres devolver este pedido a la lista activa (Pendiente)?")) {
      await updateOrderStatus(orderId, 'Pendiente');
    }
  };

  const handleUploadLabel = async (e, order) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingLabelId(order.id);
    try {
      await uploadShippingLabel(order.id, file);
    } catch (error) {
      console.error("Error guardando etiqueta en Storage:", error);
      alert("Error al subir la etiqueta.");
    } finally {
      setUploadingLabelId(null);
      e.target.value = ''; // Reset input
    }
  };

  const activeOrders = orders.filter(o => o.estado !== 'Archivado');
  const archivedOrders = orders.filter(o => o.estado === 'Archivado');

  const renderConfidenceBadge = (order) => {
    const hasMissingData = !order.cliente || !order.productos?.length || order.productos.some(p => !p.cantidad || p.cantidad <= 0);
    const score = order.confidence_score;
    const isEdited = order.is_manually_edited;

    if (hasMissingData || (score !== undefined && score < 70)) {
       return (
         <span className="flex items-center gap-1 text-xs font-bold px-2 py-1 bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400 rounded-lg whitespace-nowrap" title="Datos críticos faltantes o baja confianza">
           <AlertTriangle className="w-3 h-3" /> Crítico
         </span>
       );
    }
    
    if (score !== undefined && score >= 70 && score <= 90) {
       return (
         <span className="flex items-center gap-1 text-xs font-bold px-2 py-1 bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400 rounded-lg whitespace-nowrap" title={`Confianza IA: ${score}%`}>
           <AlertTriangle className="w-3 h-3" /> Revisar
         </span>
       );
    }
    
    if (score !== undefined && score > 90 && !isEdited) {
       return (
         <span className="flex items-center gap-1 text-xs font-bold px-2 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 rounded-lg whitespace-nowrap" title={`Alta confianza IA: ${score}%`}>
           <CheckCircle2 className="w-3 h-3" /> IA Alta
         </span>
       );
    }
    
    if (isEdited) {
       return (
         <span className="flex items-center gap-1 text-xs font-bold px-2 py-1 bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-400 rounded-lg whitespace-nowrap" title="Editado manualmente">
           <Pencil className="w-3 h-3" /> Editado
         </span>
       );
    }

    return null;
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsProcessingFile(true);

    try {
      // 1. Extraer texto del PDF localmente usando pdf.js
      const fileUrl = URL.createObjectURL(file);
      const loadingTask = pdfjsLib.getDocument(fileUrl);
      const pdf = await loadingTask.promise;
      
      let extractedText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          extractedText += textContent.items.map(item => item.str).join(' ') + '\n';
      }
      URL.revokeObjectURL(fileUrl);

      if (!extractedText.trim()) {
         throw new Error("No pudimos extraer texto del PDF.");
      }

      // 2. Process directly via Gemini API text context
      const extractedData = await analizarAlbaranPDF(extractedText);

      // 3. Set for preview instead of direct creation
      setPreviewOrder(extractedData);

      e.target.value = ''; // Reset input
    } catch (error) {
      console.error("Error procesando el PDF:", error);
      alert(error.message || "Hubo un error al procesar el albarán con la IA.");
    } finally {
      setIsProcessingFile(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-screen">
      {/* Header and Tabs */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-6">Pedidos</h1>
        
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
          <button
            onClick={() => setActiveTab('gestion')}
            className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'gestion'
                ? 'bg-white dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Vista de Gestión
          </button>
          <button
            onClick={() => {
              setActiveTab('historial');
              cleanUpExpiredLabels(orders);
            }}
            className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'historial'
                ? 'bg-white dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Historial
          </button>
          <button
            onClick={() => setActiveTab('almacen')}
            className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'almacen'
                ? 'bg-white dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Vista de Almacén
          </button>
        </div>
      </div>

      {/* Content */}
      {activeTab === 'gestion' ? (
        <div className="animate-fadeIn">
          <div className="flex justify-end gap-3 mb-4">
            {isAdmin && (
              <button 
                onClick={createFakeOrder} 
                className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-5 py-2.5 rounded-xl font-semibold transition-all border border-slate-200 dark:border-slate-700"
              >
                <PlusCircle className="w-4 h-4" />
                Generar Pedido de Prueba
              </button>
            )}
            {isAdmin && (
               isProcessingFile ? (
                   <button disabled className="flex items-center gap-2 bg-slate-400 dark:bg-slate-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg transition-all cursor-not-allowed">
                       <Loader2 className="w-4 h-4 animate-spin" />
                       Analizando albarán con IA...
                   </button>
               ) : (
                   <div className="flex gap-3">
                     <button
                       onClick={handleArchiveDaily}
                       className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg transition-all"
                     >
                       <Truck className="w-4 h-4 hidden sm:block" />
                       Finalizar Salida de Repartidores
                     </button>
                     <label className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-cyan-500/20 transition-all cursor-pointer">
                         <Upload className="w-4 h-4" />
                         Subir Pedido (PDF)
                         <input 
                             type="file" 
                             accept=".pdf" 
                             className="hidden" 
                             onChange={handleFileUpload}
                         />
                     </label>
                   </div>
               )
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                    <th className="p-4 font-medium">ID</th>
                    <th className="p-4 font-medium">Cliente</th>
                    <th className="p-4 font-medium">Origen</th>
                    <th className="p-4 font-medium">Fecha</th>
                    <th className="p-4 font-medium">Estado</th>
                    <th className="p-4 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {activeOrders.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-12 text-center text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col items-center justify-center">
                          <PackageSearch className="w-12 h-12 mb-4 text-slate-300 dark:text-slate-600" />
                          <p>No hay pedidos activos registrados aún.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    activeOrders.map(order => (
                      <tr key={order.id} className="border-b border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-4 text-sm font-medium text-slate-900 dark:text-white">
                          <span className="text-xs text-slate-500 block">ID: {order.id.slice(0, 8)}</span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <div className="font-medium text-slate-900 dark:text-white">{order.cliente}</div>
                            {renderConfidenceBadge(order)}
                          </div>
                          <div className="text-xs text-slate-500">{order.productos?.length || 0} productos</div>
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-lg">
                            {order.origen}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-slate-600 dark:text-slate-400">
                          {order.fecha.toLocaleDateString()} {order.fecha.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-1 text-xs font-medium rounded-lg ${
                            order.estado === 'Pendiente' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400' :
                            order.estado === 'Preparado' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400' :
                            'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400'
                          }`}>
                            {order.estado}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-2">
                            <label className={`p-2 rounded-lg transition-colors cursor-pointer flex items-center justify-center ${order.labelUrl ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-500/30' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'} ${uploadingLabelId === order.id ? 'opacity-50 cursor-not-allowed' : ''}`} title={order.labelUrl ? "Cambiar Etiqueta (Adjunta)" : "Adjuntar Etiqueta"}>
                              {uploadingLabelId === order.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Paperclip className="w-4 h-4" />
                              )}
                              <input 
                                type="file" 
                                accept=".pdf,image/*" 
                                className="hidden" 
                                onChange={(e) => handleUploadLabel(e, order)}
                                disabled={uploadingLabelId === order.id}
                              />
                            </label>
                            <button onClick={() => handleEditOrder(order)} className="p-2 text-slate-400 hover:text-cyan-500 hover:bg-cyan-500/10 rounded-lg transition-colors" title="Editar">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDeleteOrder(order.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors" title="Eliminar">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'historial' ? (
        <div className="animate-fadeIn">
          <div className="mb-6 flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <History className="w-5 h-5 text-slate-500" />
                Historial de Envíos
              </h2>
              <p className="text-sm text-slate-500 mt-1">Consulta y recupera los pedidos que ya han sido archivados tras salir de almacén.</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                    <th className="p-4 font-medium">ID</th>
                    <th className="p-4 font-medium">Cliente</th>
                    <th className="p-4 font-medium">Origen</th>
                    <th className="p-4 font-medium">Fecha</th>
                    <th className="p-4 font-medium">Estado</th>
                    <th className="p-4 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {archivedOrders.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-12 text-center text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col items-center justify-center">
                          <History className="w-12 h-12 mb-4 text-slate-300 dark:text-slate-600" />
                          <p>No hay pedidos archivados en el historial.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    archivedOrders.map(order => (
                      <tr key={order.id} className="border-b border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors opacity-75 hover:opacity-100">
                        <td className="p-4 text-sm font-medium text-slate-900 dark:text-white">
                          <span className="text-xs text-slate-500 block">ID: {order.id.slice(0, 8)}</span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <div className="font-medium text-slate-900 dark:text-white">{order.cliente}</div>
                          </div>
                          <div className="text-xs text-slate-500">{order.productos?.length || 0} productos</div>
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-lg">
                            {order.origen}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-slate-600 dark:text-slate-400">
                          {order.fecha.toLocaleDateString()} {order.fecha.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-200 text-slate-600 dark:bg-slate-600/50 dark:text-slate-300">
                            {order.estado}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button onClick={() => handleRestoreOrder(order.id)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-cyan-600 bg-cyan-50 hover:bg-cyan-100 dark:text-cyan-400 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 rounded-lg transition-colors" title="Recuperar pedido a pendientes">
                              <ArchiveRestore className="w-4 h-4" />
                              Recuperar
                            </button>
                            <button onClick={() => handlePermanentDelete(order)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 dark:text-red-400 dark:bg-red-500/10 dark:hover:bg-red-500/20 rounded-lg transition-colors" title="Eliminar Definitivamente">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="fixed inset-0 z-50 bg-slate-900 p-6 md:p-12 overflow-auto flex flex-col pt-16">
          <div className="flex justify-between items-center mb-12 px-4">
            <h1 className="text-4xl md:text-6xl font-black text-white tracking-tight">Carga de Trabajo</h1>
            <button 
              onClick={() => setActiveTab('gestion')}
              className="text-white hover:text-cyan-400 bg-slate-800 px-6 py-3 rounded-xl text-xl font-bold transition-colors shadow-lg"
            >
              Cerrar Vista TV
            </button>
          </div>
          
          {/* SECCIÓN 1: PENDIENTES */}
          <div className="mb-12">
            <h2 className="text-2xl font-bold text-slate-400 px-4 mb-6 uppercase tracking-wider">Pedidos en Preparación</h2>
            {activeOrders.filter(o => o.estado === 'Pendiente').length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 px-4">
                 {activeOrders.filter(o => o.estado === 'Pendiente').map(order => (
                   <div
                     key={order.id}
                     onClick={() => handleOpenPicking(order)}
                     className={`bg-slate-800 rounded-3xl p-8 cursor-pointer hover:bg-slate-700 hover:scale-[1.02] hover:shadow-2xl hover:shadow-cyan-900/20 transition-all duration-300 border ${order.confidence_score < 80 && order.confidence_score !== undefined ? 'border-amber-500/50 shadow-lg shadow-amber-500/10' : 'border-slate-700/50'} flex flex-col justify-between min-h-[240px]`}
                   >
                      <div className="flex justify-between items-start mb-6 gap-4">
                         <div className="flex flex-col gap-1">
                           <h2 className="text-2xl xl:text-3xl font-extrabold text-white leading-tight break-words">{order.cliente}</h2>
                           {order.confidence_score < 70 && order.confidence_score !== undefined && (
                             <span className="flex items-center gap-1 text-red-400 text-sm font-bold mt-1">
                               <AlertTriangle className="w-4 h-4" /> DATOS CRÍTICOS / REVISAR
                             </span>
                           )}
                           {order.confidence_score >= 70 && order.confidence_score <= 90 && order.confidence_score !== undefined && (
                             <span className="flex items-center gap-1 text-amber-400 text-sm font-bold mt-1">
                               <AlertTriangle className="w-4 h-4" /> REVISAR MANUALMENTE
                             </span>
                           )}
                         </div>
                         <span className="px-4 py-2 shrink-0 rounded-xl text-sm md:text-base font-bold tracking-widest uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">
                             {order.estado}
                         </span>
                      </div>
  
                      <div className="flex items-end justify-between mt-auto">
                          <div className="flex flex-col gap-2">
                             <span className="text-slate-400 text-sm font-semibold uppercase tracking-wider">Origen de Venta</span>
                             <span className="bg-slate-900/80 px-4 py-2 rounded-xl text-slate-300 text-lg md:text-xl font-semibold border border-slate-700 inline-block w-fit">
                               {order.origen}
                             </span>
                          </div>
                          <div className="flex flex-col items-center gap-3">
                             {order.labelUrl && (
                                <button 
                                  onClick={(e) => { e.stopPropagation(); window.open(order.labelUrl, '_blank'); }}
                                  className="flex items-center gap-2 bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 px-4 py-2 rounded-xl text-sm font-bold transition-colors border border-blue-500/20 shadow-lg"
                                >
                                  <Printer className="w-4 h-4" /> Etiqueta
                                </button>
                             )}
                             <div className="flex flex-col items-center bg-slate-900/50 px-6 py-3 rounded-2xl border border-slate-700">
                                 <span className="text-4xl md:text-5xl font-black text-white">{order.productos?.length || 0}</span>
                                 <span className="text-slate-400 font-medium text-sm md:text-base uppercase tracking-wider">Artículos</span>
                             </div>
                          </div>
                      </div>
                   </div>
                 ))}
              </div>
            ) : (
              <div className="px-4 py-12 text-center bg-slate-800/50 rounded-3xl border border-slate-700/50 border-dashed">
                 <p className="text-2xl font-semibold text-slate-500">No hay pedidos pendientes de preparar</p>
              </div>
            )}
          </div>

          {/* SECCIÓN 2: PREPARADOS (Listos para Envío) */}
          <div>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center px-4 mb-6 gap-4">
              <h2 className="text-xl font-bold text-slate-500 uppercase tracking-wider flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6" /> Listos para Envío
              </h2>
              {activeOrders.filter(o => o.estado === 'Preparado').length > 0 && (
                <button
                  onClick={async () => {
                    if (window.confirm("¿Estás seguro de que el transportista se ha llevado TODOS los paquetes listos?")) {
                      await archivePreparedOrders();
                    }
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-transparent border-2 border-orange-500 text-orange-500 hover:bg-orange-500 hover:text-white rounded-xl font-bold transition-all shadow-[0_0_15px_rgba(249,115,22,0.15)] hover:shadow-[0_0_20px_rgba(249,115,22,0.4)]"
                >
                  <Truck className="w-5 h-5" />
                  Confirmar Recogida del Camión
                </button>
              )}
            </div>
            {activeOrders.filter(o => o.estado === 'Preparado').length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 px-4 pb-12">
                  {activeOrders.filter(o => o.estado === 'Preparado').map(order => (
                    <div
                      key={order.id}
                      className="bg-slate-900/60 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                       <h3 className="text-sm md:text-base font-bold text-slate-400 truncate mb-1" title={order.cliente}>{order.cliente}</h3>
                       <button 
                         onClick={(e) => handleRevertOrder(e, order.id)}
                         className="text-slate-600 hover:text-amber-500 hover:bg-amber-500/10 p-1.5 rounded-lg transition-colors shrink-0"
                         title="Revertir a Pendiente"
                       >
                         <Undo2 className="w-4 h-4" />
                       </button>
                     </div>
                      <div className="flex justify-between items-end mt-auto">
                        <span className="text-xs font-semibold text-slate-600 uppercase bg-slate-800 px-2 py-1 rounded-md truncate max-w-[50%]">{order.origen}</span>
                        <span className="text-lg font-black text-slate-500">{order.productos?.length || 0} art.</span>
                      </div>
                      <div className="pt-2 border-t border-slate-800/80">
                        {order.labelUrl ? (
                          <button 
                            onClick={(e) => { e.stopPropagation(); window.open(order.labelUrl, '_blank'); }}
                            className="w-full flex justify-center items-center gap-1.5 bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 px-3 py-2 rounded-xl text-xs font-bold transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" /> Imprimir Etiqueta
                          </button>
                        ) : (
                          <div className="flex justify-center items-center gap-1.5 text-red-400/80 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-xl text-xs font-bold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Falta Etiqueta
                          </div>
                        )}
                      </div>
                    </div>
                 ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Modal de Picking */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 md:p-8 animate-fadeIn">
          <div className="bg-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-700 overflow-hidden">
            {/* Header */}
            <div className="px-8 py-6 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
              <div>
                <h2 className="text-3xl lg:text-4xl font-black text-white">{selectedOrder.cliente}</h2>
                <p className="text-slate-400 mt-1 font-medium text-lg">Preparación de Pedido - {selectedOrder.origen}</p>
              </div>
              <button 
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 p-3 rounded-full transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-8 h-8" />
              </button>
            </div>

            {/* Checklist */}
            <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-4 custom-scrollbar">
              {selectedOrder.productos?.map((prod, idx) => {
                const isChecked = checkedItems.includes(idx);
                return (
                  <div 
                    key={idx}
                    onClick={() => handleToggleItem(idx)}
                    className={`p-6 md:p-8 rounded-2xl flex items-center justify-between cursor-pointer transition-all duration-200 border-2 ${
                      isChecked 
                        ? 'bg-green-600 border-green-500 text-white shadow-lg shadow-green-900/20 scale-[1.02]' 
                        : 'bg-slate-700 border-slate-600 hover:bg-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-6">
                      <div className={`w-12 h-12 md:w-16 md:h-16 rounded-full flex justify-center items-center shrink-0 ${
                        isChecked ? 'bg-white text-green-600' : 'bg-slate-800 text-slate-400'
                      }`}>
                        <CheckCircle2 className={`w-8 h-8 md:w-10 md:h-10 ${isChecked ? 'opacity-100' : 'opacity-30'}`} />
                      </div>
                      <span className="text-2xl md:text-4xl font-bold">{prod.nombre}</span>
                    </div>
                    <div className="text-3xl md:text-5xl font-black bg-black/20 px-6 py-2 rounded-xl">
                      {prod.cantidad}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Actions */}
            <div className="p-6 md:p-8 border-t border-slate-700 bg-slate-900/80 flex flex-col md:flex-row gap-4 md:gap-6">
               <button 
                 onClick={() => alert('Simulando impresión de etiqueta...')}
                 className="flex-1 flex justify-center items-center gap-3 bg-blue-600 hover:bg-blue-500 text-white py-5 rounded-2xl text-xl lg:text-2xl font-bold transition-colors"
               >
                 <Printer className="w-8 h-8" />
                 Imprimir Etiqueta
               </button>
               
               <button 
                 onClick={handleCompleteOrder}
                 disabled={checkedItems.length !== (selectedOrder.productos?.length || 0) || selectedOrder.productos?.length === 0}
                 className="flex-[2] flex justify-center items-center gap-3 bg-green-600 hover:bg-green-500 disabled:opacity-50 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed text-white py-5 rounded-2xl text-xl lg:text-2xl font-black transition-all"
               >
                 <CheckCircle2 className="w-8 h-8" />
                 Completar Pedido
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Revisión IA */}
      {previewOrder && (
        <div className="fixed inset-0 z-[70] bg-slate-900/95 backdrop-blur-sm flex items-center justify-center p-4 md:p-8 animate-fadeIn">
          <div className="bg-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-700 overflow-hidden">
            {/* Header */}
            <div className="px-6 md:px-8 py-5 md:py-6 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
              <div>
                <h2 className="text-xl md:text-2xl font-bold text-white flex flex-wrap items-center gap-2">
                  {previewOrder.id ? 'Editar Pedido' : 'Revisión de Datos Extraídos'}
                  {!previewOrder.id && renderConfidenceBadge(previewOrder)}
                </h2>
                <p className="text-slate-400 mt-1 text-xs md:text-sm">
                  {previewOrder.id ? 'Modifica los datos del pedido y guarda los cambios.' : 'Por favor, revisa y corrige la información antes de guardarla.'}
                </p>
              </div>
              <button onClick={handleCancelPreview} className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 p-2 md:p-3 rounded-full transition-colors shrink-0 ml-2">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Form */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Cliente</label>
                  <input
                    type="text"
                    value={previewOrder.cliente || ''}
                    onChange={(e) => setPreviewOrder({...previewOrder, cliente: e.target.value, is_manually_edited: true})}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Origen</label>
                  <select
                    value={previewOrder.origen || ''}
                    onChange={(e) => setPreviewOrder({...previewOrder, origen: e.target.value, is_manually_edited: true})}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all"
                  >
                    <option value="Amazon">Amazon</option>
                    <option value="PrestaShop">PrestaShop</option>
                    <option value="Web">Web</option>
                    <option value="Teléfono">Teléfono</option>
                    <option value="Interno">Interno</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-400 mb-3">Productos Extraídos</label>
                <div className="space-y-3">
                  {previewOrder.productos?.map((prod, idx) => (
                    <div key={idx} className="flex gap-4 items-start bg-slate-900/50 p-4 rounded-2xl border border-slate-700/50">
                      <div className="flex-1">
                        <label className="text-xs text-slate-500 mb-1 block">Nombre del Producto</label>
                        <input
                          type="text"
                          value={prod.nombre || ''}
                          onChange={(e) => {
                            const newProds = [...previewOrder.productos];
                            newProds[idx].nombre = e.target.value;
                            setPreviewOrder({...previewOrder, productos: newProds, is_manually_edited: true});
                          }}
                          className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-1 focus:ring-cyan-500 outline-none"
                        />
                      </div>
                      <div className="w-24 shrink-0">
                        <label className="text-xs text-slate-500 mb-1 block">Cantidad</label>
                        <input
                          type="number"
                          value={prod.cantidad || 0}
                          onChange={(e) => {
                            const newProds = [...previewOrder.productos];
                            newProds[idx].cantidad = parseInt(e.target.value) || 0;
                            setPreviewOrder({...previewOrder, productos: newProds, is_manually_edited: true});
                          }}
                          className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-1 focus:ring-cyan-500 outline-none text-center font-bold"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-6 border-t border-slate-700 bg-slate-900/80 flex flex-col-reverse md:flex-row gap-4 justify-end">
              <button 
                onClick={handleCancelPreview}
                className="w-full md:w-auto px-6 py-3 rounded-xl font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleConfirmPreview}
                className="w-full md:w-auto flex justify-center items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-cyan-500/20 transition-all"
              >
                <CheckCircle2 className="w-5 h-5" />
                {previewOrder.id ? 'Guardar Cambios' : 'Confirmar y Enviar a Almacén'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Pedidos;
