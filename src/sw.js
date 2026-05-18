import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

// 1. Precache assets (Automated by Vite)
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// 2. Push Event Listener
self.addEventListener('push', function (event) {
    if (event.data) {
        let title = 'GestorStock Alerta';
        let body = event.data.text();
        let icon = '/pwa-192x192.png';

        try {
            const data = event.data.json();
            title = data.title || title;
            body = data.body || body;
            if (data.icon) icon = data.icon;
        } catch (e) {
            // Not JSON
        }

        const options = {
            body: body,
            icon: icon,
            badge: '/masked-icon.svg',
            vibrate: [100, 50, 100],
            data: {
                dateOfArrival: Date.now(),
                primaryKey: '2'
            }
        };

        event.waitUntil(
            self.registration.showNotification(title, options)
        );
    }
});

// 3. Notification Click Listener
self.addEventListener('notificationclick', function (event) {
    console.log('Notification click received.');

    event.notification.close();

    event.waitUntil(
        clients.matchAll({ type: 'window' }).then(windowClients => {
            // Check if there is already a window/tab open with the target URL
            for (var i = 0; i < windowClients.length; i++) {
                var client = windowClients[i];
                // If so, just focus it.
                if (client.url === '/' && 'focus' in client) {
                    return client.focus();
                }
            }
            // If not, then open the target URL in a new window/tab.
            if (clients.openWindow) {
                return clients.openWindow('/');
            }
        })
    );
});
