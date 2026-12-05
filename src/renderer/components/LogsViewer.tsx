import React, { useState, useEffect, useMemo } from 'react';
import { useLogsStore } from '../stores/logs-store';
import { useDownloadStore } from '../stores/download-store';
import { useSettingsStore } from '../stores/settings-store';
import { useAuthStore } from '../stores/auth-store';
import { LogEntry } from '../../shared/types';
import {
    FileText,
    FolderOpen,
    RotateCw,
    Trash2,
    CheckCircle,
    XCircle,
    Folder,
    Filter,
    ArrowUp,
    ArrowDown,
    Download,
    Check
} from 'lucide-react';

type FilterType = 'all' | 'success' | 'failed';
type SortType = 'date-desc' | 'date-asc';

export function LogsViewer() {
    const { logs, loadLogs, clearLogs, openLogsFolder } = useLogsStore();
    const { enqueue } = useDownloadStore();
    const { settings } = useSettingsStore();
    const { getAuthForUrl } = useAuthStore();
    const [isLoading, setIsLoading] = useState(false);
    const [filter, setFilter] = useState<FilterType>('all');
    const [sort, setSort] = useState<SortType>('date-desc');
    // Keys (url|date) of entries the user just re-queued, for transient feedback.
    const [requeued, setRequeued] = useState<Set<string>>(new Set());

    // Rebuild download options from the current settings, since logs don't store
    // the original options. The saved folder tells us whether it was an audio
    // download; saved cookies (if any) are auto-applied via getAuthForUrl.
    const handleRedownload = async (log: LogEntry) => {
        const audioOnly = log.folder === settings.audioOutputPath;
        const authData = await getAuthForUrl(log.url);
        enqueue(log.url, {
            outputPath: log.folder,
            audioOnly,
            quality: settings.videoQuality,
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
            powerMode: false,
            ...authData,
        });
        setRequeued((prev) => new Set(prev).add(`${log.url}|${log.date}`));
    };

    useEffect(() => {
        handleLoadLogs();
    }, []);

    const handleLoadLogs = async () => {
        setIsLoading(true);
        await loadLogs();
        setIsLoading(false);
    };

    const handleClearLogs = async () => {
        if (confirm('Are you sure you want to clear all logs?')) {
            await clearLogs();
            await loadLogs();
        }
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString();
    };

    // Filter and sort logs
    const filteredAndSortedLogs = useMemo(() => {
        let filtered = logs;

        // Apply filter
        if (filter !== 'all') {
            filtered = logs.filter(log => log.result === filter);
        }

        // Apply sort
        filtered = [...filtered].sort((a, b) => {
            const dateA = new Date(a.date).getTime();
            const dateB = new Date(b.date).getTime();

            if (sort === 'date-desc') {
                return dateB - dateA;
            } else {
                return dateA - dateB;
            }
        });

        return filtered;
    }, [logs, filter, sort]);

    const toggleSort = () => {
        setSort(prev => prev === 'date-desc' ? 'date-asc' : 'date-desc');
    };

    const getSortIcon = () => {
        if (sort === 'date-desc') return <ArrowDown size={14} />;
        return <ArrowUp size={14} />;
    };

    const getFilterCount = (filterType: FilterType) => {
        if (filterType === 'all') return logs.length;
        return logs.filter(log => log.result === filterType).length;
    };

    return (
        <div className="w-full">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 max-md:flex-col max-md:items-stretch">
                <div className="flex flex-wrap gap-2 max-md:justify-center">
                    <button
                        onClick={openLogsFolder}
                        className="tactile inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-[13px] text-white/70 border border-white/[0.06] max-md:justify-center"
                    >
                        <FolderOpen size={15} />
                        Open Folder
                    </button>
                    <button
                        onClick={handleLoadLogs}
                        className="tactile inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-[13px] text-white/70 border border-white/[0.06] disabled:opacity-50 disabled:cursor-not-allowed max-md:justify-center"
                        disabled={isLoading}
                    >
                        <RotateCw size={15} className={isLoading ? 'animate-spin' : ''} />
                        {isLoading ? 'Loading…' : 'Refresh'}
                    </button>
                </div>
                <button
                    onClick={handleClearLogs}
                    className="tactile inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-red-500/[0.08] hover:bg-red-500/[0.14] text-[13px] text-red-300 border border-red-500/20 max-md:justify-center"
                >
                    <Trash2 size={15} />
                    Clear All
                </button>
            </div>

            {/* Filter & sort */}
            {logs.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5 max-md:flex-col max-md:items-stretch">
                    <div className="flex flex-wrap gap-2 max-[480px]:w-full">
                        <button
                            onClick={() => setFilter('all')}
                            className={`tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border whitespace-nowrap ${filter === 'all' ? 'bg-blue-500/15 border-blue-400/30 text-blue-200' : 'bg-white/[0.04] border-white/[0.06] text-white/55 hover:bg-white/[0.07] hover:text-white/80'} max-[480px]:flex-1 max-[480px]:justify-center`}
                        >
                            All
                            <span className="text-[10px] opacity-70 tabular-nums">{getFilterCount('all')}</span>
                        </button>
                        <button
                            onClick={() => setFilter('success')}
                            className={`tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border whitespace-nowrap ${filter === 'success' ? 'bg-blue-500/15 border-blue-400/30 text-blue-200' : 'bg-white/[0.04] border-white/[0.06] text-white/55 hover:bg-white/[0.07] hover:text-white/80'} max-[480px]:flex-1 max-[480px]:justify-center`}
                        >
                            <CheckCircle size={13} />
                            Success
                            <span className="text-[10px] opacity-70 tabular-nums">{getFilterCount('success')}</span>
                        </button>
                        <button
                            onClick={() => setFilter('failed')}
                            className={`tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border whitespace-nowrap ${filter === 'failed' ? 'bg-blue-500/15 border-blue-400/30 text-blue-200' : 'bg-white/[0.04] border-white/[0.06] text-white/55 hover:bg-white/[0.07] hover:text-white/80'} max-[480px]:flex-1 max-[480px]:justify-center`}
                        >
                            <XCircle size={13} />
                            Failed
                            <span className="text-[10px] opacity-70 tabular-nums">{getFilterCount('failed')}</span>
                        </button>
                    </div>

                    <button
                        onClick={toggleSort}
                        className="tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border bg-white/[0.04] border-white/[0.06] text-white/55 hover:bg-white/[0.07] hover:text-white/80 whitespace-nowrap max-md:justify-center"
                    >
                        {getSortIcon()}
                        {sort === 'date-desc' ? 'Newest' : 'Oldest'}
                    </button>
                </div>
            )}

            {/* Log list */}
            {filteredAndSortedLogs.length === 0 ? (
                <div className="glass-card rounded-lg flex flex-col items-center justify-center text-center py-20 px-6">
                    {logs.length === 0 ? (
                        <>
                            <FileText className="w-10 h-10 text-white/15 mb-4" />
                            <div className="text-sm text-white/40">No downloads yet</div>
                            <div className="text-xs text-white/25 mt-1">Your download history will appear here</div>
                        </>
                    ) : (
                        <>
                            <Filter className="w-10 h-10 text-white/15 mb-4" />
                            <div className="text-sm text-white/40">No logs match your filter</div>
                            <div className="text-xs text-white/25 mt-1">Try adjusting the filters above</div>
                        </>
                    )}
                </div>
            ) : (
                <div className="space-y-2">
                    {filteredAndSortedLogs.map((log, index) => (
                        <div key={index} className="glass-card rounded-lg p-4 flex items-start gap-3.5 max-[480px]:gap-3">
                            <span
                                className={`shrink-0 mt-1.5 w-2 h-2 rounded-full ${log.result === 'success' ? 'bg-emerald-500' : 'bg-red-500'}`}
                            />

                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start gap-3 mb-1.5 max-md:flex-col max-md:gap-1.5 max-md:items-stretch">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                        <span className="text-sm text-white/85 truncate" title={log.url}>
                                            {log.result === 'success' ? (log.filename || log.url) : log.url}
                                        </span>
                                        <span
                                            className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full ${log.result === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}
                                        >
                                            {log.result === 'success' ? 'Success' : 'Failed'}
                                        </span>
                                    </div>
                                    <div className="shrink-0 text-xs text-white/40 tabular-nums whitespace-nowrap max-md:text-left">
                                        {formatDate(log.date)}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 text-[11px] text-white/35 font-mono min-w-0" title={log.folder}>
                                    <Folder size={11} className="shrink-0" />
                                    <span className="truncate">{log.folder}</span>
                                </div>

                                {log.result !== 'success' && (
                                    <div className="mt-1.5 flex items-end justify-between gap-3 max-[480px]:flex-col max-[480px]:items-stretch">
                                        <div className="text-[12px] text-red-300/80 break-words min-w-0">
                                            {log.error || 'Unknown error'}
                                        </div>
                                        {requeued.has(`${log.url}|${log.date}`) ? (
                                            <span className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border bg-emerald-500/10 border-emerald-400/25 text-emerald-300 max-[480px]:justify-center">
                                                <Check size={13} />
                                                Re-queued
                                            </span>
                                        ) : (
                                            <button
                                                onClick={() => handleRedownload(log)}
                                                className="tactile shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border bg-blue-500/10 border-blue-400/25 text-blue-200 hover:bg-blue-500/20 max-[480px]:justify-center"
                                            >
                                                <Download size={13} />
                                                Re-download
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
