import { db, storage } from './firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy, doc, updateDoc, deleteDoc, getDocs, where, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';

const COLLECTION_NAME = 'pedidos_almacen';

export const subscribeToOrders = (onUpdate) => {
    const q = query(collection(db, COLLECTION_NAME), orderBy('fecha', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const orders = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                fecha: data.fecha?.toDate ? data.fecha.toDate() : new Date(data.fecha || Date.now())
            };
        });
        onUpdate(orders);
    }, (error) => {
        console.error("Error subscribing to orders:", error);
    });

    return unsubscribe;
};

export const createFakeOrder = async () => {
    try {
        const fakeOrder = {
            cliente: `Cliente Prueba ${Math.floor(Math.random() * 1000)}`,
            origen: ['Amazon', 'PrestaShop', 'Web', 'Teléfono'][Math.floor(Math.random() * 4)],
            fecha: serverTimestamp(),
            estado: 'Pendiente', // Usually starts as Pendiente
            productos: [
                { nombre: 'Producto A', cantidad: Math.floor(Math.random() * 5) + 1 },
                { nombre: 'Producto B', cantidad: Math.floor(Math.random() * 3) + 1 }
            ]
        };
        await addDoc(collection(db, COLLECTION_NAME), fakeOrder);
    } catch (error) {
        console.error("Error creating fake order:", error);
        throw error;
    }
};

export const createOrder = async (orderData) => {
    try {
        const order = {
            ...orderData,
            fecha: serverTimestamp(),
            estado: 'Pendiente'
        };
        await addDoc(collection(db, COLLECTION_NAME), order);
    } catch (error) {
        console.error("Error creating order:", error);
        throw error;
    }
};

export const updateOrderStatus = async (orderId, newStatus) => {
    try {
        const orderRef = doc(db, COLLECTION_NAME, orderId);
        await updateDoc(orderRef, {
            estado: newStatus
        });
    } catch (error) {
        console.error("Error updating order status:", error);
        throw error;
    }
};

export const updateFullOrder = async (orderId, orderData) => {
    try {
        const orderRef = doc(db, COLLECTION_NAME, orderId);
        // Remove ID and formatting properties to avoid overriding Firestore structure
        const { id, fecha, estado, ...updateData } = orderData;
        await updateDoc(orderRef, updateData);
    } catch (error) {
        console.error("Error updating full order:", error);
        throw error;
    }
};

export const deleteOrder = async (orderId) => {
    try {
        const orderRef = doc(db, COLLECTION_NAME, orderId);
        await deleteDoc(orderRef);
    } catch (error) {
        console.error("Error deleting order:", error);
        throw error;
    }
};

export const deleteOrderPermanently = async (order) => {
    try {
        // Delete attached files if they exist
        const fileUrls = [order.labelUrl, order.pdfUrl].filter(url => url);
        
        for (const url of fileUrls) {
            try {
                const fileRef = ref(storage, url);
                await deleteObject(fileRef);
            } catch (err) {
                console.error(`Error deleting file ${url} for order ${order.id}:`, err);
            }
        }

        // Delete from Firestore
        const orderRef = doc(db, COLLECTION_NAME, order.id);
        await deleteDoc(orderRef);
    } catch (error) {
        console.error("Error permanently deleting order:", error);
        throw error;
    }
};

export const archivePreparedOrders = async () => {
    try {
        const q = query(collection(db, COLLECTION_NAME), where('estado', '==', 'Preparado'));
        const snapshot = await getDocs(q);
        
        if (snapshot.empty) return;

        const batch = writeBatch(db);
        snapshot.docs.forEach(docSnap => {
            batch.update(docSnap.ref, { 
                estado: 'Archivado',
                archivedAt: Date.now()
            });
        });
        await batch.commit();
    } catch (error) {
        console.error("Error archiving prepared orders:", error);
        throw error;
    }
};

export const uploadShippingLabel = async (orderId, file) => {
    try {
        const fileRef = ref(storage, `etiquetas/${orderId}/${file.name}`);
        await uploadBytes(fileRef, file);
        const url = await getDownloadURL(fileRef);
        
        const orderRef = doc(db, COLLECTION_NAME, orderId);
        await updateDoc(orderRef, { labelUrl: url });
        
        return url;
    } catch (error) {
        console.error("Error uploading shipping label:", error);
        throw error;
    }
};

export const cleanUpExpiredLabels = async (orders) => {
    try {
        const now = Date.now();
        const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
        
        const expiredOrders = orders.filter(o => 
            o.estado === 'Archivado' && 
            o.archivedAt && 
            o.labelUrl && 
            (now - o.archivedAt > SEVEN_DAYS_MS)
        );

        if (expiredOrders.length === 0) return 0;

        const batch = writeBatch(db);
        let cleanedCount = 0;

        for (const order of expiredOrders) {
            try {
                // Delete from Storage directly from URL
                const fileRef = ref(storage, order.labelUrl);
                await deleteObject(fileRef);

                // Mark for Firestore update
                const orderRef = doc(db, COLLECTION_NAME, order.id);
                batch.update(orderRef, { labelUrl: null });
                cleanedCount++;
            } catch (err) {
                console.error(`Error deleting label for order ${order.id}:`, err);
            }
        }

        if (cleanedCount > 0) {
            await batch.commit();
            console.log(`Successfully cleaned up ${cleanedCount} expired shipping labels.`);
        }
        
        return cleanedCount;
    } catch (error) {
        console.error("Error during label cleanup:", error);
        return 0;
    }
};
