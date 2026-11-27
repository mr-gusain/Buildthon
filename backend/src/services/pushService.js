import webpush from 'web-push';

class PushService {
  constructor() {
    this.configured = false;
    this.publicKey = '';
  }

  init() {
    let publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    let privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:alerts@ambulance-proximity.local';

    if (!publicKey || !privateKey) {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      console.log('[WebPush] Generated ephemeral VAPID keys for dev session.');
      console.log('[WebPush] Set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY in .env for persistent subscriptions.');
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    this.publicKey = publicKey;
    this.configured = true;
  }

  getPublicKey() {
    return this.publicKey;
  }

  /**
   * Sends a Web Push notification payload to a user's PushSubscription.
   * Returns { sent: boolean, expired?: boolean, error?: string }.
   */
  async sendEmergencyAlert(subscription, payload) {
    if (!this.configured || !subscription?.endpoint) {
      return { sent: false, error: 'Push service not configured or missing subscription' };
    }

    try {
      await webpush.sendNotification(
        subscription,
        JSON.stringify({
          title: 'Emergency Ambulance Alert',
          body: payload.message,
          tag: `ambulance-${payload.ambulanceId}`,
          renotify: true,
          requireInteraction: true,
          vibrate: [250, 100, 250, 100, 400],
          data: {
            url: '/',
            ambulanceId: payload.ambulanceId,
            distanceMeters: payload.distanceMeters,
            timestamp: payload.timestamp,
          },
        }),
        {
          TTL: 60,
          urgency: 'high',
        }
      );

      return { sent: true };
    } catch (err) {
      const statusCode = err?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        return { sent: false, expired: true, error: `Subscription expired (${statusCode})` };
      }
      return { sent: false, error: err?.message || 'Unknown Web Push error' };
    }
  }
}

export const pushService = new PushService();
