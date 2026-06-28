import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/auth-store';
import {
    Shield,
    Cookie,
    KeyRound,
    Save,
    Trash2,
    Link as LinkIcon,
    UploadCloud,
    FileText,
    Check,
    Lock,
    LogIn,
    Loader2,
} from 'lucide-react';

export function AuthPanel() {
    const { authEntries, loadAuthEntries, saveCookie, saveCredentials, deleteAuth, loginCapture } =
        useAuthStore();

    // Which "add" form is showing
    const [tab, setTab] = useState<'cookie' | 'pass'>('cookie');

    // Cookie form state
    const [cookieUrl, setCookieUrl] = useState('');
    const [cookieFile, setCookieFile] = useState<File | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Password form state
    const [passUrl, setPassUrl] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');

    useEffect(() => {
        loadAuthEntries();
    }, [loadAuthEntries]);

    const handleCookieSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!cookieUrl || !cookieFile) {
            alert('Please enter a URL and select a cookie file');
            return;
        }

        const content = await cookieFile.text();
        const success = await saveCookie(cookieUrl, content);

        if (success) {
            alert('Cookie saved successfully');
            setCookieUrl('');
            setCookieFile(null);
            loadAuthEntries();
        } else {
            alert('Failed to save cookie');
        }
    };

    const handlePasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!passUrl || !username || !password) {
            alert('Please fill all fields');
            return;
        }

        const success = await saveCredentials(passUrl, username, password);

        if (success) {
            alert('Credentials saved successfully');
            setPassUrl('');
            setUsername('');
            setPassword('');
            loadAuthEntries();
        } else {
            alert('Failed to save credentials');
        }
    };

    const handleDelete = async (domain: string, type: 'cookie' | 'pass') => {
        if (confirm(`Delete ${type} for ${domain}?`)) {
            const success = await deleteAuth(domain, type);
            if (success) {
                loadAuthEntries();
            }
        }
    };

    const handleLoginCapture = async () => {
        if (!cookieUrl) {
            alert('Enter the website URL first');
            return;
        }
        setCapturing(true);
        const res = await loginCapture(cookieUrl);
        setCapturing(false);
        if (res.success) {
            alert(`Saved ${res.count} cookies for ${res.domain}`);
            setCookieUrl('');
            loadAuthEntries();
        } else {
            alert(
                'No cookies were captured. Log in to the site, then close the browser window to save.'
            );
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) setCookieFile(file);
    };

    const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString();

    const tabs = [
        { id: 'cookie' as const, label: 'Cookie', icon: Cookie },
        { id: 'pass' as const, label: 'Password', icon: KeyRound },
    ];

    return (
        <div className="flex flex-col gap-5">
            {/* Add authentication */}
            <div className="glass-card rounded-lg overflow-hidden">
                <div className="flex items-start gap-3 p-6 pb-5 border-b border-white/[0.05]">
                    <div className="shrink-0 w-9 h-9 rounded-lg grid place-items-center bg-blue-500/12 text-blue-400 ring-1 ring-blue-400/15">
                        <Shield className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-white/90 tracking-tight leading-none">Add authentication</h3>
                        <p className="mt-1.5 text-[12.5px] text-white/40 leading-relaxed">
                            Stored locally on this device and applied automatically to matching sites.
                        </p>
                    </div>
                </div>

                <div className="p-6">
                    {/* Segmented control */}
                    <div className="inline-flex p-1 gap-1 rounded-lg bg-black/25 border border-white/[0.06] mb-6">
                        {tabs.map((t) => {
                            const Icon = t.icon;
                            const isActive = tab === t.id;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setTab(t.id)}
                                    className={`tactile flex items-center gap-2 h-8 px-4 rounded-md text-[13px] font-medium ${
                                        isActive ? 'bg-white/[0.09] text-white' : 'text-white/45 hover:text-white/80'
                                    }`}
                                >
                                    <Icon className="w-[14px] h-[14px]" />
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>

                    {tab === 'cookie' ? (
                        <form onSubmit={handleCookieSubmit} className="flex flex-col gap-5 animate-fade-in-up-fast">
                            <div className="flex flex-col gap-2">
                                <label className="text-[13px] font-medium text-white/70">Website URL</label>
                                <div className="relative flex items-center">
                                    <LinkIcon className="absolute left-4 w-4 h-4 text-white/35" />
                                    <input
                                        type="url"
                                        placeholder="https://youtube.com"
                                        value={cookieUrl}
                                        onChange={(e) => setCookieUrl(e.target.value)}
                                        className="glass-input h-11 rounded-lg pl-11 pr-4 text-sm text-white/90 w-full placeholder:text-white/25"
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleLoginCapture}
                                disabled={!cookieUrl || capturing}
                                className="btn-primary tactile flex items-center justify-center gap-2 w-full h-11 rounded-lg text-sm font-semibold text-white disabled:text-white/25"
                            >
                                {capturing ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Waiting for login…
                                    </>
                                ) : (
                                    <>
                                        <LogIn className="w-4 h-4" />
                                        Log in &amp; capture automatically
                                    </>
                                )}
                            </button>
                            <p className="-mt-2 text-[12px] text-white/40 leading-relaxed">
                                Opens the site in a window. Log in, then close it — Oxygen saves the
                                cookies for you. No manual export needed.
                            </p>

                            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-white/25">
                                <span className="h-px flex-1 bg-white/[0.08]" />
                                or upload a file
                                <span className="h-px flex-1 bg-white/[0.08]" />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-[13px] font-medium text-white/70">Cookies file</label>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".txt"
                                    className="sr-only"
                                    onChange={(e) => setCookieFile(e.target.files?.[0] || null)}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDragOver(true);
                                    }}
                                    onDragLeave={() => setDragOver(false)}
                                    onDrop={handleDrop}
                                    className={`tactile group flex items-center gap-3 w-full rounded-lg border border-dashed px-4 py-4 text-left transition-colors ${
                                        dragOver
                                            ? 'border-blue-400/50 bg-blue-500/10'
                                            : cookieFile
                                            ? 'border-emerald-400/30 bg-emerald-500/[0.06]'
                                            : 'border-white/[0.12] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/20'
                                    }`}
                                >
                                    <div className={`shrink-0 w-9 h-9 rounded-lg grid place-items-center ${cookieFile ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.05] text-white/45'}`}>
                                        {cookieFile ? <Check className="w-[18px] h-[18px]" /> : <UploadCloud className="w-[18px] h-[18px]" />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        {cookieFile ? (
                                            <>
                                                <div className="text-sm text-white/90 truncate flex items-center gap-1.5">
                                                    <FileText className="w-3.5 h-3.5 text-white/40 shrink-0" />
                                                    {cookieFile.name}
                                                </div>
                                                <div className="text-[12px] text-emerald-300/80 mt-0.5">Ready to upload · click to replace</div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="text-sm text-white/75">Click to choose, or drop a file here</div>
                                                <div className="text-[12px] text-white/40 mt-0.5">Netscape-format cookies exported from your browser</div>
                                            </>
                                        )}
                                    </div>
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={!cookieUrl || !cookieFile}
                                className="btn-primary tactile flex items-center justify-center gap-2 w-full h-11 rounded-lg text-sm font-semibold text-white disabled:text-white/25"
                            >
                                <UploadCloud className="w-4 h-4" />
                                Save cookie
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-5 animate-fade-in-up-fast">
                            <div className="flex flex-col gap-2">
                                <label className="text-[13px] font-medium text-white/70">Website URL</label>
                                <div className="relative flex items-center">
                                    <LinkIcon className="absolute left-4 w-4 h-4 text-white/35" />
                                    <input
                                        type="url"
                                        placeholder="https://example.com"
                                        value={passUrl}
                                        onChange={(e) => setPassUrl(e.target.value)}
                                        className="glass-input h-11 rounded-lg pl-11 pr-4 text-sm text-white/90 w-full placeholder:text-white/25"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
                                <div className="flex flex-col gap-2">
                                    <label className="text-[13px] font-medium text-white/70">Username</label>
                                    <input
                                        type="text"
                                        placeholder="Enter username"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        className="glass-input h-11 rounded-lg px-4 text-sm text-white/90 w-full placeholder:text-white/25"
                                        required
                                    />
                                </div>

                                <div className="flex flex-col gap-2">
                                    <label className="text-[13px] font-medium text-white/70">Password</label>
                                    <div className="relative flex items-center">
                                        <Lock className="absolute left-4 w-4 h-4 text-white/35" />
                                        <input
                                            type="password"
                                            placeholder="Enter password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            className="glass-input h-11 rounded-lg pl-11 pr-4 text-sm text-white/90 w-full placeholder:text-white/25"
                                            required
                                        />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={!passUrl || !username || !password}
                                className="btn-primary tactile flex items-center justify-center gap-2 w-full h-11 rounded-lg text-sm font-semibold text-white disabled:text-white/25"
                            >
                                <Save className="w-4 h-4" />
                                Save credentials
                            </button>
                        </form>
                    )}
                </div>
            </div>

            {/* Saved */}
            <div className="glass-card rounded-lg p-6">
                <div className="flex items-center gap-2 mb-5">
                    <Shield className="w-4 h-4 text-white/40" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">Saved</span>
                    {authEntries.length > 0 && (
                        <span className="text-[11px] font-medium text-white/40 tabular-nums bg-white/[0.06] rounded-full px-2 py-0.5">
                            {authEntries.length}
                        </span>
                    )}
                </div>

                {authEntries.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <div className="w-12 h-12 rounded-lg grid place-items-center bg-white/[0.03] mb-4">
                            <Shield className="w-6 h-6 text-white/15" />
                        </div>
                        <div className="text-sm font-medium text-white/60 mb-1">Nothing saved yet</div>
                        <div className="text-[13px] text-white/35">Add a cookie or password above to get started</div>
                    </div>
                ) : (
                    <div className="flex flex-col gap-2">
                        {authEntries.map((entry) => {
                            const isCookie = entry.type === 'cookie';
                            const ok = entry.status === 'success';
                            return (
                                <div
                                    key={`${entry.domain}-${entry.type}`}
                                    className="group flex items-center gap-3.5 rounded-lg border border-white/[0.05] bg-white/[0.015] px-3.5 py-3 hover:bg-white/[0.03] transition-colors"
                                >
                                    <div className={`shrink-0 w-9 h-9 rounded-lg grid place-items-center ${
                                        isCookie ? 'bg-blue-500/12 text-blue-300' : 'bg-amber-500/12 text-amber-300'
                                    }`}>
                                        {isCookie ? <Cookie className="w-[18px] h-[18px]" /> : <KeyRound className="w-[18px] h-[18px]" />}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-white/90 font-mono truncate">{entry.domain}</div>
                                        <div className="flex items-center gap-1.5 text-[12px] text-white/40 tabular-nums mt-0.5">
                                            <span className={`inline-block w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                            <span className={ok ? 'text-white/45' : 'text-red-400/80'}>{ok ? 'Active' : 'Error'}</span>
                                            <span className="text-white/15">·</span>
                                            <span>{isCookie ? 'Cookie' : 'Password'}</span>
                                            <span className="text-white/15">·</span>
                                            <span>{formatDate(entry.createdAt)}</span>
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => handleDelete(entry.domain, entry.type)}
                                        className="tactile shrink-0 grid place-items-center w-9 h-9 rounded-lg text-white/35 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                                        title={`Delete ${entry.type} for ${entry.domain}`}
                                    >
                                        <Trash2 className="w-[16px] h-[16px]" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
