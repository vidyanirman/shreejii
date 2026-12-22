# Shreeji Admin Push Notifications

The website-side registration and service worker are committed. To complete background notifications:

1. In Firebase Console, open Project settings > Cloud Messaging > Web configuration and generate a Web Push certificate key pair.
2. Copy only the PUBLIC key into push-config.js, replacing PASTE_YOUR_PUBLIC_VAPID_KEY_HERE.
3. Deploy the Cloud Function in the functions/ directory using Firebase CLI after installing dependencies. Cloud Functions deployment may require the Firebase project to use the Blaze billing plan; get the account owner's approval before enabling billing.
4. Open https://shreejifoodcorner.site/admin.html in Chrome on the admin Android phone, sign in, tap Enable phone alerts, and allow notifications.
5. Place one test order. The Cloud Function sends a push notification when a new Firestore orders document is created.

Do not put service-account JSON files, private keys, or OAuth tokens in this repository. The VAPID key used in push-config.js is the public Web Push key only.

The notification is delivered by the browser's push service. Android notification permission must remain allowed for Chrome, and battery/data restrictions may affect delivery.
