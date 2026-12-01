/**
 * Simple event emitter for cross-component communication in React Native
 * Replaces window.addEventListener/window.dispatchEvent which don't work in React Native
 */

type EventListener = (...args: any[]) => void;

class EventEmitter {
  private events: Map<string, EventListener[]> = new Map();

  addEventListener(event: string, listener: EventListener): void {
    if (!this.events.has(event)) {
      this.events.set(event, []);
    }
    this.events.get(event)!.push(listener);
  }

  removeEventListener(event: string, listener: EventListener): void {
    const listeners = this.events.get(event);
    if (listeners) {
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  dispatchEvent(event: string, data?: any): void {
    const listeners = this.events.get(event);
    if (listeners) {
      listeners.forEach(listener => listener(data));
    }
  }

  removeAllListeners(event?: string): void {
    if (event) {
      this.events.delete(event);
    } else {
      this.events.clear();
    }
  }
}

// Export a singleton instance
export const eventEmitter = new EventEmitter();

// Export helper functions for common events
export const AppEvents = {
  NOTIFICATIONS_CHANGED: 'notifications:changed',
  TASK_UPDATED: 'task:updated',
  CHECKLIST_UPDATED: 'checklist:updated',
  // Server-side work may have changed: push arrived, app resumed, or an ETA passed.
  WORK_CHANGED: 'work:changed',
} as const;