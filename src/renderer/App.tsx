import React, { useState, useEffect } from 'react';
import { Download, Settings, FileText, Shield, HardDrive, Minus, Square, X, Copy } from 'lucide-react';
import { OxygenIcon } from './components/ui/OxygenIcon';
import { DownloadForm } from './components/DownloadForm';
import { SettingsPanel } from './components/SettingsPanel';
import { LogsViewer } from './components/LogsViewer';
import { AuthPanel } from './components/AuthPanel';
import { LibraryPanel } from './components/LibraryPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useDownloadStore } from './stores/download-store';
import { useSettingsStore } from './stores/settings-store';

const TABS = [
    { id: 'main', label: 'Download', icon: Download, title: 'Download', subtitle: 'Pull video & audio from anywhere' },
    { id: 'library', label: 'Library', icon: HardDrive, title: 'Library', subtitle: 'Everything you have saved' },
    { id: 'settings', label: 'Settings', icon: Settings, title: 'Settings', subtitle: 'Tune Oxygen to your taste' },
    { id: 'logs', label: 'Logs', icon: FileText, title: 'Logs', subtitle: 'A history of your downloads' },
    { id: 'auth', label: 'Auth', icon: Shield, title: 'Authentication', subtitle: 'Cookies & credentials per site' },
] as const;

export default function App() {
    const [activeTab, setActiveTab] = useState<string>('main');
    const [isMaximized, setIsMaximized] = useState(false);
    const { items } = useDownloadStore();
    const { loadSettings } = useSettingsStore();

    const activeItems = items.filter((i) => i.status === 'downloading');
    const isDownloading = activeItems.length > 0;
    const avgPercent = isDownloading
        ? activeItems.reduce((sum, i) => sum + (i.progress?.percent || 0), 0) / activeItems.length
        : 0;

    useEffect(() => {
        loadSettings();
        window.electron.window.isMaximized().then(setIsMaximized);
    }, [loadSettings]);

    const handleMinimize = () => window.electron.window.minimize();
    const handleMaximize = async () => {
        await window.electron.window.maximize();
        setIsMaximized(await window.electron.window.isMaximized());
    };
    const handleClose = () => window.electron.window.close();

    const active = TABS.find((t) => t.id === activeTab) ?? TABS[0];

    return (
        <ErrorBoundary>
            <div className="relative h-screen flex flex-col overflow-hidden bg-[#0a0b0e] text-white select-none">
                {/* Title bar */}
                <div
                    className="relative z-20 flex items-center h-9 border-b border-white/[0.06] bg-white/[0.02] backdrop-blur-xl"
                    style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
                >
                    <div className="flex items-center gap-2.5 px-4">
                        <OxygenIcon size={15} className="text-blue-400" />
                        <span className="text-[12px] font-semibold tracking-tight text-white/80">Oxygen</span>
                    </div>
                    <div className="flex-1" />
                    <div className="flex items-center h-full" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
                        <button onClick={handleMinimize} title="Minimize"
                            className="group w-11 h-9 grid place-items-center hover:bg-white/[0.06] transition-colors">
                            <Minus className="w-[15px] h-[15px] text-white/40 group-hover:text-white/80 transition-colors" />
                        </button>
                        <button onClick={handleMaximize} title={isMaximized ? 'Restore' : 'Maximize'}
                            className="group w-11 h-9 grid place-items-center hover:bg-white/[0.06] transition-colors">
                            <Square className="w-3 h-3 text-white/40 group-hover:text-white/80 transition-colors" />
                        </button>
                        <button onClick={handleClose} title="Close"
                            className="group w-11 h-9 grid place-items-center hover:bg-red-500/90 transition-colors">
                            <X className="w-[15px] h-[15px] text-white/40 group-hover:text-white transition-colors" />
                        </button>
                    </div>
                </div>

                <div className="relative z-10 flex flex-1 overflow-hidden">
                    {/* Sidebar */}
                    <aside className="w-[228px] shrink-0 flex flex-col border-r border-white/[0.06] bg-white/[0.015] backdrop-blur-2xl">
                        <nav className="flex-1 p-3 space-y-1">
                            {TABS.map((tab) => {
                                const Icon = tab.icon;
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`tactile group w-full flex items-center gap-3 px-3 h-9 rounded-md text-left ${
                                            isActive
                                                ? 'bg-white/[0.06] text-white'
                                                : 'text-white/55 hover:text-white/90 hover:bg-white/[0.03]'
                                        }`}
                                    >
                                        <Icon className={`w-[17px] h-[17px] transition-colors ${isActive ? 'text-white/90' : 'text-white/40 group-hover:text-white/70'}`} />
                                        <span className="text-[13px] font-medium tracking-tight">{tab.label}</span>
                                    </button>
                                );
                            })}
                        </nav>

                        {/* Live download chip */}
                        {isDownloading && (
                            <div className="p-3 animate-fade-in-up-fast">
                                <div className="glass-card rounded-lg p-3.5">
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex items-center gap-2">
                                            <span className="relative flex h-2 w-2">
                                                <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-60 animate-ping" />
                                                <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-400" />
                                            </span>
                                            <span className="text-[11px] font-semibold tracking-wide text-white/70 uppercase">Downloading</span>
                                        </div>
                                        <span className="text-[11px] font-mono text-blue-300 tabular-nums">{Math.round(avgPercent)}%</span>
                                    </div>
                                    <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                                        <div className="h-full rounded-full bg-blue-400 transition-[width] duration-300" style={{ width: `${avgPercent}%` }} />
                                    </div>
                                    <div className="mt-2 text-[11px] text-white/40 truncate">
                                        {activeItems.length > 1
                                            ? `${activeItems.length} downloads in progress`
                                            : activeItems[0]?.progress?.filename || 'Preparing…'}
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="px-4 py-3 flex items-center gap-1.5 text-[10.5px] text-white/25">
                            <Copy className="w-3 h-3" />
                            <span>Paste a link anywhere to start</span>
                        </div>
                    </aside>

                    {/* Main */}
                    <main className="flex-1 flex flex-col overflow-hidden">
                        <header className="px-9 pt-8 pb-5 shrink-0">
                            <h2 className="text-[26px] font-semibold tracking-tight text-white leading-none">{active.title}</h2>
                            <p className="mt-1.5 text-[13.5px] text-white/40">{active.subtitle}</p>
                        </header>

                        {activeTab === 'library' ? (
                            <div className="flex-1 overflow-hidden px-3 pb-3">
                                <LibraryPanel />
                            </div>
                        ) : activeTab === 'main' ? (
                            <div className="flex-1 overflow-hidden">
                                <DownloadForm />
                            </div>
                        ) : (
                            <div className="flex-1 overflow-y-auto scrollbar-panel">
                                <div className="px-9 pb-10 max-w-3xl mx-auto animate-fade-in-up-fast">
                                    {activeTab === 'settings' && <SettingsPanel />}
                                    {activeTab === 'logs' && <LogsViewer />}
                                    {activeTab === 'auth' && <AuthPanel />}
                                </div>
                            </div>
                        )}
                    </main>
                </div>
            </div>
        </ErrorBoundary>
    );
}
