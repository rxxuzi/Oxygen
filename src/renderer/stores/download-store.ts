import { create } from 'zustand';
import { DownloadOptions, DownloadProgress, DownloadResult, QueueItem } from '../../shared/types';
import { IPC_CHANNELS } from '../../shared/ipc-channels';

const MAX_CONCURRENT = 3;

// The main→renderer progress listener must be attached exactly once for the
// whole app; registering it per-download (the old single-download model) breaks
// when several downloads run in parallel. This module-level guard ensures that.
let listenerAttached = false;

interface DownloadStore {
    items: QueueItem[];
    logs: string[];

    /** Add a download to the queue. Starts immediately if a slot is free. */
    enqueue: (url: string, options: DownloadOptions) => void;
    /** Cancel (if running) and remove an item from the list. */
    cancelItem: (id: string) => Promise<void>;
    /** Drop all finished (completed/failed) items from the list. */
    clearFinished: () => void;
    addLog: (message: string) => void;
    clearLogs: () => void;
    cleanup: () => Promise<void>;

    // Internal helpers (prefixed with _).
    _pump: () => void;
    _runItem: (id: string) => Promise<void>;
    _ensureListener: () => void;
}

export const useDownloadStore = create<DownloadStore>((set, get) => ({
    items: [],
    logs: [],

    enqueue: (url: string, options: DownloadOptions) => {
        const id = crypto.randomUUID();
        const item: QueueItem = {
            id,
            url,
            options,
            status: 'pending',
            addedAt: new Date().toISOString(),
        };
        set((state) => ({ items: [...state.items, item] }));
        get().addLog(`Queued: ${url}`);
        get()._ensureListener();
        get()._pump();
    },

    cancelItem: async (id: string) => {
        const item = get().items.find((i) => i.id === id);
        if (!item) return;

        if (item.status === 'downloading') {
            try {
                // Kills the yt-dlp process; the pending download:start promise in
                // _runItem will then reject, but we remove the item here anyway.
                await window.electron.invoke(IPC_CHANNELS.DOWNLOAD_CANCEL, id);
            } catch (error) {
                // Ignore — we are tearing the item down regardless.
            }
            get().addLog(`Cancelled: ${item.url}`);
        }

        set((state) => ({ items: state.items.filter((i) => i.id !== id) }));
        get()._pump();
    },

    clearFinished: () => {
        set((state) => ({
            items: state.items.filter(
                (i) => i.status === 'pending' || i.status === 'downloading'
            ),
        }));
    },

    addLog: (message: string) => {
        const timestamp = new Date().toLocaleTimeString();
        set((state) => ({
            logs: [...state.logs, `[${timestamp}] ${message}`].slice(-100),
        }));
    },

    clearLogs: () => {
        set({ logs: [] });
    },

    cleanup: async () => {
        const hasActive = get().items.some((i) => i.status === 'downloading');
        if (hasActive) {
            try {
                // No id → cancel everything (used on app shutdown).
                await window.electron.invoke(IPC_CHANNELS.DOWNLOAD_CANCEL);
            } catch (error) {
                // Ignore errors during shutdown.
            }
        }
        set({ items: [] });
    },

    _pump: () => {
        const { items } = get();
        const active = items.filter((i) => i.status === 'downloading').length;
        let slots = MAX_CONCURRENT - active;
        if (slots <= 0) return;

        for (const item of items) {
            if (slots <= 0) break;
            if (item.status === 'pending') {
                slots--;
                // Fire and forget; _runItem manages its own state transitions.
                get()._runItem(item.id);
            }
        }
    },

    _runItem: async (id: string) => {
        const item = get().items.find((i) => i.id === id);
        if (!item) return;

        set((state) => ({
            items: state.items.map((i) =>
                i.id === id ? { ...i, status: 'downloading' } : i
            ),
        }));
        get().addLog(`Starting: ${item.url}`);

        try {
            const result: DownloadResult = await window.electron.invoke(
                IPC_CHANNELS.DOWNLOAD_START,
                id,
                item.url,
                item.options
            );

            set((state) => ({
                items: state.items.map((i) =>
                    i.id === id
                        ? {
                              ...i,
                              status: result.success ? 'completed' : 'failed',
                              error: result.success ? undefined : result.error,
                              completedAt: new Date().toISOString(),
                          }
                        : i
                ),
            }));

            if (result.success) {
                get().addLog(`Completed: ${result.filename}`);
            } else {
                get().addLog(`Failed: ${result.error}`);
            }
        } catch (error: any) {
            // A rejection here is normal when the item was cancelled (the item is
            // already gone from the list, so the map below is a harmless no-op).
            set((state) => ({
                items: state.items.map((i) =>
                    i.id === id
                        ? {
                              ...i,
                              status: 'failed',
                              error: error.message,
                              completedAt: new Date().toISOString(),
                          }
                        : i
                ),
            }));
            get().addLog(`Error: ${error.message}`);
        } finally {
            // Free the slot for the next pending item.
            get()._pump();
        }
    },

    _ensureListener: () => {
        if (listenerAttached) return;
        listenerAttached = true;
        window.electron.on(
            IPC_CHANNELS.DOWNLOAD_PROGRESS,
            (id: string, progress: DownloadProgress) => {
                set((state) => ({
                    items: state.items.map((i) =>
                        i.id === id ? { ...i, progress } : i
                    ),
                }));
            }
        );
    },
}));
