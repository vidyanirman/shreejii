const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

initializeApp();

exports.notifyAdminOnNewOrder = onDocumentCreated(
  { document: "orders/{orderId}", region: "asia-south1" },
  async (event) => {
    const order = event.data?.data();
    if (!order) return;

    const adminPush = await getFirestore().doc("settings/adminPush").get();
    const token = adminPush.data()?.token;
    if (!token || adminPush.data()?.enabled !== true) {
      console.log("Admin push token is not registered yet.");
      return;
    }

    const orderLabel = order.orderId || event.params.orderId;
    const total = order.total ?? order.totalAmount ?? "";
    const body = total === ""
      ? "A new order has arrived. Open the Admin Panel to review it."
      : "New order #" + orderLabel + " · Total ₹" + total + ". Please check the Admin Panel.";

    try {
      await getMessaging().send({
        token,
        notification: {
          title: "Shreeji · New Order Received",
          body
        },
        webpush: {
          fcmOptions: { link: "https://shreejifoodcorner.site/admin.html" },
          notification: {
            icon: "https://shreejifoodcorner.site/logo.png",
            badge: "https://shreejifoodcorner.site/logo.png"
          }
        }
      });
    } catch (error) {
      console.error("Could not send Shreeji admin push notification:", error);
      if (error.code === "messaging/registration-token-not-registered" ||
          error.code === "messaging/invalid-registration-token") {
        await adminPush.ref.set({ enabled: false }, { merge: true });
      }
    }
  }
);
