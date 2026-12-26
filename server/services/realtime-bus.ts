import { EventEmitter } from 'node:events';
import type { LiveEventItem } from '../../shared/types.js';

class RealtimeEventBus extends EventEmitter {
  publish(siteId: string, event: LiveEventItem) {
    this.emit(`site:${siteId}`, event);
  }

  subscribe(siteId: string, handler: (event: LiveEventItem) => void): () => void {
    const channel = `site:${siteId}`;
    this.on(channel, handler);
    return () => {
      this.off(channel, handler);
    };
  }
}

export const realtimeBus = new RealtimeEventBus();
realtimeBus.setMaxListeners(200);
