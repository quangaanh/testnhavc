const { BasePlugin } = require("ziplayer");
const ytdl = require("@distube/ytdl-core");
const ytsr = require("@distube/ytsr");

const YT_URL_RE = /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i;

class YouTubeDistubePlugin extends BasePlugin {
        constructor(opts = {}) {
                super();
                this.name = "youtube-distube";
                this.version = "1.0.0";
                this.priority = 100;
                this.agent = opts.agent || null;
                this.ytdlOptions = {
                        quality: "highestaudio",
                        filter: "audioonly",
                        highWaterMark: 1 << 25,
                        ...(opts.ytdlOptions || {}),
                };
        }

        canHandle(query) {
                const q = (query || "").trim();
                if (!q) return false;
                if (YT_URL_RE.test(q)) return true;
                if (/^(https?:)?\/\//i.test(q)) return false;
                return true;
        }

        validate(url) {
                return YT_URL_RE.test(url) && ytdl.validateURL(url);
        }

        _videoToTrack(info, requestedBy) {
                const v = info.videoDetails || info;
                const thumbs = v.thumbnails || [];
                return {
                        id: v.videoId || v.id,
                        title: v.title,
                        url: v.video_url || v.url || `https://www.youtube.com/watch?v=${v.videoId || v.id}`,
                        duration: (parseInt(v.lengthSeconds || v.duration || 0, 10) || 0) * 1000,
                        thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : undefined,
                        requestedBy,
                        source: "youtube",
                        author: v.author?.name || v.ownerChannelName || v.uploader,
                };
        }

        async search(query, requestedBy) {
                const q = (query || "").trim();
                if (ytdl.validateURL(q)) {
                        const info = await ytdl.getBasicInfo(q, { agent: this.agent || undefined });
                        return { tracks: [this._videoToTrack(info, requestedBy)] };
                }
                const res = await ytsr(q, { limit: 10, safeSearch: false });
                const items = (res.items || []).filter(it => it.type === "video" && !it.isLive);
                if (!items.length) return { tracks: [] };
                const tracks = items.map(it => ({
                        id: it.id,
                        title: it.name,
                        url: it.url,
                        duration: (it.duration ? this._parseDur(it.duration) : 0) * 1000,
                        thumbnail: it.thumbnail,
                        requestedBy,
                        source: "youtube",
                        author: it.author?.name,
                }));
                return { tracks };
        }

        _parseDur(s) {
                const parts = s.split(":").map(Number);
                if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
                if (parts.length === 2) return parts[0] * 60 + parts[1];
                return parts[0] || 0;
        }

        async getStream(track) {
                const stream = ytdl(track.url, {
                        ...this.ytdlOptions,
                        agent: this.agent || undefined,
                });
                return { stream, type: "arbitrary" };
        }

        async getRelatedTracks(track, opts = {}) {
                try {
                        const info = await ytdl.getInfo(track.url, { agent: this.agent || undefined });
                        const related = (info.related_videos || []).slice(0, opts.limit || 5);
                        return related.filter(r => r.id).map(r => ({
                                id: r.id,
                                title: r.title,
                                url: `https://www.youtube.com/watch?v=${r.id}`,
                                duration: (r.length_seconds || 0) * 1000,
                                thumbnail: r.thumbnails?.[r.thumbnails.length - 1]?.url,
                                requestedBy: track.requestedBy,
                                source: "youtube",
                                author: typeof r.author === "string" ? r.author : r.author?.name,
                        }));
                } catch { return []; }
        }
}

module.exports = { YouTubeDistubePlugin };
