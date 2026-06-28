import { app } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { spawn } from 'child_process';

/**
 * Keeps yt-dlp up to date.
 *
 * yt-dlp must be updated frequently to keep working against sites like YouTube.
 * The bundled binary (under resources/binaries) lives in a read-only location in
 * packaged builds (e.g. Program Files), so `yt-dlp -U` cannot overwrite it there.
 *
 * Strategy: keep a writable working copy in `userData/bin/` and run yt-dlp's
 * built-in, checksum-verified self-updater on that copy. The app prefers the
 * user copy when it exists, falling back to the bundled binary otherwise.
 */
export class YtDlpUpdater {
    private readonly binaryName: string;
    private readonly bundledPath: string;
    private readonly userDir: string;
    private readonly userPath: string;

    constructor() {
        const platform =
            process.platform === 'win32' ? 'win32' : process.platform === 'darwin' ? 'darwin' : 'linux';
        this.binaryName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';

        this.bundledPath = app.isPackaged
            ? path.join(process.resourcesPath, 'binaries', this.binaryName)
            : path.join(__dirname, '../../resources/binaries', platform, this.binaryName);

        this.userDir = path.join(app.getPath('userData'), 'bin');
        this.userPath = path.join(this.userDir, this.binaryName);
    }

    /** Path the app should actually run: the writable user copy if present, else the bundled one. */
    async getActivePath(): Promise<string> {
        try {
            await fs.access(this.userPath);
            return this.userPath;
        } catch {
            return this.bundledPath;
        }
    }

    /**
     * Ensure a writable copy exists and self-update it to the latest stable
     * release. Safe to call on every startup: it's a no-op when already current
     * and silently does nothing when offline. Never throws.
     */
    async checkForUpdates(): Promise<{ updated: boolean; version: string | null }> {
        try {
            await this.ensureUserCopy();

            const before = await this.getVersion(this.userPath);
            const ok = await this.selfUpdate(this.userPath);
            if (!ok) return { updated: false, version: before };

            const after = await this.getVersion(this.userPath);
            const updated = Boolean(after && after !== before);
            if (updated) {
                console.warn(`[yt-dlp] Updated ${before ?? '?'} -> ${after}`);
            } else {
                console.warn(`[yt-dlp] Up to date (${after ?? before ?? 'unknown'})`);
            }
            return { updated, version: after };
        } catch (error) {
            console.error('[yt-dlp] Update check failed:', error);
            return { updated: false, version: null };
        }
    }

    /**
     * Make sure the writable user copy exists and is at least as new as the
     * bundled binary. A newer bundled binary (shipped with an app update) wins
     * over a stale user copy.
     */
    private async ensureUserCopy(): Promise<void> {
        await fs.mkdir(this.userDir, { recursive: true });

        const userExists = await this.exists(this.userPath);
        if (!userExists) {
            await this.copyBinary(this.bundledPath, this.userPath);
            return;
        }

        const [bundledVer, userVer] = await Promise.all([
            this.getVersion(this.bundledPath),
            this.getVersion(this.userPath),
        ]);

        if (bundledVer && userVer && this.compareVersions(bundledVer, userVer) > 0) {
            console.warn(`[yt-dlp] Bundled binary (${bundledVer}) is newer than user copy (${userVer}); refreshing`);
            await this.copyBinary(this.bundledPath, this.userPath);
        }
    }

    private async copyBinary(from: string, to: string): Promise<void> {
        await fs.copyFile(from, to);
        if (process.platform !== 'win32') {
            await fs.chmod(to, 0o755);
        }
    }

    /** Run `yt-dlp -U`. Resolves true if the updater ran cleanly, false on error/timeout. */
    private selfUpdate(binPath: string): Promise<boolean> {
        return new Promise((resolve) => {
            const proc = spawn(binPath, ['--update-to', 'stable'], {
                env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
                stdio: ['ignore', 'pipe', 'pipe'],
            });

            let settled = false;
            const finish = (value: boolean) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(value);
            };

            const timer = setTimeout(() => {
                proc.kill('SIGTERM');
                console.warn('[yt-dlp] Update timed out');
                finish(false);
            }, 60_000);

            proc.stdout.on('data', (d: Buffer) => console.warn('[yt-dlp]', d.toString('utf8').trim()));
            proc.stderr.on('data', (d: Buffer) => console.warn('[yt-dlp]', d.toString('utf8').trim()));
            proc.on('close', (code) => finish(code === 0));
            proc.on('error', (err) => {
                console.error('[yt-dlp] Update process error:', err);
                finish(false);
            });
        });
    }

    private getVersion(binPath: string): Promise<string | null> {
        return new Promise((resolve) => {
            let out = '';
            const proc = spawn(binPath, ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] });
            proc.stdout.on('data', (d: Buffer) => (out += d.toString('utf8')));
            proc.on('close', () => resolve(out.trim() || null));
            proc.on('error', () => resolve(null));
        });
    }

    private async exists(p: string): Promise<boolean> {
        try {
            await fs.access(p);
            return true;
        } catch {
            return false;
        }
    }

    /** Compare yt-dlp date versions (e.g. "2026.06.09"). >0 if a is newer than b. */
    private compareVersions(a: string, b: string): number {
        const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
        const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
            const diff = (pa[i] || 0) - (pb[i] || 0);
            if (diff !== 0) return diff;
        }
        return 0;
    }
}
