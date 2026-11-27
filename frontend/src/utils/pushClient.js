function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers the Service Worker and subscribes the user to Web Push alerts.
 */
export async function setupWebPushNotifications(userId, backendUrl) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { supported: false, status: 'unsupported' };
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return { supported: true, status: permission };
  }

  const keyRes = await fetch(`${backendUrl}/api/push/vapid-public-key`);
  if (!keyRes.ok) {
    throw new Error('Failed to fetch VAPID public key from backend.');
  }
  const { publicKey } = await keyRes.json();

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const subRes = await fetch(`${backendUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      subscription: subscription.toJSON(),
    }),
  });

  if (!subRes.ok) {
    throw new Error('Failed to register Web Push subscription on backend.');
  }

  return { supported: true, status: 'subscribed' };
}
