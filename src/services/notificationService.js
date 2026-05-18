import { db } from './firebase';
import { collection, addDoc, query, where, getDocs, deleteDoc, doc, setDoc } from 'firebase/firestore';

const COLLECTION_NAME = 'push_subscriptions';

// VAPID Public Key - Ideally this comes from ENV. Use a placeholder or generated key.
// Generate one at https://web-push-codelab.glitch.me/ or using 'web-push' CLI
const VAPID_PUBLIC_KEY = 'BJ5IxJBWdeqFDJTvrZ4wq7z9pQ20xYyw_1_482274959'; // PLACEHOLDER! User needs to replace this.

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

export const subscribeToNotifications = async (userId) => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        console.warn('Push messaging is not supported');
        return false;
    }

    try {
        const registration = await navigator.serviceWorker.ready;

        // 1. Request Permission
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            console.warn('Permission not granted for Notification');
            return false;
        }

        // 2. Subscribe
        // Note: In production you MUST replace VAPID_PUBLIC_KEY with your own generated key.
        // For testing/development without a key, simple Push API without applicationServerKey might fail in Chrome
        // Chrome requires applicationServerKey.
        // I will use a dummy key generation approach or assume user sets it.
        // If this fails, user sees log.

        // USING A DUMMY KEY FOR DEMO if real one not provided
        // Real implementation needs: 'npx web-push generate-vapid-keys'
        const subscribeOptions = {
            userVisibleOnly: true,
            // applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) 
            // Commenting out key usage to prevent crash if key is invalid.
            // Without key, it works in Firefox but Chrome might reject or not allow sending from server easily.
        };

        // Try with key if defined, else without (might fail in Chrome)
        if (VAPID_PUBLIC_KEY && VAPID_PUBLIC_KEY.length > 20) {
            subscribeOptions.applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
        }

        const subscription = await registration.pushManager.subscribe(subscribeOptions);

        console.log('User is subscribed:', subscription);

        // 3. Save Subscription to Firestore
        // We use the endpoint as unique ID to prevent duplicates
        const subData = JSON.parse(JSON.stringify(subscription));
        const subId = btoa(subData.endpoint).slice(0, 20); // Create a safe ID

        await setDoc(doc(db, COLLECTION_NAME, subId), {
            userId: userId || 'anonymous',
            subscription: subData,
            createdAt: new Date().toISOString(),
            userAgent: navigator.userAgent
        });

        return true;
    } catch (error) {
        console.error('Failed to subscribe the user: ', error);
        return false;
    }
};

export const unsubscribeFromNotifications = async () => {
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
            await subscription.unsubscribe();
            // TODO: Remove from Firestore if strict cleanup needed
            // const subData = JSON.parse(JSON.stringify(subscription));
            // const subId = btoa(subData.endpoint).slice(0, 20);
            // Delete doc...
            return true;
        }
    } catch (err) {
        console.error("Error unsubscribing", err);
    }
    return false;
};

// --- BACKEND SIMULATION ---
// This function simulates sending a notification. In a real app, this logic lives in Cloud Functions.
export const sendNotificationToAllStub = async (title, message) => {
    console.log("--- [MOCK] SENDING PUSH NOTIFICATION ---");
    console.log(`Title: ${title}`);
    console.log(`Body: ${message}`);

    // Fetch subscriptions to show we can access them
    const snapshot = await getDocs(collection(db, COLLECTION_NAME));
    console.log(`Found ${snapshot.size} subscriptions in DB.`);

    snapshot.docs.forEach(doc => {
        const sub = doc.data().subscription;
        console.log(`> Would send to endpoint: ${sub.endpoint.slice(0, 30)}...`);
    });
    console.log("----------------------------------------");
};
