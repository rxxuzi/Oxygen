import React, { useEffect, useState } from 'react';
import { useLibraryStore } from '../stores/library-store';
import { LibraryFile } from '../../shared/types';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import { Select } from './ui/Select';
import {
    FolderPlus,
    Search,
    Play,
    Heart,
    HeartOff,
    Folder,
    Copy,
    Trash2,
    Edit3,
    Move,
    RotateCcw,
    Video,
    Music,
    HardDrive,
    Database,
    AlertTriangle
} from 'lucide-react';

export function LibraryPanel() {
    const {
        files,
        filteredFiles,
        isLoading,
        isScanning,
        filter,
        sort,
        selectedFiles,
        loadFiles,
        scanDirectory,
        scanDownloadPaths,
        removeFile,
        updateFile,
        deleteFile,
        renameFile,
        copyPath,
        cleanLibrary,
        setFilter,
        setSort,
        selectFile,
        clearSelection,
        toggleSelection
    } = useLibraryStore();

    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; file: LibraryFile } | null>(null);
    const [editingFile, setEditingFile] = useState<string | null>(null);
    const [newFileName, setNewFileName] = useState('');
    const [searchMode, setSearchMode] = useState<'text' | 'regex'>('text');
    const [libraryStats, setLibraryStats] = useState<any>(null);
    const [isLibraryLoading, setIsLibraryLoading] = useState(false);
    const [showManagement, setShowManagement] = useState(false);

    useEffect(() => {
        loadFiles();
        // Auto-populate from downloads only
        handleAutoScan();
        loadLibraryStats();
    }, [loadFiles]);

    // Detect if search contains regex patterns
    useEffect(() => {
        if (filter.search) {
            const regexPatterns = ['.', '*', '+', '?', '^', '$', '[', ']', '(', ')', '{', '}', '|', '\\'];
            const hasRegexChars = regexPatterns.some(char => filter.search.includes(char));
            setSearchMode(hasRegexChars ? 'regex' : 'text');
        } else {
            setSearchMode('text');
        }
    }, [filter.search]);

    // Close context menu on click outside
    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    const handleScanDirectory = async () => {
        const result = await window.electron.dialog.openFolder();
        if (result) {
            await scanDirectory(result);
        }
    };

    const loadLibraryStats = async () => {
        try {
            const stats = await window.electron.invoke(IPC_CHANNELS.LIBRARY_GET_STATS);
            setLibraryStats(stats);
        } catch (error) {
            console.error('Failed to load library stats:', error);
        }
    };

    const handleAutoScan = async () => {
        try {
            // Get settings for download paths
            const settings = await window.electron.invoke('settings:get');
            const downloadPaths = [settings.videoOutputPath, settings.audioOutputPath];

            // Scan download paths only (no logs)
            await scanDownloadPaths(downloadPaths);
            await loadLibraryStats();
        } catch (error) {
            console.error('Failed to auto-scan downloads:', error);
        }
    };

    const handleAddFiles = async () => {
        // This would need a file picker dialog - for now we'll use folder scan
        await handleScanDirectory();
        await loadLibraryStats();
    };

    const handleLibraryAction = async (action: string, confirmMessage?: string) => {
        if (confirmMessage && !confirm(confirmMessage)) {
            return;
        }

        setIsLibraryLoading(true);
        try {
            let result;
            switch (action) {
                case 'reset-play-counts':
                    result = await window.electron.invoke(IPC_CHANNELS.LIBRARY_RESET_PLAY_COUNTS);
                    alert(`Reset play counts for ${result} files`);
                    break;
                case 'reset-favorites':
                    result = await window.electron.invoke(IPC_CHANNELS.LIBRARY_RESET_FAVORITES);
                    alert(`Reset favorites for ${result} files`);
                    break;
                case 'clear':
                    result = await window.electron.invoke(IPC_CHANNELS.LIBRARY_CLEAR);
                    alert(`Cleared entire library (${result} files)`);
                    break;
            }
            await loadFiles();
            await loadLibraryStats();
        } catch (error) {
            console.error(`Failed to ${action}:`, error);
            alert(`Failed to ${action}. Please try again.`);
        } finally {
            setIsLibraryLoading(false);
        }
    };

    const formatFileSize = (bytes: number): string => {
        const units = ['B', 'KB', 'MB', 'GB'];
        let size = bytes;
        let unitIndex = 0;

        while (size >= 1024 && unitIndex < units.length - 1) {
            size /= 1024;
            unitIndex++;
        }

        return `${size.toFixed(1)} ${units[unitIndex]}`;
    };

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);

        if (hours > 0) {
            return `${hours}h ${mins}m`;
        }
        return `${mins}m`;
    };

    const handleContextMenu = (e: React.MouseEvent, file: LibraryFile) => {
        e.preventDefault();
        setContextMenu({
            x: e.clientX,
            y: e.clientY,
            file
        });
    };

    const handlePlay = async (file: LibraryFile) => {
        try {
            await window.electron.invoke('shell:open-external', file.path);

            // Update play count
            await updateFile(file.id, {
                playCount: file.playCount + 1,
                lastPlayed: new Date().toISOString()
            });
        } catch (error) {
            console.error('Failed to open file in OS player:', error);
        }
    };

    const handleToggleFavorite = async (file: LibraryFile) => {
        await updateFile(file.id, { favorite: !file.favorite });
    };

    const handleStartRename = (file: LibraryFile) => {
        setEditingFile(file.id);
        setNewFileName(file.filename);
        setContextMenu(null);
    };

    const handleRename = async (fileId: string) => {
        if (newFileName.trim() && newFileName !== files.find(f => f.id === fileId)?.filename) {
            await renameFile(fileId, newFileName.trim());
        }
        setEditingFile(null);
        setNewFileName('');
    };

    const handleDelete = async (file: LibraryFile) => {
        if (confirm(`Are you sure you want to delete "${file.filename}"? This will permanently delete the file from your system.`)) {
            await deleteFile(file.id);
        }
        setContextMenu(null);
    };

    const handleRemoveFromLibrary = async (file: LibraryFile) => {
        if (confirm(`Remove "${file.filename}" from library? The file will not be deleted from your system.`)) {
            await removeFile(file.id);
        }
        setContextMenu(null);
    };

    const handleCopyPath = async (file: LibraryFile) => {
        await copyPath(file.id);
        setContextMenu(null);
    };

    const handleOpenFolder = async (file: LibraryFile) => {
        await window.electron.shell.showItemInFolder(file.path);
        setContextMenu(null);
    };

    const formatDurationDisplay = (seconds?: number): string => {
        if (!seconds) return '';
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };


    const FileListItem = ({ file }: { file: LibraryFile }) => (
        <div
            className={`glass-card lift group grid grid-cols-[52px_1fr_auto_auto_auto] gap-4 items-center px-4 py-3 rounded-lg cursor-pointer max-md:grid-cols-[44px_1fr_auto] max-md:gap-3 max-[480px]:grid-cols-[40px_1fr_auto] max-[480px]:gap-2 ${selectedFiles.has(file.id) ? 'ring-1 ring-blue-400/40 bg-blue-500/[0.07]' : ''}`}
            onClick={(e) => {
                if (e.ctrlKey || e.metaKey) {
                    toggleSelection(file.id);
                } else {
                    clearSelection();
                    selectFile(file.id);
                }
            }}
            onDoubleClick={() => handlePlay(file)}
            onContextMenu={(e) => handleContextMenu(e, file)}
        >
            {/* Thumbnail/Icon */}
            <div className="w-[52px] h-[52px] rounded-lg overflow-hidden bg-white/[0.03] flex items-center justify-center max-md:w-11 max-md:h-11 max-[480px]:w-10 max-[480px]:h-10">
                {file.thumbnail ? (
                    <img
                        src={`file:///${file.thumbnail.replace(/\\/g, '/')}`}
                        alt={file.filename}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            const img = e.target as HTMLImageElement;
                            img.style.display = 'none';
                            const parent = img.parentElement;
                            if (parent) {
                                parent.classList.add('bg-gradient-to-br', 'from-blue-500/15', 'to-indigo-500/15');
                            }
                        }}
                    />
                ) : (
                    <div className="text-white/35">
                        {file.type === 'video' ? <Video size={22} /> : <Music size={22} />}
                    </div>
                )}
            </div>

            {/* File Info */}
            <div className="min-w-0 flex-1">
                {editingFile === file.id ? (
                    <input
                        type="text"
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        onBlur={() => handleRename(file.id)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                handleRename(file.id);
                            } else if (e.key === 'Escape') {
                                setEditingFile(null);
                                setNewFileName('');
                            }
                        }}
                        className="glass-input w-full rounded-md px-2 py-1 text-[13px] text-white/90"
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                    />
                ) : (
                    <div className="text-[13.5px] font-medium text-white/85 mb-1 overflow-hidden text-ellipsis whitespace-nowrap" title={file.filename}>
                        {file.filename}
                    </div>
                )}
                <div className="flex items-center gap-1.5 text-[11px] text-white/40 tabular-nums">
                    <span className="uppercase tracking-wide">{file.format}</span>
                    <span className="text-white/20">&bull;</span>
                    <span>{formatFileSize(file.size)}</span>
                    {file.width && file.height && (
                        <>
                            <span className="text-white/20">&bull;</span>
                            <span>{file.width}&times;{file.height}</span>
                        </>
                    )}
                    {file.duration && (
                        <>
                            <span className="text-white/20">&bull;</span>
                            <span>{formatDurationDisplay(file.duration)}</span>
                        </>
                    )}
                </div>
            </div>

            {/* Badges */}
            <div className="flex gap-1.5 items-center max-md:hidden">
                {file.favorite && (
                    <div className="px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-300 text-[10px] font-semibold flex items-center gap-[3px]">
                        <Heart size={12} fill="currentColor" />
                    </div>
                )}
                {file.playCount > 0 && (
                    <div className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold flex items-center gap-[3px] tabular-nums">
                        &#9654; {file.playCount}
                    </div>
                )}
            </div>

            {/* Date - hidden on small screens */}
            <div className="text-[11.5px] text-white/35 min-w-[80px] tabular-nums max-md:hidden">
                {new Date(file.addedAt).toLocaleDateString()}
            </div>

            {/* Actions */}
            <div className="flex gap-1.5 items-center">
                <button
                    className="tactile w-9 h-9 rounded-lg bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/20 flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-blue-500/25"
                    onClick={(e) => {
                        e.stopPropagation();
                        handlePlay(file);
                    }}
                    title="Play in OS media player"
                >
                    <Play size={15} fill="currentColor" />
                </button>
                <button
                    className="tactile w-9 h-9 rounded-lg bg-white/[0.05] text-white/45 hover:text-white/80 hover:bg-white/[0.1] flex items-center justify-center opacity-0 group-hover:opacity-100"
                    onClick={(e) => {
                        e.stopPropagation();
                        handleContextMenu(e, file);
                    }}
                    title="More actions"
                >
                    <Database size={15} />
                </button>
            </div>
        </div>
    );

    const mgmtBtn =
        'tactile flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/[0.05] border border-white/[0.07] text-white/75 text-[13px] font-medium w-full justify-start hover:enabled:bg-white/[0.09] disabled:opacity-50 disabled:cursor-not-allowed';
    const mgmtBtnAmber =
        'tactile flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-amber-400/25 text-amber-300/90 text-[13px] font-medium w-full justify-start hover:enabled:bg-amber-500/10 disabled:opacity-50 disabled:cursor-not-allowed';

    return (
        <div className="relative w-full h-full flex flex-col overflow-hidden bg-transparent min-h-0">
            {/* Toolbar */}
            <div className="shrink-0 flex items-center gap-2.5 px-6 pt-1 pb-4 flex-wrap max-md:px-3">
                <div className="relative flex-1 min-w-[200px] max-w-[340px] flex items-center max-md:max-w-none">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 z-[1]" />
                    <input
                        type="text"
                        placeholder="Search files… (regex supported)"
                        value={filter.search}
                        onChange={(e) => setFilter({ search: e.target.value })}
                        className={`glass-input w-full h-10 rounded-lg pl-10 pr-16 text-[13px] text-white/90 placeholder:text-white/25 ${searchMode === 'regex' ? '!border-emerald-400/50' : ''}`}
                        title="Supports regular expressions. Examples: .*\.mp4$ , ^video.*"
                    />
                    {searchMode === 'regex' && filter.search && (
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none bg-emerald-500/20 text-emerald-300 text-[9px] font-bold px-1.5 py-0.5 rounded tracking-[0.5px]">REGEX</span>
                    )}
                </div>

                <Select
                    value={filter.type}
                    onValueChange={(v) => setFilter({ type: v as any })}
                    aria-label="Filter by type"
                    className="h-10 w-auto min-w-[130px] text-[13px]"
                    options={[
                        { value: 'all', label: 'All Files' },
                        { value: 'video', label: 'Videos' },
                        { value: 'audio', label: 'Audio' },
                    ]}
                />

                <button
                    className={`tactile flex items-center gap-1.5 h-10 px-3.5 rounded-lg border text-[13px] font-medium ${filter.favorite ? 'bg-red-500/15 border-red-400/30 text-red-300' : 'bg-white/[0.06] border-white/[0.06] text-white/65 hover:bg-white/[0.1]'}`}
                    onClick={() => setFilter({ favorite: !filter.favorite })}
                >
                    <Heart size={14} fill={filter.favorite ? 'currentColor' : 'none'} />
                    Favorites
                </button>

                <Select
                    value={`${sort.field}-${sort.order}`}
                    onValueChange={(v) => {
                        const [field, order] = v.split('-');
                        setSort({ field: field as any, order: order as any });
                    }}
                    aria-label="Sort by"
                    className="h-10 w-auto min-w-[150px] text-[13px]"
                    options={[
                        { value: 'addedAt-desc', label: 'Recently Added' },
                        { value: 'addedAt-asc', label: 'Oldest First' },
                        { value: 'filename-asc', label: 'Name A-Z' },
                        { value: 'filename-desc', label: 'Name Z-A' },
                        { value: 'size-desc', label: 'Largest First' },
                        { value: 'size-asc', label: 'Smallest First' },
                        { value: 'duration-desc', label: 'Longest First' },
                        { value: 'duration-asc', label: 'Shortest First' },
                    ]}
                />

                <div className="flex-1" />

                <span className="text-[11.5px] text-white/35 tabular-nums whitespace-nowrap max-md:hidden">
                    {filteredFiles.length} / {files.length}
                </span>

                <button
                    className={`tactile flex items-center gap-2 h-10 px-3.5 rounded-lg border text-[13px] font-medium ${showManagement ? 'bg-blue-500/15 border-blue-400/30 text-blue-200' : 'bg-white/[0.06] border-white/[0.06] text-white/70 hover:bg-white/[0.1]'}`}
                    onClick={() => setShowManagement(!showManagement)}
                >
                    <Database size={16} />
                    Manage
                </button>
            </div>

            {/* Animated Library Management Panel */}
            <div className={`shrink-0 overflow-hidden px-6 transition-[max-height] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] max-md:px-3 ${showManagement ? 'max-h-[55vh] overflow-y-auto scrollbar-thin' : 'max-h-0'}`}>
                <div className={`glass-card rounded-lg p-5 mb-4 transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${showManagement ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2.5'}`}>
                    {/* Management Actions Grid */}
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 mb-5 max-[600px]:grid-cols-1">
                        {/* Scan & Import Section */}
                        <div className="bg-white/[0.02] border border-white/[0.05] rounded-lg p-4">
                            <div className="flex items-center gap-2 text-[13px] font-semibold text-white/80 mb-3.5">
                                <FolderPlus size={15} />
                                Scan &amp; Import
                            </div>
                            <div className="flex flex-col gap-2">
                                <button className={mgmtBtn} onClick={handleAutoScan} disabled={isScanning}>
                                    <RotateCcw size={14} className={isScanning ? 'animate-spin' : ''} />
                                    {isScanning ? 'Scanning…' : 'Scan Downloads'}
                                </button>
                                <button className={mgmtBtn} onClick={handleAddFiles} disabled={isScanning}>
                                    <FolderPlus size={14} />
                                    Add Folder
                                </button>
                            </div>
                        </div>

                        {/* Maintenance Section */}
                        <div className="bg-white/[0.02] border border-white/[0.05] rounded-lg p-4">
                            <div className="flex items-center gap-2 text-[13px] font-semibold text-white/80 mb-3.5">
                                <Trash2 size={15} />
                                Maintenance
                            </div>
                            <div className="flex flex-col gap-2">
                                <button className={mgmtBtn} onClick={() => { loadFiles(); loadLibraryStats(); }} disabled={isLoading}>
                                    <RotateCcw size={14} />
                                    Refresh
                                </button>
                                <button className={mgmtBtnAmber} onClick={async () => { await cleanLibrary(); await loadLibraryStats(); }} disabled={isScanning}>
                                    <Trash2 size={14} />
                                    Clean Library
                                </button>
                            </div>
                        </div>

                        {/* Reset Section */}
                        <div className="bg-white/[0.02] border border-white/[0.05] rounded-lg p-4">
                            <div className="flex items-center gap-2 text-[13px] font-semibold text-white/80 mb-3.5">
                                <RotateCcw size={15} />
                                Reset Data
                            </div>
                            <div className="flex flex-col gap-2">
                                <button className={mgmtBtnAmber} onClick={() => handleLibraryAction('reset-play-counts', 'Reset all play counts? This action cannot be undone.')} disabled={isLibraryLoading}>
                                    <Play size={14} />
                                    Reset Play Counts
                                </button>
                                <button className={mgmtBtnAmber} onClick={() => handleLibraryAction('reset-favorites', 'Remove all favorites? This action cannot be undone.')} disabled={isLibraryLoading}>
                                    <Heart size={14} />
                                    Reset Favorites
                                </button>
                            </div>
                        </div>

                        {/* Danger Zone */}
                        <div className="bg-red-500/[0.03] border border-red-400/20 rounded-lg p-4">
                            <div className="flex items-center gap-2 text-[13px] font-semibold text-red-300/90 mb-3.5">
                                <AlertTriangle size={15} />
                                Danger Zone
                            </div>
                            <div className="flex flex-col gap-2">
                                <button
                                    className="tactile flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-red-400/30 text-red-300/90 text-[13px] font-medium w-full justify-start hover:enabled:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
                                    onClick={() => handleLibraryAction('clear', 'Clear entire library? This will remove all files from the library (but not delete the actual files). This action cannot be undone.')}
                                    disabled={isLibraryLoading}
                                >
                                    <AlertTriangle size={14} />
                                    Clear Library
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Library Stats */}
                    {libraryStats && (
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2.5 max-[480px]:grid-cols-3">
                            {[
                                { label: 'Total Files', value: libraryStats.totalFiles },
                                { label: 'Videos', value: libraryStats.videoFiles },
                                { label: 'Audio', value: libraryStats.audioFiles },
                                { label: 'Total Size', value: formatFileSize(libraryStats.totalSize) },
                                { label: 'Duration', value: formatDuration(libraryStats.totalDuration) },
                                { label: 'Favorites', value: libraryStats.favoriteFiles },
                            ].map((s) => (
                                <div key={s.label} className="text-center p-3 bg-white/[0.03] border border-white/[0.05] rounded-lg">
                                    <span className="block text-lg font-semibold text-blue-300 mb-1 tabular-nums max-[480px]:text-base">{s.value}</span>
                                    <span className="block text-[10.5px] text-white/45 uppercase tracking-[0.5px]">{s.label}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6 pb-5 scrollbar-panel min-h-0 max-md:px-3">
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center h-[200px] text-white/45 gap-4">
                        <RotateCcw size={28} className="animate-spin" />
                        <div className="text-sm">Loading library…</div>
                    </div>
                ) : filteredFiles.length === 0 ? (
                    <div className="glass-card rounded-lg flex flex-col items-center justify-center py-16 text-center gap-3 mt-2">
                        <HardDrive size={40} className="text-white/15" />
                        <div className="text-sm font-medium text-white/50">
                            {files.length === 0 ? 'Your library is empty' : 'No files match your filters'}
                        </div>
                        <div className="text-[13px] text-white/35 max-w-[380px]">
                            {files.length === 0
                                ? 'Downloaded files appear here automatically. You can also scan additional folders.'
                                : 'Try adjusting your search or filter criteria.'}
                        </div>
                        {files.length === 0 && (
                            <button className="btn-primary mt-2 flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-[13px] font-semibold" onClick={handleAutoScan}>
                                <RotateCcw size={15} />
                                Scan Downloads
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="w-full flex flex-col gap-2">
                        {filteredFiles.map((file) => (
                            <FileListItem key={file.id} file={file} />
                        ))}
                    </div>
                )}
            </div>

            {/* Context Menu */}
            {contextMenu && (
                <div
                    className="glass-panel fixed z-[1000] rounded-lg py-1.5 min-w-[210px]"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {[
                        { icon: <Play size={14} />, label: 'Play in OS Player', onClick: () => handlePlay(contextMenu.file) },
                        { divider: true },
                        { icon: contextMenu.file.favorite ? <HeartOff size={14} /> : <Heart size={14} />, label: contextMenu.file.favorite ? 'Remove from Favorites' : 'Add to Favorites', onClick: () => handleToggleFavorite(contextMenu.file) },
                        { divider: true },
                        { icon: <Edit3 size={14} />, label: 'Rename', onClick: () => handleStartRename(contextMenu.file) },
                        { icon: <Copy size={14} />, label: 'Copy Path', onClick: () => handleCopyPath(contextMenu.file) },
                        { icon: <Folder size={14} />, label: 'Show in Folder', onClick: () => handleOpenFolder(contextMenu.file) },
                        { divider: true },
                        { icon: <Move size={14} />, label: 'Remove from Library', onClick: () => handleRemoveFromLibrary(contextMenu.file) },
                    ].map((item, i) =>
                        item.divider ? (
                            <hr key={i} className="my-1 border-none border-t border-white/[0.07]" />
                        ) : (
                            <button
                                key={i}
                                className="flex items-center gap-3 w-full px-3.5 py-2 text-white/75 text-[13px] text-left transition-colors hover:bg-white/[0.07] hover:text-white"
                                onClick={item.onClick}
                            >
                                {item.icon}
                                {item.label}
                            </button>
                        )
                    )}
                    <button
                        onClick={() => handleDelete(contextMenu.file)}
                        className="flex items-center gap-3 w-full px-3.5 py-2 text-red-300/85 text-[13px] text-left transition-colors hover:bg-red-500/10 hover:text-red-300"
                    >
                        <Trash2 size={14} />
                        Delete File
                    </button>
                </div>
            )}
        </div>
    );
}
