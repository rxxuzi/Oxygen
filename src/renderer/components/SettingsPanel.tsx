import React from 'react';
import { useSettingsStore } from '../stores/settings-store';
import { Select } from './ui/Select';
import { VideoFormat, AudioFormat, VideoMux } from '../../shared/types';
import {
    Video,
    Music2,
    Download,
    Settings2,
    FolderOpen,
    RotateCcw,
    Image as ImageIcon,
    Globe,
    Subtitles,
    Bell
} from 'lucide-react';

export function SettingsPanel() {
    const { settings, updateSettings, resetSettings } = useSettingsStore();

    const handleBrowse = async (type: 'video' | 'audio') => {
        const path = await window.electron.dialog.openFolder();
        if (path) {
            updateSettings({
                [type === 'video' ? 'videoOutputPath' : 'audioOutputPath']: path
            });
        }
    };

    const videoFormatOptions = [
        { value: 'auto', label: 'Auto' },
        { value: 'mp4', label: 'MP4' },
        { value: 'mov', label: 'MOV' },
        { value: 'webm', label: 'WebM' }
    ];

    const audioFormatOptions = [
        { value: 'auto', label: 'Auto' },
        { value: 'mp3', label: 'MP3' },
        { value: 'wav', label: 'WAV' },
        { value: 'aac', label: 'AAC' }
    ];

    const videoMuxOptions = [
        { value: 'auto', label: 'Auto · copy, re-encode on failure' },
        { value: 'copy', label: 'Copy · fastest, may fail on some codecs' },
        { value: 'reencode', label: 'Re-encode · slow, most compatible' }
    ];

    return (
        <div className="space-y-5">
            {/* Video Settings */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Video className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Video</span>
                </div>

                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Format</label>
                        <Select
                            value={settings.videoFormat}
                            onValueChange={(v) => updateSettings({ videoFormat: v as VideoFormat })}
                            options={videoFormatOptions}
                            aria-label="Video format"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Conversion</label>
                        <Select
                            value={settings.videoMux ?? 'auto'}
                            onValueChange={(v) => updateSettings({ videoMux: v as VideoMux })}
                            options={videoMuxOptions}
                            aria-label="Video conversion mode"
                        />
                        <span className="text-xs text-white/40">
                            How the final file is produced. Auto copies streams and re-encodes only if
                            that fails (e.g. AV1 → MOV).
                        </span>
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Output Path</label>
                        <div className="flex gap-2 items-stretch w-full max-md:flex-col">
                            <input
                                type="text"
                                value={settings.videoOutputPath}
                                onChange={(e) => updateSettings({ videoOutputPath: e.target.value })}
                                className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 flex-1 min-w-0 w-full placeholder:text-white/25"
                                placeholder="Choose output folder..."
                            />
                            <button
                                onClick={() => handleBrowse('video')}
                                className="tactile px-5 h-11 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-white/75 hover:text-white/90 text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap max-md:w-full max-md:justify-center"
                            >
                                <FolderOpen size={16} />
                                Browse
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Audio Settings */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Music2 className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Audio</span>
                </div>

                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Format</label>
                        <Select
                            value={settings.audioFormat}
                            onValueChange={(v) => updateSettings({ audioFormat: v as AudioFormat })}
                            options={audioFormatOptions}
                            aria-label="Audio format"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Output Path</label>
                        <div className="flex gap-2 items-stretch w-full max-md:flex-col">
                            <input
                                type="text"
                                value={settings.audioOutputPath}
                                onChange={(e) => updateSettings({ audioOutputPath: e.target.value })}
                                className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 flex-1 min-w-0 w-full placeholder:text-white/25"
                                placeholder="Choose output folder..."
                            />
                            <button
                                onClick={() => handleBrowse('audio')}
                                className="tactile px-5 h-11 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-white/75 hover:text-white/90 text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap max-md:w-full max-md:justify-center"
                            >
                                <FolderOpen size={16} />
                                Browse
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Download Settings */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Download className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Download</span>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4 max-md:grid-cols-1">
                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Segments</label>
                        <input
                            type="number"
                            min="1"
                            max="10"
                            value={settings.segments}
                            onChange={(e) => updateSettings({ segments: parseInt(e.target.value) || 4 })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full tabular-nums placeholder:text-white/25"
                            placeholder="4"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Retries</label>
                        <input
                            type="number"
                            min="0"
                            value={settings.retries}
                            onChange={(e) => updateSettings({ retries: parseInt(e.target.value) || 5 })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full tabular-nums placeholder:text-white/25"
                            placeholder="5"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Buffer Size</label>
                        <input
                            type="text"
                            value={settings.bufferSize}
                            onChange={(e) => updateSettings({ bufferSize: e.target.value })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full placeholder:text-white/25"
                            placeholder="16K"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="text-[13px] font-medium text-white/70">Chunk Size</label>
                        <input
                            type="text"
                            value={settings.chunkSize}
                            onChange={(e) => updateSettings({ chunkSize: e.target.value.trim() })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full placeholder:text-white/25"
                            placeholder="Off"
                        />
                    </div>
                </div>
                <p className="mt-3 text-[12px] text-white/40">
                    Chunk Size splits each file into smaller HTTP requests (e.g. 10M) so CDNs that cut long
                    connections (bilibili etc.) don&apos;t abort the download. Leave empty to disable.
                </p>
            </div>

            {/* Thumbnail Settings */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <ImageIcon className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Thumbnails</span>
                </div>

                <div className="divide-y divide-white/[0.05]">
                    <div
                        className="tactile flex items-center justify-between py-3.5 first:pt-0 cursor-pointer"
                        onClick={() => updateSettings({ writeThumbnail: !settings.writeThumbnail })}
                    >
                        <div className="flex flex-col gap-0.5 flex-1 pr-4">
                            <span className="text-[13px] font-medium text-white/80">Write thumbnail</span>
                            <span className="text-xs text-white/40">Save thumbnail image separately</span>
                        </div>
                        <div className={`toggle-switch ${settings.writeThumbnail ? 'active' : ''}`} />
                    </div>

                    <div
                        className="tactile flex items-center justify-between py-3.5 cursor-pointer"
                        onClick={() => updateSettings({ embedThumbnail: !settings.embedThumbnail })}
                    >
                        <div className="flex flex-col gap-0.5 flex-1 pr-4">
                            <span className="text-[13px] font-medium text-white/80">Embed thumbnail</span>
                            <span className="text-xs text-white/40">Embed thumbnail in media file</span>
                        </div>
                        <div className={`toggle-switch ${settings.embedThumbnail ? 'active' : ''}`} />
                    </div>
                </div>
            </div>

            {/* Notifications */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Bell className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Notifications</span>
                </div>

                <div
                    className="tactile flex items-center justify-between py-1 cursor-pointer"
                    onClick={() => updateSettings({ notifications: !settings.notifications })}
                >
                    <div className="flex flex-col gap-0.5 flex-1 pr-4">
                        <span className="text-[13px] font-medium text-white/80">Desktop notifications</span>
                        <span className="text-xs text-white/40">Notify when a download finishes or fails</span>
                    </div>
                    <div className={`toggle-switch ${settings.notifications ? 'active' : ''}`} />
                </div>
            </div>

            {/* Network & Subtitles */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Settings2 className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Advanced</span>
                </div>

                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2 w-full">
                        <label className="flex items-center gap-1.5 text-[13px] font-medium text-white/70">
                            <Globe className="w-3.5 h-3.5 text-white/40" /> Proxy Server
                        </label>
                        <input
                            type="text"
                            value={settings.proxy}
                            onChange={(e) => updateSettings({ proxy: e.target.value })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full placeholder:text-white/25"
                            placeholder="http://proxyserver:port"
                        />
                    </div>

                    <div className="flex flex-col gap-2 w-full">
                        <label className="flex items-center gap-1.5 text-[13px] font-medium text-white/70">
                            <Subtitles className="w-3.5 h-3.5 text-white/40" /> Subtitle Languages
                        </label>
                        <input
                            type="text"
                            value={settings.subtitles}
                            onChange={(e) => updateSettings({ subtitles: e.target.value })}
                            className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full placeholder:text-white/25"
                            placeholder="en.*,ja"
                        />
                    </div>
                </div>
            </div>

            {/* Reset Button */}
            <button
                onClick={resetSettings}
                className="tactile w-full h-11 bg-transparent border border-white/[0.08] rounded-lg text-white/50 text-sm font-medium flex items-center justify-center gap-2 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400"
            >
                <RotateCcw size={16} />
                Reset to Defaults
            </button>
        </div>
    );
}
