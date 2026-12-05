import {spawn} from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import {app} from 'electron';
import {DownloadOptions, DownloadProgress, DownloadResult, VideoMux} from '../shared/types';
import {StreamInterceptor} from './stream-interceptor';
import {YtDlpUpdater} from './ytdlp-updater';

// Waits before each app-level re-run of yt-dlp after a transient error.
const TRANSIENT_RETRY_DELAYS_MS = [3000, 8000, 15000];

export class Downloader {
    private ytDlpPath: string;
    private readonly ffmpegPath: string;
    private readonly updater = new YtDlpUpdater();
    // Active yt-dlp processes keyed by download id, so multiple downloads can
    // run in parallel and be cancelled individually.
    private processes = new Map<string, any>();
    // Ids cancelled by the user, so transient-error retries don't revive them.
    private cancelled = new Set<string>();

    constructor() {
        const platform = process.platform === 'win32' ? 'win32' :
            process.platform === 'darwin' ? 'darwin' : 'linux';

        const binariesPath = app.isPackaged
            ? path.join(process.resourcesPath, 'binaries')
            : path.join(__dirname, '../../resources/binaries', platform);

        this.ytDlpPath = path.join(binariesPath, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
        this.ffmpegPath = path.join(binariesPath, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    }

    async download(
        id: string,
        url: string,
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void
    ): Promise<DownloadResult> {
        // Prefer the auto-updated user copy of yt-dlp when available.
        this.ytDlpPath = await this.updater.getActivePath();
        this.cancelled.delete(id);

        // Mux strategy: 'copy' is fast but fails on some codec/container combos
        // (e.g. AV1 → MOV). 'auto' tries copy first and re-encodes on a
        // conversion failure. The mode is carried on the per-call options copy
        // (NOT an instance field) so parallel downloads don't race.
        const muxSetting: VideoMux = options.videoMux ?? 'auto';
        const firstMode = muxSetting === 'reencode' ? 'reencode' : 'copy';

        try {
            return await this.runStrategies(id, url, { ...options, videoMux: firstMode }, progressCallback);
        } catch (error) {
            const conversionFailed = Boolean(error && (error as any).conversionFailed);
            if (muxSetting === 'auto' && firstMode === 'copy' && conversionFailed && !options.audioOnly) {
                console.warn('[Download] Stream copy failed during conversion, retrying with re-encode...');
                return await this.runStrategies(id, url, { ...options, videoMux: 'reencode' }, progressCallback);
            }
            throw error;
        }
    }

    private async runStrategies(
        id: string,
        url: string,
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void
    ): Promise<DownloadResult> {
        // Try different strategies if YouTube bot detection occurs
        const strategies = [
            () => this.buildArgumentsWithoutCookies(url, options), // Start without cookies to avoid permission issues
            () => this.buildArgumentsSafeCookies(url, options), // Safe cookie approach with modern headers
            () => this.buildArgumentsWithFirefox(url, options), // Firefox user agent
            () => this.buildArgumentsWithAlternativeUA(url, options), // Mobile user agent
            () => this.buildArgumentsYouTubeSpecific(url, options), // YouTube-specific workarounds
            () => this.buildArgumentsBasic(url, options) // Basic approach as last resort
        ];

        for (let i = 0; i < strategies.length; i++) {
            try {
                const args = strategies[i]();
                
                // Create output directory if it doesn't exist
                await fs.mkdir(options.outputPath, { recursive: true });

                return await this.executeWithTransientRetry(id, args, options, progressCallback);
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                
                // Check for various error types that indicate we should try next strategy
                const shouldRetry = (
                    errorMessage.includes('Sign in to confirm') ||
                    errorMessage.includes('Requested format is not available') ||
                    errorMessage.includes('No video formats found') ||
                    errorMessage.includes('Could not copy Chrome cookie database') ||
                    errorMessage.includes('Permission denied') ||
                    errorMessage.includes('failed to load cookies') ||
                    errorMessage.includes('CookieLoadError')
                ) && i < strategies.length - 1;
                
                if (shouldRetry) {
                    console.log(`Strategy ${i + 1} failed (${this.getStrategyName(i)}), trying strategy ${i + 2}...`);
                    continue;
                }

                // If it's the last strategy or non-recoverable error, throw a
                // user-friendly error instead of the raw yt-dlp stderr dump.
                const friendly = new Error(this.friendlyError(errorMessage, options));
                // Flag conversion failures so download() can retry with re-encode.
                if (this.isConversionError(errorMessage)) {
                    (friendly as any).conversionFailed = true;
                }
                throw friendly;
            }
        }

        throw new Error('All download strategies failed');
    }

    /**
     * Re-run yt-dlp when it gives up on a transient CDN error (e.g. bilibili's
     * HTTP 567). yt-dlp's own --retries hit the same stream URL, which keeps
     * failing on a bad CDN node; a fresh run re-extracts the URLs (often landing
     * on another node) and resumes from the existing .part files.
     */
    private async executeWithTransientRetry(
        id: string,
        args: string[],
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void
    ): Promise<DownloadResult> {
        for (let attempt = 0; ; attempt++) {
            try {
                return await this.executeDownload(id, args, options, progressCallback);
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                if (
                    this.cancelled.has(id) ||
                    attempt >= TRANSIENT_RETRY_DELAYS_MS.length ||
                    !this.isTransientError(message)
                ) {
                    throw error;
                }

                const delay = TRANSIENT_RETRY_DELAYS_MS[attempt];
                console.warn(
                    `[Download] Transient error, re-running yt-dlp in ${delay}ms ` +
                    `(${attempt + 1}/${TRANSIENT_RETRY_DELAYS_MS.length})`
                );
                progressCallback({
                    percent: 0, downloadedBytes: 0, totalBytes: 0, speed: '0',
                    eta: `Retrying (${attempt + 1}/${TRANSIENT_RETRY_DELAYS_MS.length})...`,
                    filename: '',
                });
                await new Promise((r) => setTimeout(r, delay));
                if (this.cancelled.has(id)) throw error;
            }
        }
    }

    private isTransientError(message: string): boolean {
        return /HTTP Error (5\d\d|429)|IncompleteRead|Connection reset|timed out/i.test(message);
    }

    private isConversionError(message: string): boolean {
        const m = message.toLowerCase();
        return m.includes('conversion failed') || m.includes('postprocessing');
    }

    /**
     * Convert a raw yt-dlp error into a concise, actionable message. The most
     * common unrecoverable case is age-restricted / login-gated content that
     * requires authentication cookies the app doesn't have.
     */
    private friendlyError(rawMessage: string, options: DownloadOptions): string {
        const msg = rawMessage.toLowerCase();
        const hasCookies = Boolean(options.cookieFile);

        if (msg.includes('sign in to confirm your age') || msg.includes('age-restricted')) {
            return hasCookies
                ? 'This age-restricted video could not be downloaded. The saved cookies may be expired or belong to an account that cannot view this video. Please re-export fresh cookies (from an account that can watch it) in the Auth tab.'
                : 'This video is age-restricted and requires you to be signed in. Add your YouTube cookies in the Auth tab (export them in Netscape format from a browser where you are logged in), then try again.';
        }

        if (msg.includes('sign in to confirm') && (msg.includes('not a bot') || msg.includes("you're not a bot"))) {
            return 'YouTube is asking to confirm you are not a bot. Add your YouTube cookies in the Auth tab (Netscape format) and try again.';
        }

        if (msg.includes('private video')) {
            return 'This is a private video. You need cookies from an account that has access. Add them in the Auth tab.';
        }

        if (msg.includes('members-only') || msg.includes('this video is available to this channel')) {
            return 'This is a members-only video. Add cookies from a member account in the Auth tab.';
        }

        if (msg.includes('video unavailable') || msg.includes('removed by the uploader') || msg.includes('account associated with this video has been terminated')) {
            return 'This video is unavailable (it may have been removed or made private).';
        }

        if (msg.includes('requested format is not available') || msg.includes('no video formats found')) {
            return 'No downloadable format was found for the selected options. Try a different format/quality, or update yt-dlp (it auto-updates on startup — restart the app to retry).';
        }

        if (msg.includes('http error 567')) {
            return 'The video CDN kept rejecting the download (HTTP 567, common on bilibili). Try again later, or lower Settings → Download → Chunk Size (e.g. 5M).';
        }

        if (msg.includes('conversion failed') || msg.includes('postprocessing')) {
            return 'Failed to convert the video into the selected format. Try MP4, or set Video → Conversion to "Re-encode (compatible)" in Settings.';
        }

        // Fall back to the first meaningful ERROR line from yt-dlp.
        const errorLine = rawMessage
            .split('\n')
            .map((l) => l.trim())
            .find((l) => l.startsWith('ERROR:'));
        if (errorLine) {
            return errorLine.replace(/^ERROR:\s*/, '').trim();
        }

        return rawMessage;
    }

    private getStrategyName(index: number): string {
        const names = [
            'No Cookies',
            'Safe Cookies',
            'Firefox User-Agent', 
            'Mobile User-Agent',
            'YouTube Specific',
            'Basic'
        ];
        return names[index] || 'Unknown';
    }

    private async executeDownload(
        id: string,
        args: string[],
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void
    ): Promise<DownloadResult> {
        return new Promise<DownloadResult>((resolve, reject) => {
            const proc = spawn(this.ytDlpPath, args, {
                env: {
                    ...process.env,
                    FFMPEG_PATH: this.ffmpegPath,
                    // Ensure UTF-8 encoding on Windows
                    PYTHONIOENCODING: 'utf-8',
                    LC_ALL: 'en_US.UTF-8'
                },
                stdio: ['ignore', 'pipe', 'pipe']
            });
            this.processes.set(id, proc);

                let stderr = '';
                let lastProgress: DownloadProgress = {
                    percent: 0,
                    downloadedBytes: 0,
                    totalBytes: 0,
                    speed: '0',
                    eta: 'Unknown',
                    filename: ''
                };

                proc.stdout.on('data', (data: Buffer) => {
                    const output = data.toString('utf8');
                    const progress = this.parseProgress(output);

                    if (progress) {
                        lastProgress = { ...lastProgress, ...progress };
                        progressCallback(lastProgress);
                    }
                });

                proc.stderr.on('data', (data: Buffer) => {
                    stderr += data.toString('utf8');
                });

                proc.on('close', (code: number) => {
                    this.processes.delete(id);
                    if (code === 0) {
                        resolve({
                            success: true,
                            filename: lastProgress.filename || 'Unknown',
                            outputPath: options.outputPath
                        });
                    } else {
                        reject(new Error(`Download failed with code ${code}: ${stderr}`));
                    }
                });

                proc.on('error', (error: Error) => {
                    this.processes.delete(id);
                    reject(error);
                });
            });
    }

    private buildArgumentsSafeCookies(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // Bot detection bypass with Chrome user agent
        args.push('--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        this.addHeaders(args);
        
        // Additional Chrome-like headers
        args.push('--add-header', 'Sec-Ch-Ua:"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"');
        args.push('--add-header', 'Sec-Ch-Ua-Mobile:?0');
        args.push('--add-header', 'Sec-Ch-Ua-Platform:"Windows"');
        
        this.addQualityAndFormat(args, options);
        this.addAdditionalOptionsWithoutCookies(args, options);
        args.push(url);
        
        return args;
    }

    private buildArgumentsBasic(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // Very basic approach - minimal options
        args.push('--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
        
        // Last resort: maximally permissive format selection with no ext
        // constraints so this strategy can always find *something* downloadable.
        if (options.audioOnly) {
            args.push('-f', 'ba/b');
        } else {
            args.push('-f', 'bv*+ba/b');
            if (options.videoFormat && options.videoFormat !== 'auto') {
                args.push('--merge-output-format', options.videoFormat);
            }
        }
        
        // Only essential additional options
        if (options.cookieFile) {
            args.push('--cookies', options.cookieFile);
        }
        this.addResilienceOptions(args, options);

        args.push(url);
        return args;
    }

    private parseProgress(output: string): Partial<DownloadProgress> | null {
        // Parse yt-dlp progress output
        const progressMatch = output.match(/\[download\]\s+(\d+\.?\d*)%\s+of\s+~?\s*(\d+\.?\d*\w+)\s+at\s+(\d+\.?\d*\w+\/s)\s+ETA\s+(\d+:\d+)/);

        if (progressMatch) {
            return {
                percent: parseFloat(progressMatch[1]),
                totalBytes: this.parseSize(progressMatch[2]),
                speed: progressMatch[3],
                eta: progressMatch[4]
            };
        }

        // Parse filename - handle Unicode characters properly
        const filenameMatch = output.match(/\[download\] Destination: (.+)/);
        if (filenameMatch) {
            const fullPath = filenameMatch[1].trim();
            // Normalize Unicode characters and extract basename
            const filename = path.basename(fullPath).normalize('NFC');
            return {
                filename: filename
            };
        }

        return null;
    }

    private parseSize(sizeStr: string): number {
        const match = sizeStr.match(/(\d+\.?\d*)\s*(\w+)/);
        if (!match) return 0;

        const value = parseFloat(match[1]);
        const unit = match[2].toUpperCase();

        const units: Record<string, number> = {
            'B': 1,
            'KB': 1024,
            'KIB': 1024,
            'MB': 1024 * 1024,
            'MIB': 1024 * 1024,
            'GB': 1024 * 1024 * 1024,
            'GIB': 1024 * 1024 * 1024
        };

        return value * (units[unit] || 1);
    }

    private buildArgumentsWithFirefox(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // Bot detection bypass with Firefox user agent
        args.push('--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/115.0');
        this.addHeaders(args);
        
        // Firefox-specific headers (but no browser cookies)
        args.push('--add-header', 'Sec-Fetch-Dest:document');
        args.push('--add-header', 'Sec-Fetch-Mode:navigate');
        args.push('--add-header', 'Sec-Fetch-Site:none');
        args.push('--add-header', 'Sec-Fetch-User:?1');
        
        this.addQualityAndFormat(args, options);
        this.addAdditionalOptionsWithoutCookies(args, options);
        args.push(url);
        
        return args;
    }

    private buildArgumentsWithoutCookies(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // Bot detection bypass without cookies - use different OS signature
        args.push('--user-agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        this.addHeaders(args);
        
        // Add some additional bypass options to avoid rate limiting
        args.push('--sleep-interval', '1');
        args.push('--max-sleep-interval', '3');
        
        // For YouTube, try to use a different approach
        if (url.includes('youtube.com') || url.includes('youtu.be')) {
            // Add some YouTube-specific headers
            args.push('--add-header', 'Sec-Ch-Ua:"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"');
            args.push('--add-header', 'Sec-Ch-Ua-Mobile:?0');
            args.push('--add-header', 'Sec-Ch-Ua-Platform:"Linux"');
            args.push('--add-header', 'Sec-Fetch-Dest:document');
            args.push('--add-header', 'Sec-Fetch-Mode:navigate');
            args.push('--add-header', 'Sec-Fetch-Site:none');
            args.push('--add-header', 'Sec-Fetch-User:?1');
        }
        
        this.addQualityAndFormat(args, options);
        this.addAdditionalOptionsWithoutCookies(args, options);
        args.push(url);
        
        return args;
    }

    private buildArgumentsWithAlternativeUA(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // Bot detection bypass with mobile user agent
        args.push('--user-agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1');
        
        // Mobile-specific headers
        args.push('--add-header', 'Accept-Language:en-US,en;q=0.9');
        args.push('--add-header', 'Accept:text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
        args.push('--add-header', 'Accept-Encoding:gzip, deflate, br');
        
        // Only try edge cookies if manual cookies aren't available
        if ((url.includes('youtube.com') || url.includes('youtu.be')) && !options.cookieFile) {
            // Don't use browser cookies to avoid permission issues
        }
        
        this.addQualityAndFormat(args, options);
        this.addAdditionalOptionsWithoutCookies(args, options);
        args.push(url);
        
        return args;
    }

    private buildArgumentsYouTubeSpecific(url: string, options: DownloadOptions): string[] {
        const args = this.buildArgumentsBase(url, options);
        
        // YouTube-specific bypass approach
        args.push('--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
        
        // Minimal headers for YouTube
        args.push('--add-header', 'Accept-Language:en-US,en;q=0.5');
        args.push('--add-header', 'Accept:text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
        
        // YouTube-specific options. Pass multiple player clients in a single
        // --extractor-args (repeating the flag for the same extractor would make
        // the last one override the first); offering several clients improves the
        // odds of getting downloadable (non-SABR) formats.
        if (url.includes('youtube.com') || url.includes('youtu.be')) {
            args.push('--extractor-args', 'youtube:player_client=default,android,ios;lang=en');
            args.push('--sleep-interval', '2');
            args.push('--max-sleep-interval', '5');
        }

        // Format selection with audio preservation
        if (options.audioOnly) {
            if (options.audioFormat === 'auto') {
                args.push('-f', 'ba/b');
            } else {
                args.push('-f', `ba[ext=${options.audioFormat}]/ba/b`);
                args.push('-x');
                args.push('--audio-format', options.audioFormat);
                args.push('--audio-quality', '0');
            }
        } else {
            if (options.videoFormat === 'auto') {
                args.push('-f', 'bv*+ba/b');
            } else if (options.videoFormat === 'mp4') {
                args.push('-f', 'bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b[ext=mp4]/b');
                args.push('--merge-output-format', 'mp4');
                args.push('--prefer-ffmpeg');
                args.push('--postprocessor-args', 'ffmpeg:-c:v copy -c:a aac -avoid_negative_ts make_zero -movflags +faststart');
            } else {
                args.push('-f', 'bv*+ba/b');
                args.push('--merge-output-format', options.videoFormat);
                args.push('--prefer-ffmpeg');
            }
        }
        
        // Only essential options
        if (options.cookieFile) {
            args.push('--cookies', options.cookieFile);
        }
        this.addResilienceOptions(args, options);

        args.push(url);
        return args;
    }

    private buildArgumentsBase(url: string, options: DownloadOptions): string[] {
        const args: string[] = [];

        // Basic options
        args.push('--no-playlist');
        args.push('--progress');
        args.push('--newline');
        // Remove --update to prevent cookie loading on startup
        
        // Unicode and encoding options for proper filename handling
        args.push('--encoding', 'UTF-8');
        
        // Explicitly disable browser cookie extraction to prevent permission issues
        args.push('--no-cookies-from-browser');
        
        // Output path and filename - improved template for better title extraction
        const outputTemplate = path.join(options.outputPath, '%(title).200B.%(ext)s');
        args.push('-o', outputTemplate);

        return args;
    }

    private addHeaders(args: string[]): void {
        args.push('--add-header', 'Accept-Language:en-US,en;q=0.9');
        args.push('--add-header', 'Accept:text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8');
        args.push('--add-header', 'Accept-Encoding:gzip, deflate, br');
        args.push('--add-header', 'DNT:1');
        args.push('--add-header', 'Connection:keep-alive');
        args.push('--add-header', 'Upgrade-Insecure-Requests:1');
    }

    private addQualityAndFormat(args: string[], options: DownloadOptions): void {
        // Quality and format
        if (options.audioOnly) {
            if (options.audioFormat === 'auto') {
                args.push('-f', 'bestaudio/best');
            } else {
                args.push('-f', `bestaudio[ext=${options.audioFormat}]/bestaudio/best`);
                args.push('-x'); // Extract audio
                args.push('--audio-format', options.audioFormat);
                args.push('--audio-quality', '0'); // Best quality
            }
        } else {
            const qualityMap: Record<string, string> = {
                'best': '',
                'high': '[height<=1080]',
                'medium': '[height<=720]',
                'low': '[height<=480]',
                'worst': 'worst'
            };

            const qualityFilter = qualityMap[options.quality] || '';

            if (options.videoFormat === 'auto') {
                args.push('-f', `bv*${qualityFilter}+ba/b${qualityFilter}/bv*+ba/b`);
            } else {
                // Improved format selection for specific video formats
                this.addVideoFormatSelection(args, options.videoFormat, qualityFilter, options.videoMux === 'reencode');
            }
        }
    }

    private addVideoFormatSelection(
        args: string[],
        videoFormat: string,
        qualityFilter: string,
        reencode = false
    ): void {
        // Permissive selectors: prefer the requested container, but always fall
        // back through any video+audio pair and finally any single format. Using
        // bv*/ba/b (not bestvideo/bestaudio/best) avoids "Requested format is not
        // available" when YouTube omits combined formats due to SABR streaming.
        const q = qualityFilter; // '' or e.g. '[height<=1080]'

        // For mp4/mov (ISO BMFF), copy mode muxes streams as-is (fast); re-encode
        // mode transcodes the video to H.264 so any source codec (AV1/HEVC/VP9)
        // muxes cleanly. Audio is always normalized to AAC.
        const isoArgs = (container: string) => {
            args.push('-f', `bv*[ext=mp4]${q}+ba[ext=m4a]/bv*${q}+ba/b${q}/bv*+ba/b`);
            args.push('--merge-output-format', container);
            args.push(
                '--postprocessor-args',
                reencode
                    ? `ffmpeg:-c:v libx264 -preset veryfast -crf 20 -c:a aac -avoid_negative_ts make_zero -movflags +faststart`
                    : `ffmpeg:-c:v copy -c:a aac -avoid_negative_ts make_zero -movflags +faststart`
            );
        };

        switch (videoFormat) {
            case 'mp4':
                isoArgs('mp4');
                break;

            case 'mov':
                isoArgs('mov');
                break;

            case 'webm':
                args.push('-f', `bv*[ext=webm]${q}+ba[ext=webm]/bv*${q}+ba/b${q}/bv*+ba/b`);
                args.push('--merge-output-format', 'webm');
                if (reencode) {
                    args.push('--postprocessor-args', 'ffmpeg:-c:v libvpx-vp9 -b:v 0 -crf 30 -c:a libopus');
                }
                break;

            default:
                args.push('-f', `bv*${q}+ba/b${q}/bv*+ba/b`);
                args.push('--merge-output-format', videoFormat);
                break;
        }

        args.push('--prefer-ffmpeg');
    }

    private addAdditionalOptions(args: string[], options: DownloadOptions): void {
        // Additional options
        if (options.proxy) {
            args.push('--proxy', options.proxy);
        }

        if (options.subtitles) {
            args.push('--write-subs');
            args.push('--sub-langs', options.subtitles);
        }

        if (options.thumbnail) {
            args.push('--write-thumbnail');
            if (options.embedThumbnail) {
                args.push('--embed-thumbnail');
            }
        }

        if (options.cookieFile) {
            args.push('--cookies', options.cookieFile);
        }

        if (options.username && options.password) {
            args.push('-u', options.username);
            args.push('-p', options.password);
        }

        // Performance options
        args.push('--concurrent-fragments', options.segments?.toString() || '4');
        args.push('--retries', options.retries?.toString() || '5');
        args.push('--buffer-size', options.bufferSize || '16K');
        this.addResilienceOptions(args, options);
    }

    /**
     * Options that help downloads survive flaky CDNs: split plain HTTP files
     * into ranged chunks (CDNs like bilibili's PCDN cut long connections with
     * HTTP 567) and back off between yt-dlp's internal retries.
     */
    private addResilienceOptions(args: string[], options: DownloadOptions): void {
        const chunkSize = options.chunkSize?.trim();
        if (chunkSize && /^\d+(\.\d+)?[KMG]?i?B?$/i.test(chunkSize)) {
            args.push('--http-chunk-size', chunkSize);
        }
        args.push('--retry-sleep', 'http:exp=1:20');
        args.push('--retry-sleep', 'fragment:exp=1:20');
    }

    private addAdditionalOptionsWithoutCookies(args: string[], options: DownloadOptions): void {
        // Additional options without cookie handling
        if (options.proxy) {
            args.push('--proxy', options.proxy);
        }

        if (options.subtitles) {
            args.push('--write-subs');
            args.push('--sub-langs', options.subtitles);
        }

        if (options.thumbnail) {
            args.push('--write-thumbnail');
            if (options.embedThumbnail) {
                args.push('--embed-thumbnail');
            }
        }

        // Only use manual cookies if provided, never try to extract from browser
        if (options.cookieFile) {
            args.push('--cookies', options.cookieFile);
        }

        if (options.username && options.password) {
            args.push('-u', options.username);
            args.push('-p', options.password);
        }

        // More conservative performance options
        args.push('--concurrent-fragments', Math.min(options.segments || 4, 2).toString());
        args.push('--retries', options.retries?.toString() || '3');
        args.push('--buffer-size', options.bufferSize || '8K');
        this.addResilienceOptions(args, options);
    }

    async downloadWithPowerMode(
        id: string,
        url: string,
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void
    ): Promise<DownloadResult> {
        progressCallback({
            percent: 0, downloadedBytes: 0, totalBytes: 0,
            speed: '0', eta: 'Scanning...', filename: 'Intercepting streams...'
        });

        // Prefer the auto-updated user copy of yt-dlp when available.
        this.ytDlpPath = await this.updater.getActivePath();
        this.cancelled.delete(id);

        const interceptor = new StreamInterceptor();

        try {
            await interceptor.openAndIntercept(url, (stream) => {
                if (stream.type === 'm3u8') {
                    console.warn('Power Mode: m3u8 captured', stream.url);
                }
            });

            const best = interceptor.getBestM3U8();
            if (!best) {
                throw new Error('No HLS stream found on this page');
            }

            const streamUrl = best.url;
            const streamReferer = best.referer;
            console.warn(`Power Mode: selected stream: ${streamUrl}`);

            const pageTitle = interceptor.getPageTitle();
            const safeTitle = this.sanitizeTitle(pageTitle);

            await fs.mkdir(options.outputPath, { recursive: true });

            // Use yt-dlp with the intercepted m3u8 URL + Referer header
            return await this.downloadStreamWithYtDlp(
                id,
                streamUrl,
                streamReferer,
                options,
                progressCallback,
                safeTitle
            );
        } finally {
            interceptor.destroy();
        }
    }

    private async downloadStreamWithYtDlp(
        id: string,
        streamUrl: string,
        referer: string,
        options: DownloadOptions,
        progressCallback: (progress: DownloadProgress) => void,
        title: string
    ): Promise<DownloadResult> {
        const args: string[] = [];

        args.push('--no-playlist');
        args.push('--progress');
        args.push('--newline');
        args.push('--encoding', 'UTF-8');

        // Output with the page title as filename
        const outputTemplate = path.join(options.outputPath, `${title}.%(ext)s`);
        args.push('-o', outputTemplate);

        // Referer header is critical for CDN access
        args.push('--referer', referer);

        // Extract origin from referer for Origin header
        try {
            const origin = new URL(referer).origin;
            args.push('--add-header', `Origin:${origin}`);
        } catch (_e) {
            // ignore invalid URL
        }

        // Format & quality selection
        if (options.audioOnly) {
            args.push('-f', 'bestaudio/best');
            if (options.audioFormat && options.audioFormat !== 'auto') {
                args.push('-x');
                args.push('--audio-format', options.audioFormat);
                args.push('--audio-quality', '0');
            }
        } else {
            const qualityMap: Record<string, string> = {
                'best': 'bestvideo+bestaudio/best',
                'high': 'bestvideo[height<=1080]+bestaudio/best[height<=1080]/best',
                'medium': 'bestvideo[height<=720]+bestaudio/best[height<=720]/best',
                'low': 'bestvideo[height<=480]+bestaudio/best[height<=480]/best',
                'worst': 'worstvideo+worstaudio/worst',
            };
            args.push('-f', qualityMap[options.quality] || qualityMap['best']);

            const format = options.videoFormat && options.videoFormat !== 'auto'
                ? options.videoFormat : 'mp4';
            args.push('--merge-output-format', format);
        }

        // FFmpeg location
        args.push('--ffmpeg-location', this.ffmpegPath);

        // Performance
        args.push('--concurrent-fragments', (options.segments || 4).toString());
        args.push('--retries', (options.retries || 5).toString());
        this.addResilienceOptions(args, options);

        args.push(streamUrl);

        return this.executeWithTransientRetry(id, args, options, progressCallback);
    }

    private sanitizeTitle(raw: string): string {
        if (!raw) return `download_${Date.now()}`;

        let title = raw;

        // Remove common site suffixes
        const suffixPatterns = [
            /\s*[-|]\s*(Free|Watch|Online|Download|Stream|HD|Full).*$/i,
            /\s*[-|]\s*[A-Za-z0-9]+\.(com|net|org|se|io|tv)\s*$/i,
            /\s*[-|–—]\s*[^-|–—]{0,30}$/,
        ];
        for (const pattern of suffixPatterns) {
            const cleaned = title.replace(pattern, '');
            if (cleaned.length > 5) {
                title = cleaned;
                break;
            }
        }

        // Remove illegal filesystem chars
        // eslint-disable-next-line no-control-regex
        title = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
        // Collapse whitespace
        title = title.replace(/\s+/g, ' ').trim();
        // Truncate
        title = title.substring(0, 200);

        return title || `download_${Date.now()}`;
    }

    cancel(id: string): void {
        this.cancelled.add(id);
        const proc = this.processes.get(id);
        if (proc) {
            proc.kill('SIGTERM');
            this.processes.delete(id);
        }
    }

    cancelAll(): void {
        for (const [id, proc] of this.processes) {
            this.cancelled.add(id);
            proc.kill('SIGTERM');
        }
        this.processes.clear();
    }

    async checkDependencies(): Promise<{ ytdlp: boolean; ffmpeg: boolean }> {
        try {
            await fs.access(this.ytDlpPath);
            await fs.access(this.ffmpegPath);
            return { ytdlp: true, ffmpeg: true };
        } catch {
            return { ytdlp: false, ffmpeg: false };
        }
    }
}