'use strict';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const room = event.notification.data;
  const appRoot = new URL('../', self.registration.scope);
  const appIndex = new URL('index.html', appRoot);

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const appWindow = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === appRoot.origin && (url.pathname === appRoot.pathname || url.pathname === appIndex.pathname);
    });

    if (appWindow) {
      appWindow.postMessage({ type: 'ccm-open-chat', room });
      await appWindow.focus();
      return;
    }

    if (room?.groupId) appIndex.searchParams.set('ccmGroup', room.groupId);
    else if (room?.pin) appIndex.searchParams.set('ccmChat', room.pin);
    await self.clients.openWindow(appIndex.href);
  })());
});
