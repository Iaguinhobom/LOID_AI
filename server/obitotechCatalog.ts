export interface ObitoTechParamSpec {
  n: string;
  t: string;
  r: boolean;
  d: string;
  e?: string[];
  h: string;
}

export interface ObitoTechEndpointSpec {
  cat: string;
  name: string;
  path: string;
  method: string;
  desc: string;
  params: ObitoTechParamSpec[];
}

export const OBITOTECH_CATALOG_ITEMS: ObitoTechEndpointSpec[] = [
  {
    "cat": "downloader",
    "name": "MediaFire",
    "path": "/downloader/mediafire",
    "method": "GET",
    "desc": "JSON returns the filename and direct download URL; add download=1 to stream the file as an attachment.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "mediafire link"
      },
      {
        "n": "download",
        "t": "string",
        "r": true,
        "d": "",
        "h": "1 to stream the file as an attachment (optional)"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "TikTok",
    "path": "/downloader/tiktok",
    "method": "GET",
    "desc": "Download TikTok video without watermark.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://vt.tiktok.com/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "TikTok Audio",
    "path": "/downloader/tiktokaudio",
    "method": "GET",
    "desc": "Extract the audio track from a TikTok video.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://vt.tiktok.com/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Instagram",
    "path": "/downloader/instagram",
    "method": "GET",
    "desc": "Download Instagram reels, photos and videos.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://www.instagram.com/reel/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Facebook",
    "path": "/downloader/facebook",
    "method": "GET",
    "desc": "Download Facebook videos in HD via SnapSave.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://www.facebook.com/share/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Facebook V2",
    "path": "/downloader/facebookv2",
    "method": "GET",
    "desc": "Alternate Facebook downloader (SnapSave + getmyfb fallback).",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://www.facebook.com/share/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube MP3",
    "path": "/downloader/ytmp3",
    "method": "GET",
    "desc": "Attempts MP3 conversion; if a free converter is unavailable, returns a direct audio stream and reports its actual format (for example WebM).",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://youtu.be/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube MP4",
    "path": "/downloader/ytmp4",
    "method": "GET",
    "desc": "Download YouTube videos as MP4.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://youtu.be/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Audio",
    "path": "/downloader/yta",
    "method": "GET",
    "desc": "Resolve a downloadable audio stream; use the response format field to determine its actual format.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://youtu.be/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Stream",
    "path": "/downloader/ytastream",
    "method": "GET",
    "desc": "Resolve a direct YouTube audio stream URL; response includes its actual format.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://youtu.be/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Play",
    "path": "/downloader/ytplay",
    "method": "GET",
    "desc": "Resolve YouTube audio by query or URL; returns a direct audio URL and actual source format.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song title or YouTube URL"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Play V2",
    "path": "/downloader/ytplayv2",
    "method": "GET",
    "desc": "Search and resolve YouTube audio; response includes the actual source format.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song title"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Video",
    "path": "/downloader/ytv",
    "method": "GET",
    "desc": "YouTube video download with quality selector.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://youtu.be/..."
      },
      {
        "n": "quality",
        "t": "string",
        "r": false,
        "d": "360",
        "h": ""
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Play Video",
    "path": "/downloader/video",
    "method": "GET",
    "desc": "Download MP4 by title with q or by direct video URL with url.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": false,
        "d": "",
        "h": "video title or YouTube URL (use q or url)"
      },
      {
        "n": "url",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional direct YouTube URL; alternatively use q"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Audio Stream (ID)",
    "path": "/stream/audio/:id",
    "method": "GET",
    "desc": "Range-aware proxied audio stream. The explorer is prefilled with a valid public test video ID.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "11-character YouTube ID; test ID: dQw4w9WgXcQ"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Video Stream (ID)",
    "path": "/stream/video/:id",
    "method": "GET",
    "desc": "Range-aware proxied video stream. The explorer is prefilled with a valid public test video ID.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "11-character YouTube ID; test ID: dQw4w9WgXcQ"
      },
      {
        "n": "quality",
        "t": "string",
        "r": false,
        "d": "360",
        "e": [
          "360",
          "720",
          "1080"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Audio Download (ID)",
    "path": "/download/audio/:id",
    "method": "GET",
    "desc": "Download YouTube audio as MP3 or M4A. The explorer is prefilled with a valid public test video ID.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "11-character YouTube ID; test ID: dQw4w9WgXcQ"
      },
      {
        "n": "format",
        "t": "string",
        "r": false,
        "d": "mp3",
        "e": [
          "mp3",
          "m4a"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Video Download (ID)",
    "path": "/download/video/:id",
    "method": "GET",
    "desc": "Download YouTube video as MP4. The explorer is prefilled with a valid public test video ID.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "11-character YouTube ID; test ID: dQw4w9WgXcQ"
      },
      {
        "n": "quality",
        "t": "string",
        "r": false,
        "d": "720",
        "e": [
          "360",
          "720",
          "1080"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "YouTube Playlist Audio ZIP",
    "path": "/download/playlist/:id",
    "method": "GET",
    "desc": "Download up to 50 public playlist videos as audio files in a streamed ZIP. The playlist ID field accepts either an ID or a full playlist URL.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI",
        "h": "public YouTube playlist ID or https://www.youtube.com/playlist?list=...; test ID: RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI"
      },
      {
        "n": "format",
        "t": "string",
        "r": false,
        "d": "mp3",
        "e": [
          "mp3",
          "m4a"
        ],
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube API Health",
    "path": "/api/health",
    "method": "GET",
    "desc": "Health check with service uptime.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube General Search",
    "path": "/api/search",
    "method": "GET",
    "desc": "Search public YouTube videos, channels, or playlists.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "search query"
      },
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "video",
        "e": [
          "video",
          "channel",
          "playlist"
        ],
        "h": ""
      },
      {
        "n": "tab",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional filter chip"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Suggestions",
    "path": "/api/suggestions",
    "method": "GET",
    "desc": "Return YouTube autocomplete suggestions.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "partial search text"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Home",
    "path": "/api/home",
    "method": "GET",
    "desc": "Return public YouTube home shelves when available.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Video Details",
    "path": "/api/video/:id",
    "method": "GET",
    "desc": "Return public video metadata, player status, formats, and caption availability.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "YouTube video ID or URL"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Channel Details",
    "path": "/api/channel/:id",
    "method": "GET",
    "desc": "Return public channel metadata and videos.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "UCecnyZYofHiBVDJpx1XNYOQ",
        "h": "UC channel ID, @handle, or channel URL; test ID: UCecnyZYofHiBVDJpx1XNYOQ"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Playlist Details",
    "path": "/api/playlist/:id",
    "method": "GET",
    "desc": "Return up to 100 public playlist videos.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI",
        "h": "public playlist ID or YouTube playlist URL; test ID: RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "100",
        "h": "1-100"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Up Next",
    "path": "/api/next",
    "method": "GET",
    "desc": "Return the public up-next queue for a video.",
    "params": [
      {
        "n": "videoId",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "YouTube video ID"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Captions",
    "path": "/api/captions",
    "method": "GET",
    "desc": "Return public caption segments and language metadata.",
    "params": [
      {
        "n": "videoId",
        "t": "string",
        "r": false,
        "d": "dQw4w9WgXcQ",
        "h": "YouTube video ID"
      },
      {
        "n": "lang",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional language code"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Spotify Track Info",
    "path": "/downloader/spotify",
    "method": "GET",
    "desc": "Return official Spotify track metadata and the official streaming URL; no full-track download is attempted.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://open.spotify.com/track/..."
      },
      {
        "n": "market",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional ISO country code, e.g. US"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Spotify Search Resolver",
    "path": "/downloader/spotifyv2",
    "method": "GET",
    "desc": "Find a track and return playback metadata.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song name"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Spotify Play",
    "path": "/spotify/play",
    "method": "GET",
    "desc": "Return track metadata and a playback URL.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": false,
        "d": "",
        "h": "song title; use q or url"
      },
      {
        "n": "url",
        "t": "string",
        "r": false,
        "d": "",
        "h": "Spotify track URL; use url or q"
      },
      {
        "n": "provider",
        "t": "string",
        "r": false,
        "d": "auto",
        "e": [
          "auto",
          "spotify",
          "deezer",
          "web"
        ],
        "h": "provider selection"
      },
      {
        "n": "market",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional ISO country code"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Spotify Download Status",
    "path": "/spotify/download",
    "method": "GET",
    "desc": "Return track metadata and download status.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": false,
        "d": "",
        "h": "song title; use q or url"
      },
      {
        "n": "url",
        "t": "string",
        "r": false,
        "d": "",
        "h": "Spotify track URL; use url or q"
      },
      {
        "n": "provider",
        "t": "string",
        "r": false,
        "d": "auto",
        "e": [
          "auto",
          "spotify",
          "deezer",
          "web"
        ],
        "h": "provider selection"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "SoundCloud",
    "path": "/downloader/soundcloud",
    "method": "GET",
    "desc": "Search or resolve SoundCloud tracks — returns artwork, duration, and a direct playable stream URL (no API key).",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song name or soundcloud.com URL"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "GitHub Repo",
    "path": "/downloader/github",
    "method": "GET",
    "desc": "Get ZIP/TAR archive links for any GitHub repository.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://github.com/user/repo"
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Pinterest",
    "path": "/downloader/pinterest",
    "method": "GET",
    "desc": "Download Pinterest images and videos.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://pinterest.com/pin/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Google Drive",
    "path": "/downloader/gdrive",
    "method": "GET",
    "desc": "Generate direct download links for Google Drive files.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://drive.google.com/file/d/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "Twitter / X",
    "path": "/downloader/twitter",
    "method": "GET",
    "desc": "Download Twitter/X videos and media.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://x.com/user/status/..."
      }
    ]
  },
  {
    "cat": "downloader",
    "name": "NPM Package",
    "path": "/downloader/npm",
    "method": "GET",
    "desc": "Search npm registry packages.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "package name"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Bing Image",
    "path": "/search/bingimage",
    "method": "GET",
    "desc": "Search images on Bing with a bounded result count.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Google Play",
    "path": "/search/playstore",
    "method": "GET",
    "desc": "Search apps on Google Play.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-20"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Lyrics",
    "path": "/search/lyrics",
    "method": "GET",
    "desc": "Search song lyrics with full content via Genius.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song title"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Token",
    "path": "/search/spotiftoken",
    "method": "GET",
    "desc": "Get a fresh Spotify Web Player Bearer token (free, no login). Use it with the public Spotify API.",
    "params": []
  },
  {
    "cat": "search",
    "name": "Google Image",
    "path": "/search/gimage",
    "method": "GET",
    "desc": "Search images with a Google-image provider and Bing fallback.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Wallpaper",
    "path": "/search/wallpaper",
    "method": "GET",
    "desc": "Search SFW wallpapers by relevance; results use Wallhaven with checked fallbacks.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "page",
        "t": "string",
        "r": false,
        "d": "1",
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-24"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Track Search",
    "path": "/search/spotify",
    "method": "GET",
    "desc": "Search Spotify tracks.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song/artist"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": "1-50"
      },
      {
        "n": "provider",
        "t": "string",
        "r": false,
        "d": "auto",
        "e": [
          "auto",
          "spotify",
          "deezer",
          "web"
        ],
        "h": "provider selection"
      },
      {
        "n": "market",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional two-letter market, e.g. US"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Artist Search",
    "path": "/search/spotifyartist",
    "method": "GET",
    "desc": "Search Spotify artists.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "artist name"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "5",
        "h": "1-50"
      },
      {
        "n": "provider",
        "t": "string",
        "r": false,
        "d": "auto",
        "e": [
          "auto",
          "spotify",
          "deezer",
          "web"
        ],
        "h": "provider selection"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Info",
    "path": "/search/spotifyinfo",
    "method": "GET",
    "desc": "Get official Spotify track metadata when configured, or oEmbed metadata as fallback.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://open.spotify.com/track/..."
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Home",
    "path": "/spotify/home",
    "method": "GET",
    "desc": "Browse Spotify featured playlists, categories, and popular tracks from the official catalog.",
    "params": [
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": "1-50"
      },
      {
        "n": "market",
        "t": "string",
        "r": false,
        "d": "",
        "h": "optional two-letter ISO country code"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Play Search Alias",
    "path": "/search/spotifyplay",
    "method": "GET",
    "desc": "Compatibility alias for Spotify playback metadata.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": false,
        "d": "",
        "h": "song title; use q or url"
      },
      {
        "n": "url",
        "t": "string",
        "r": false,
        "d": "",
        "h": "Spotify track URL; use url or q"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Track",
    "path": "/search/spotifytrack/:id",
    "method": "GET",
    "desc": "Get full public Spotify track metadata from embed/catalog data.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "4PTG3Z6ehGkBFwjybzWkR8",
        "h": "22-character Spotify track ID; test ID: 4PTG3Z6ehGkBFwjybzWkR8"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Album",
    "path": "/search/spotifyalbum/:id",
    "method": "GET",
    "desc": "Get album metadata and track listing from public Spotify catalog data.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "4m2880jivSbbyEGAKfITCa",
        "h": "22-character Spotify album ID; test ID: 4m2880jivSbbyEGAKfITCa"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Artist",
    "path": "/search/spotifyartistinfo/:id",
    "method": "GET",
    "desc": "Get public Spotify artist metadata without developer credentials.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "0du5cEVh5yTK9QJze8zA0C",
        "h": "22-character Spotify artist ID; test ID: 0du5cEVh5yTK9QJze8zA0C"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Artist Tracks",
    "path": "/search/spotifyartisttracks/:id",
    "method": "GET",
    "desc": "Get public Spotify artist track results.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "0du5cEVh5yTK9QJze8zA0C",
        "h": "22-character Spotify artist ID; test ID: 0du5cEVh5yTK9QJze8zA0C"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Artist Albums",
    "path": "/search/spotifyartistalbums/:id",
    "method": "GET",
    "desc": "Get public Spotify artist album results.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "0du5cEVh5yTK9QJze8zA0C",
        "h": "22-character Spotify artist ID; test ID: 0du5cEVh5yTK9QJze8zA0C"
      },
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "all",
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": ""
      },
      {
        "n": "offset",
        "t": "string",
        "r": true,
        "d": "",
        "h": "optional offset; omit for the first page"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Playlist",
    "path": "/search/spotifyplaylist/:id",
    "method": "GET",
    "desc": "Get public Spotify playlist metadata and tracks.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "37i9dQZF1DXcBWIGoYBM5M",
        "h": "22-character Spotify playlist ID; test ID: 37i9dQZF1DXcBWIGoYBM5M"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Spotify Public Token",
    "path": "/search/spotifypublictoken",
    "method": "GET",
    "desc": "Get a Spotify catalog token.",
    "params": []
  },
  {
    "cat": "search",
    "name": "Sticker",
    "path": "/search/sticker",
    "method": "GET",
    "desc": "Search Tenor GIF stickers with a bounded result count.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Search",
    "path": "/youtube/music/search",
    "method": "GET",
    "desc": "Search the public YouTube Music catalogue and return real song, video, artist, album or playlist metadata.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song, artist, album or playlist"
      },
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "all",
        "e": [
          "all",
          "songs",
          "videos",
          "artists",
          "albums",
          "playlists"
        ],
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "20",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Suggestions",
    "path": "/youtube/music/suggestions",
    "method": "GET",
    "desc": "Return autocomplete suggestions from YouTube Music.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "partial search text"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Home",
    "path": "/youtube/music/home",
    "method": "GET",
    "desc": "Return the public YouTube Music home shelves with real playlist and catalogue metadata.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Explore",
    "path": "/youtube/music/explore",
    "method": "GET",
    "desc": "Return the public YouTube Music Explore hub and trending shelves.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Charts",
    "path": "/youtube/music/charts",
    "method": "GET",
    "desc": "Return current public music video charts and top artists.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Music New Releases",
    "path": "/youtube/music/new-releases",
    "method": "GET",
    "desc": "Return current public albums, singles and release shelves.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Moods",
    "path": "/youtube/music/moods",
    "method": "GET",
    "desc": "List public YouTube Music moods and genres.",
    "params": []
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Mood",
    "path": "/youtube/music/moods/:id",
    "method": "GET",
    "desc": "Return playlists and shelves for one public mood or genre.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "chill",
        "h": "mood identifier; test ID: chill"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Song",
    "path": "/youtube/music/song/:id",
    "method": "GET",
    "desc": "Get public song metadata and playability details when available; no fabricated stream URLs.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "xukbqwRuN5w",
        "h": "YouTube Music video ID; test ID: xukbqwRuN5w"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Artist",
    "path": "/youtube/music/artist/:id",
    "method": "GET",
    "desc": "Get a public artist page and catalogue metadata.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "UCecnyZYofHiBVDJpx1XNYOQ",
        "h": "YouTube Music artist ID; test ID: UCecnyZYofHiBVDJpx1XNYOQ"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Album",
    "path": "/youtube/music/album/:id",
    "method": "GET",
    "desc": "Get an album page and track listing.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "MPREb_kg3qpcMo2vB",
        "h": "YouTube Music album ID; test ID: MPREb_kg3qpcMo2vB"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Playlist",
    "path": "/youtube/music/playlist/:id",
    "method": "GET",
    "desc": "Get a public playlist and its tracks.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI",
        "h": "YouTube Music playlist ID; test ID: RDCLAK5uy_lMzHW51iFg1Kx0d_2EHpzbOgCrwtu8cgI"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Queue",
    "path": "/youtube/music/next/:id",
    "method": "GET",
    "desc": "Return the public Up Next queue for a song.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "xukbqwRuN5w",
        "h": "YouTube Music video ID; test ID: xukbqwRuN5w"
      }
    ]
  },
  {
    "cat": "youtube",
    "name": "YouTube Music Lyrics",
    "path": "/youtube/music/lyrics/:id",
    "method": "GET",
    "desc": "Return lyrics when they are publicly available for the song.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": false,
        "d": "xukbqwRuN5w",
        "h": "YouTube Music video ID; test ID: xukbqwRuN5w"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "QR Code",
    "path": "/tools/qrcode",
    "method": "GET",
    "desc": "Generate a QR code image from any text/URL.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "text to encode"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "Proxy List",
    "path": "/tools/proxies",
    "method": "GET",
    "desc": "Get a fresh list of live free public proxies.",
    "params": [
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "http",
        "e": [
          "http",
          "socks4",
          "socks5"
        ],
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "10",
        "h": ""
      }
    ]
  },
  {
    "cat": "information",
    "name": "Weather",
    "path": "/tools/weather",
    "method": "GET",
    "desc": "Current weather forecast for any city.",
    "params": [
      {
        "n": "city",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Jakarta"
      }
    ]
  },
  {
    "cat": "information",
    "name": "Dictionary",
    "path": "/tools/dictionary",
    "method": "GET",
    "desc": "Word definitions, phonetics and examples.",
    "params": [
      {
        "n": "word",
        "t": "string",
        "r": true,
        "d": "",
        "h": "word"
      }
    ]
  },
  {
    "cat": "textpro",
    "name": "Text to Image",
    "path": "/tools/ttp",
    "method": "GET",
    "desc": "Convert text into a styled image with color picker.",
    "params": [
      {
        "n": "text",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Your text"
      },
      {
        "n": "color",
        "t": "string",
        "r": false,
        "d": "30F4EF",
        "h": ""
      }
    ]
  },
  {
    "cat": "ephoto",
    "name": "Ephoto 360",
    "path": "/tools/ephoto",
    "method": "GET",
    "desc": "With no parameters, list all effects and categories. Add effect and text to generate an image; the response is JSON with an image_url.",
    "params": [
      {
        "n": "effect",
        "t": "string",
        "r": true,
        "d": "",
        "h": "glitchtext"
      },
      {
        "n": "text",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Your text"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "AI Imagine",
    "path": "/ai/imagine",
    "method": "GET",
    "desc": "Generate AI image from text prompt (Pollinations).",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Duck.ai GPT",
    "path": "/ai/gpt",
    "method": "GET",
    "desc": "Duck.ai gpt-5.4-mini chat with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Duck.ai Reasoning",
    "path": "/ai/o3",
    "method": "GET",
    "desc": "Duck.ai gpt-6-luna chat with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Pollinations Chat",
    "path": "/ai/openai",
    "method": "GET",
    "desc": "Direct Pollinations chat using exactly the selected available Pollinations model.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "openai",
        "e": [
          "openai",
          "llama",
          "mistral",
          "qwen-coder"
        ],
        "h": ""
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Groq Chat (GPT-OSS 20B default)",
    "path": "/ai/groq",
    "method": "GET",
    "desc": "Groq chat with an explicit Pollinations fallback if Groq is unavailable; audio and safety models use dedicated routes.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "openai/gpt-oss-20b",
        "e": [
          "openai/gpt-oss-20b",
          "openai/gpt-oss-120b",
          "qwen/qwen3.8-27b"
        ],
        "h": ""
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Groq GPT-OSS 120B",
    "path": "/ai/groq/gpt-oss-120b",
    "method": "GET",
    "desc": "Groq chat and reasoning using the dedicated openai/gpt-oss-120b model.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Groq Qwen 3.8 27B",
    "path": "/ai/qwen",
    "method": "GET",
    "desc": "Groq chat using qwen/qwen3.8-27b.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Groq Prompt Guard",
    "path": "/ai/prompt-guard",
    "method": "GET",
    "desc": "Classify prompt-injection and jailbreak risk with Meta Llama Prompt Guard 2 22M. Advisory signal only; not a general content moderator.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Text to check for prompt injection or jailbreak attempts"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Groq Model Catalog",
    "path": "/ai/models",
    "method": "GET",
    "desc": "List the Groq model IDs, tasks, dedicated routes, and availability supported by this API.",
    "params": []
  },
  {
    "cat": "ai",
    "name": "Compound Chat (compatibility)",
    "path": "/ai/compound",
    "method": "GET",
    "desc": "Compatibility route served directly by Groq GPT-OSS 120B because the original Groq Compound system was retired.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      }
    ]
  },
  {
    "cat": "ai",
    "name": "AI Chat",
    "path": "/ai/chat",
    "method": "GET",
    "desc": "Unified AI chat with model selector.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "model",
        "t": "string",
        "r": true,
        "d": "",
        "h": "model name"
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Duck.ai Models",
    "path": "/ai/duck/models",
    "method": "GET",
    "desc": "List Duck.ai models supported by the direct provider routes.",
    "params": []
  },
  {
    "cat": "ai",
    "name": "Duck.ai Chat",
    "path": "/ai/duck",
    "method": "GET",
    "desc": "Duck.ai chat using the selected model, with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "claude-haiku-5-5",
        "h": "model ID from /ai/duck/models"
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Strict Duck.ai Chat Completions",
    "path": "/v1/duck/chat/completions",
    "method": "POST",
    "desc": "OpenAI-compatible Duck.ai endpoint with no Pollinations fallback; unsupported models return an error.",
    "params": [
      {
        "n": "body",
        "t": "string",
        "r": true,
        "d": "",
        "h": "JSON body with model and messages"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Claude (Duck.ai)",
    "path": "/ai/claude",
    "method": "GET",
    "desc": "Duck.ai claude-haiku-5-5 chat with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Llama (Duck.ai)",
    "path": "/ai/llama",
    "method": "GET",
    "desc": "Duck.ai tinfoil/gpt-oss-120b chat with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Mixtral (Duck.ai)",
    "path": "/ai/mixtral",
    "method": "GET",
    "desc": "Duck.ai mistral-small-2603 chat with an explicit Pollinations fallback if Duck.ai is unavailable.",
    "params": [
      {
        "n": "prompt",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Ask anything..."
      },
      {
        "n": "system",
        "t": "string",
        "r": true,
        "d": "",
        "h": "(optional) system prompt"
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Whisper Transcribe (URL)",
    "path": "/ai/whisper",
    "method": "GET",
    "desc": "Transcribe audio from URL with Groq Whisper Large v3 Turbo or Large v3.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "https://...audio.mp3"
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "whisper-large-v3-turbo",
        "e": [
          "whisper-large-v3-turbo",
          "whisper-large-v3"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "ai",
    "name": "Whisper Transcribe (Upload)",
    "path": "/ai/whisper",
    "method": "POST",
    "desc": "Upload an audio file and select either supported Groq Whisper model.",
    "params": [
      {
        "n": "audio",
        "t": "file",
        "r": true,
        "d": "",
        "h": "multipart file"
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "whisper-large-v3-turbo",
        "e": [
          "whisper-large-v3-turbo",
          "whisper-large-v3"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "voice",
    "name": "Text to Speech",
    "path": "/ai/tts",
    "method": "GET",
    "desc": "Text-to-speech using exactly the selected Groq Orpheus model; requires GROQ_API_KEY.",
    "params": [
      {
        "n": "text",
        "t": "string",
        "r": true,
        "d": "",
        "h": "Text to speak..."
      },
      {
        "n": "voice",
        "t": "string",
        "r": false,
        "d": "autumn",
        "e": [
          "autumn",
          "diana",
          "hannah",
          "austin",
          "daniel",
          "troy"
        ],
        "h": ""
      },
      {
        "n": "model",
        "t": "string",
        "r": false,
        "d": "canopylabs/orpheus-v1-english",
        "h": ""
      }
    ]
  },
  {
    "cat": "voice",
    "name": "TTS Voices",
    "path": "/ai/tts/voices",
    "method": "GET",
    "desc": "List all available TTS voices.",
    "params": []
  },
  {
    "cat": "anime",
    "name": "Random Anime",
    "path": "/anime/random",
    "method": "GET",
    "desc": "Random anime-style image by category (nekos API).",
    "params": [
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "fox_girl",
        "e": [
          "woof",
          "8ball",
          "goose",
          "gecg",
          "feed",
          "avatar",
          "fox_girl",
          "lizard",
          "spank",
          "meow",
          "tickle"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "anime",
    "name": "Waifu",
    "path": "/anime/waifu",
    "method": "GET",
    "desc": "Random waifu image (waifu.pics).",
    "params": []
  },
  {
    "cat": "anime",
    "name": "Neko",
    "path": "/anime/neko",
    "method": "GET",
    "desc": "Random neko image.",
    "params": []
  },
  {
    "cat": "anime",
    "name": "Waifu Mix",
    "path": "/anime/waifu/mix",
    "method": "GET",
    "desc": "Random waifu interaction image by action type.",
    "params": [
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "cry",
        "e": [
          "cry",
          "hug",
          "pat",
          "kiss",
          "slap",
          "blush",
          "smug",
          "cuddle",
          "poke",
          "dance",
          "wave",
          "smile",
          "wink",
          "bite",
          "nom",
          "yeet",
          "glomp",
          "happy",
          "highfive"
        ],
        "h": ""
      }
    ]
  },
  {
    "cat": "anime",
    "name": "Anime Wallpapers",
    "path": "/anime/wallpapers",
    "method": "GET",
    "desc": "Search HD anime wallpapers.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      }
    ]
  },
  {
    "cat": "fun",
    "name": "Truth",
    "path": "/fun/truth",
    "method": "GET",
    "desc": "Random truth question for Truth or Dare.",
    "params": [
      {
        "n": "lang",
        "t": "string",
        "r": false,
        "d": "en",
        "h": ""
      }
    ]
  },
  {
    "cat": "fun",
    "name": "Dare",
    "path": "/fun/dare",
    "method": "GET",
    "desc": "Random dare challenge for Truth or Dare.",
    "params": [
      {
        "n": "lang",
        "t": "string",
        "r": false,
        "d": "en",
        "h": ""
      }
    ]
  },
  {
    "cat": "fun",
    "name": "Would You Rather",
    "path": "/fun/wyr",
    "method": "GET",
    "desc": "Random 'Would You Rather' dilemma.",
    "params": []
  },
  {
    "cat": "religion",
    "name": "Bible Verse",
    "path": "/religion/bible",
    "method": "GET",
    "desc": "Random Bible verse, or a specific reference.",
    "params": [
      {
        "n": "ref",
        "t": "string",
        "r": false,
        "d": "random",
        "h": "e.g. john 3:16"
      }
    ]
  },
  {
    "cat": "religion",
    "name": "Quran Ayah",
    "path": "/religion/quran",
    "method": "GET",
    "desc": "Random Quran ayah (English, Muhammad Asad), or specific surah:ayah or full surah.",
    "params": [
      {
        "n": "ref",
        "t": "string",
        "r": false,
        "d": "random",
        "h": "e.g. 18:65 or surah name"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Shazam",
    "path": "/search/shazam",
    "method": "GET",
    "desc": "Search tracks or artists by text query. This endpoint does not identify songs from audio or video.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "song name or artist"
      },
      {
        "n": "type",
        "t": "string",
        "r": false,
        "d": "track",
        "e": [
          "track",
          "artist"
        ],
        "h": ""
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "6",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Wikipedia",
    "path": "/search/wikipedia",
    "method": "GET",
    "desc": "Search Wikipedia articles with bounded results and English fallback.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "keyword"
      },
      {
        "n": "lang",
        "t": "string",
        "r": false,
        "d": "en",
        "h": "Wikipedia language code; falls back to English"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "5",
        "h": "1-50"
      }
    ]
  },
  {
    "cat": "search",
    "name": "Wikipedia Detail",
    "path": "/search/wikipediadetail",
    "method": "GET",
    "desc": "Full summary of a Wikipedia article with English fallback.",
    "params": [
      {
        "n": "title",
        "t": "string",
        "r": true,
        "d": "",
        "h": "article title"
      },
      {
        "n": "lang",
        "t": "string",
        "r": false,
        "d": "en",
        "h": "Wikipedia language code; falls back to English"
      }
    ]
  },
  {
    "cat": "anime",
    "name": "Waifu Hug",
    "path": "/anime/waifu/hug",
    "method": "GET",
    "desc": "Random waifu hug image.",
    "params": []
  },
  {
    "cat": "anime",
    "name": "Waifu Kiss",
    "path": "/anime/waifu/kiss",
    "method": "GET",
    "desc": "Random waifu kiss image.",
    "params": []
  },
  {
    "cat": "anime",
    "name": "Waifu Pat",
    "path": "/anime/waifu/pat",
    "method": "GET",
    "desc": "Random waifu pat image.",
    "params": []
  },
  {
    "cat": "stalker",
    "name": "GitHub Stalk",
    "path": "/stalker/github",
    "method": "GET",
    "desc": "GitHub profile: repos, followers, bio, avatar.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "Twitter/X Stalk",
    "path": "/stalker/twitter",
    "method": "GET",
    "desc": "Twitter/X profile: followers, posts, verified status.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "TikTok Stalk",
    "path": "/stalker/tiktok",
    "method": "GET",
    "desc": "TikTok profile via embed data: followers, likes, videos, verified.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "Instagram Stalk",
    "path": "/stalker/instagram",
    "method": "GET",
    "desc": "Instagram profile info, followers and recent posts.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      },
      {
        "n": "limit",
        "t": "string",
        "r": false,
        "d": "12",
        "h": ""
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "YouTube Stalk",
    "path": "/stalker/youtube",
    "method": "GET",
    "desc": "YouTube channel search: subscribers, videos, avatar.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "channel name or @handle"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "Roblox Stalk",
    "path": "/stalker/roblox",
    "method": "GET",
    "desc": "Roblox user lookup: display name, created date, avatar.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "Threads Stalk",
    "path": "/stalker/threads",
    "method": "GET",
    "desc": "Threads profile lookup.",
    "params": [
      {
        "n": "username",
        "t": "string",
        "r": true,
        "d": "",
        "h": "username"
      }
    ]
  },
  {
    "cat": "stalker",
    "name": "MLBB ID Check",
    "path": "/stalker/mlbb",
    "method": "GET",
    "desc": "Mobile Legends nickname check by ID + zone.",
    "params": [
      {
        "n": "id",
        "t": "string",
        "r": true,
        "d": "",
        "h": "user id"
      },
      {
        "n": "zone",
        "t": "string",
        "r": true,
        "d": "",
        "h": "zone id"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "Emoji Mix",
    "path": "/tools/emojimix",
    "method": "GET",
    "desc": "Merge two emojis into one sticker image (Google Emoji Mix).",
    "params": [
      {
        "n": "emoji1",
        "t": "string",
        "r": true,
        "d": "",
        "h": "emoji"
      },
      {
        "n": "emoji2",
        "t": "string",
        "r": true,
        "d": "",
        "h": "emoji"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "Image to QR",
    "path": "/tools/image2qr",
    "method": "GET",
    "desc": "Convert an image URL into a QR code.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "image URL"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "Loader Audio",
    "path": "/tools/loaderaudio",
    "method": "GET",
    "desc": "Convert audio from any supported site.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "audio URL"
      }
    ]
  },
  {
    "cat": "tools",
    "name": "Loader Video",
    "path": "/tools/loadervideo",
    "method": "GET",
    "desc": "Convert video from any supported site.",
    "params": [
      {
        "n": "url",
        "t": "string",
        "r": true,
        "d": "",
        "h": "video URL"
      }
    ]
  },
  {
    "cat": "information",
    "name": "Wikipedia",
    "path": "/information/wikipedia",
    "method": "GET",
    "desc": "Search Wikipedia articles.",
    "params": [
      {
        "n": "q",
        "t": "string",
        "r": true,
        "d": "",
        "h": "search term"
      }
    ]
  },
  {
    "cat": "information",
    "name": "Covid Info",
    "path": "/information/covid",
    "method": "GET",
    "desc": "World COVID-19 statistics.",
    "params": []
  },
  {
    "cat": "information",
    "name": "Earthquake (BMKG)",
    "path": "/information/earthquake",
    "method": "GET",
    "desc": "Latest earthquakes from BMKG (Indonesia).",
    "params": []
  },
  {
    "cat": "random",
    "name": "Random Meme",
    "path": "/random/meme",
    "method": "GET",
    "desc": "Get a random meme from Reddit.",
    "params": []
  },
  {
    "cat": "random",
    "name": "Random Quote",
    "path": "/random/quote",
    "method": "GET",
    "desc": "Get a random quote.",
    "params": []
  },
  {
    "cat": "system",
    "name": "Status",
    "path": "/ping",
    "method": "GET",
    "desc": "Live API health check with the developer and GitHub project link. This endpoint is pinned at the top of the explorer.",
    "params": []
  }
];
