import React, { useState, useEffect, useRef } from 'react';
import { Download, Loader2, Music, Zap, Link2, X, Check, AlertCircle, Clock } from 'lucide-react';
import { useDownloadStore } from '../stores/download-store';
import { useSettingsStore } from '../stores/settings-store';
import { useAuthStore } from '../stores/auth-store';
import { useClipboardPaste } from '../hooks/useClipboardPaste';
import { PasteConfirmDialog } from './PasteConfirmDialog';
import { Select } from './ui/Select';
import { Quality, QueueItem } from '../../shared/types';

const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

const formatTime = (timestamp: string): string => timestamp.split(' ')[1] || timestamp;

function DownloadCard({ item, onCancel }: { item: QueueItem; onCancel: (id: string) => void }) {
    const { status, progress } = item;
    const isActive = status === 'pending' || status === 'downloading';
    const phase =
        status === 'downloading' && progress && progress.percent > 95 ? 'processing' : status;

    const title =
        progress?.filename ||
        (status === 'pending' ? 'Queued' : status === 'failed' ? item.error : item.url);

    return (
        <div className="glass-card rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    {status === 'pending' && <Clock className="w-4 h-4 text-white/35 shrink-0" />}
                    {status === 'downloading' && (
                        <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                    )}
                    {status === 'completed' && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                    {status === 'failed' && (
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    )}
                    <span className="text-sm font-medium text-white/80 truncate">
                        {phase === 'processing'
                            ? 'Processing'
                            : status === 'downloading'
                              ? 'Downloading'
                              : status === 'pending'
                                ? 'Queued'
                                : status === 'completed'
                                  ? 'Completed'
                                  : 'Failed'}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => onCancel(item.id)}
                    className="tactile flex items-center gap-1 text-[12.5px] text-white/35 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-500/10 shrink-0"
                >
                    <X className="w-3.5 h-3.5" /> {isActive ? 'Cancel' : 'Dismiss'}
                </button>
            </div>

            <div className="flex justify-between items-baseline mb-2.5 gap-3">
                <span className="text-[13px] text-white/55 truncate">{title || 'Preparing…'}</span>
                {isActive && (
                    <span className="text-[18px] font-semibold text-white tabular-nums leading-none shrink-0">
                        {Math.round(progress?.percent || 0)}
                        <span className="text-white/40 text-sm">%</span>
                    </span>
                )}
            </div>

            {isActive && (
                <>
                    <div className="w-full h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                            className="progress-shimmer h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-400 transition-[width] duration-300 ease-out"
                            style={{ width: `${progress?.percent || 0}%` }}
                        />
                    </div>

                    {status === 'downloading' && (
                        <div className="flex items-center gap-3 mt-3 text-[12.5px] text-white/40 tabular-nums">
                            <span className="text-blue-300/80">{progress?.speed || '—'}</span>
                            <span className="text-white/15">·</span>
                            <span>
                                {formatBytes(progress?.downloadedBytes || 0)} /{' '}
                                {formatBytes(progress?.totalBytes || 0)}
                            </span>
                            <span className="text-white/15">·</span>
                            <span>ETA {progress?.eta || '—'}</span>
                        </div>
                    )}
                </>
            )}

            {status === 'failed' && item.error && (
                <div className="text-[12px] text-red-300/70 break-words mt-1">{item.error}</div>
            )}
        </div>
    );
}

export function DownloadForm() {
    const [url, setUrl] = useState('');
    const [audioOnly, setAudioOnly] = useState(false);
    const [powerMode, setPowerMode] = useState(false);
    const [quality, setQuality] = useState<Quality>('best');
    const consoleRef = useRef<HTMLDivElement>(null);

    const { items, logs, enqueue, cancelItem, clearFinished } = useDownloadStore();
    const { settings } = useSettingsStore();
    const { getAuthForUrl } = useAuthStore();

    const { isDialogVisible, clipboardText, handleInputFocus, handleConfirm, handleCancel } =
        useClipboardPaste({
            onPaste: setUrl,
            enabled: true,
        });

    const hasItems = items.length > 0;
    const finishedCount = items.filter(
        (i) => i.status === 'completed' || i.status === 'failed'
    ).length;

    useEffect(() => {
        if (consoleRef.current) {
            consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
        }
    }, [logs]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!url.trim()) return;

        const authData = await getAuthForUrl(url);
        const options = {
            outputPath: audioOnly ? settings.audioOutputPath : settings.videoOutputPath,
            audioOnly,
            quality,
            videoFormat: settings.videoFormat,
            videoMux: settings.videoMux,
            audioFormat: settings.audioFormat,
            proxy: settings.proxy,
            subtitles: settings.subtitles,
            thumbnail: settings.writeThumbnail,
            embedThumbnail: settings.embedThumbnail,
            segments: settings.segments,
            retries: settings.retries,
            bufferSize: settings.bufferSize,
            chunkSize: settings.chunkSize,
            powerMode,
            ...authData,
        };

        enqueue(url, options);
        setUrl('');
    };

    return (
        <>
            <div
                className={`relative h-full flex flex-col items-center px-8 transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${hasItems ? 'justify-start pt-6' : 'justify-center pb-[8vh]'}`}
            >
                <form
                    onSubmit={handleSubmit}
                    className={`w-full max-w-[600px] transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${hasItems ? '-translate-y-2' : ''}`}
                >
                    {/* URL input */}
                    <div className="relative z-[60]">
                        <Link2 className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-white/30" />
                        <input
                            type="url"
                            className="glass-input w-full h-[60px] rounded-lg pl-[52px] pr-5 text-[15px] text-white/90 placeholder:text-white/25"
                            placeholder="Paste a video link…"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            onFocus={handleInputFocus}
                            autoFocus
                        />
                    </div>

                    {/* Options */}
                    {url && (
                        <div className="mt-3 flex items-center gap-2.5 animate-fade-in-up-fast">
                            <div className="flex-1">
                                <Select
                                    value={quality}
                                    onValueChange={(v) => setQuality(v as Quality)}
                                    disabled={audioOnly}
                                    aria-label="Quality"
                                    className="h-12"
                                    options={[
                                        { value: 'best', label: 'Best Quality' },
                                        { value: 'high', label: 'High · 1080p' },
                                        { value: 'medium', label: 'Medium · 720p' },
                                        { value: 'low', label: 'Low · 480p' },
                                        { value: 'worst', label: 'Lowest' },
                                    ]}
                                />
                            </div>

                            <button
                                type="button"
                                onClick={() => setAudioOnly(!audioOnly)}
                                className={`lift h-12 rounded-lg px-4 flex items-center gap-2.5 border text-sm ${
                                    audioOnly
                                        ? 'bg-blue-500/15 border-blue-400/30 text-blue-200'
                                        : 'bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.06]'
                                }`}
                            >
                                <Music className="w-4 h-4" />
                                <span className="whitespace-nowrap select-none">Audio</span>
                                <div className={`toggle-switch scale-[0.85] ${audioOnly ? 'active' : ''}`} />
                            </button>

                            <button
                                type="button"
                                onClick={() => setPowerMode(!powerMode)}
                                className={`lift h-12 rounded-lg px-4 flex items-center gap-2.5 border text-sm ${
                                    powerMode
                                        ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                                        : 'bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.06]'
                                }`}
                            >
                                <Zap className="w-4 h-4" />
                                <span className="whitespace-nowrap select-none">Power</span>
                                <div className={`toggle-switch scale-[0.85] ${powerMode ? 'active-amber' : ''}`} />
                            </button>
                        </div>
                    )}

                    {/* Download button */}
                    <button
                        type="submit"
                        className="btn-primary mt-3 w-full h-[56px] rounded-lg text-white text-[15px] font-semibold flex items-center justify-center gap-2.5 disabled:text-white/25"
                        disabled={!url.trim()}
                    >
                        <Download className="w-[18px] h-[18px]" strokeWidth={2.4} />
                        <span>{hasItems ? 'Add to queue' : 'Download'}</span>
                    </button>
                </form>

                {/* Active / queued / finished downloads */}
                {hasItems && (
                    <div className="w-full max-w-[600px] mt-5 space-y-3 animate-fade-in-up-fast">
                        {finishedCount > 0 && (
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={clearFinished}
                                    className="tactile text-[12px] text-white/35 hover:text-white/70 px-2 py-1 rounded-lg hover:bg-white/[0.06]"
                                >
                                    Clear finished
                                </button>
                            </div>
                        )}

                        {items.map((item) => (
                            <DownloadCard key={item.id} item={item} onCancel={cancelItem} />
                        ))}

                        {/* Shared console */}
                        <div
                            className="bg-black/30 border border-white/[0.05] rounded-lg p-3.5 h-44 overflow-y-auto font-mono scrollbar-thin"
                            ref={consoleRef}
                        >
                            {logs.length === 0 ? (
                                <span className="text-[11px] text-white/20">Waiting for output…</span>
                            ) : (
                                <div className="space-y-0.5">
                                    {logs.slice(-50).map((log, index) => (
                                        <div
                                            key={index}
                                            className="flex items-start gap-2 text-[11px] leading-relaxed"
                                        >
                                            <span className="text-blue-400/40 shrink-0">
                                                {formatTime(log.split(']')[0] + ']')}
                                            </span>
                                            <span className="text-white/45 break-words">
                                                {log.split('] ')[1] || log}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <PasteConfirmDialog
                isVisible={isDialogVisible}
                clipboardText={clipboardText}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
            />
        </>
    );
}
