/* Shreeji background push notifications */
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDj6j2GefUTgyS8cAaBVE5T3p2HJPiOKXU",
  authDomain: "shreeji-food-corner-ac777.firebaseapp.com",
  projectId: "shreeji-food-corner-ac777",
  storageBucket: "shreeji-food-corner-ac777.firebasestorage.app",
  messagingSenderId: "284612642713",
  appId: "1:284612642713:web:b07be7f3ba3f5e14afb508"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "Shreeji: New Order";
  const options = {
    body: payload.notification?.body || "A new customer order has arrived. Please check the Admin Panel.",
    icon: "/logo.png",
    badge: "/logo.png",
    data: { url: payload.fcmOptions?.link || "https://shreejifoodcorner.site/admin.html" }
  };
  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "https://shreejifoodcorner.site/admin.html";
  event.waitUntil(clients.openWindow(target));
});
