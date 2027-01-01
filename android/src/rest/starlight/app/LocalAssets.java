package rest.starlight.app;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Serve only bundled assets. HTTPS gives worklets the secure context they require. */
final class LocalAssets {
    static final String ORIGIN = "https://appassets.androidplatform.net";

    static boolean local(Uri url) {
        return "https".equals(url.getScheme()) && "appassets.androidplatform.net".equals(url.getAuthority());
    }

    // Vite supplies either a relative URL or an absolute URL on our local
    // origin. Never give the notification a WebView, file or network URL.
    static String cover(String src) {
        if (src == null || src.length() > 256) return "";
        if (src.startsWith(ORIGIN + "/")) src = src.substring(ORIGIN.length() + 1);
        else if (src.startsWith("./")) src = src.substring(2);
        else if (src.startsWith("/")) src = src.substring(1);
        return src.matches("assets/[A-Za-z0-9_-]+\\.webp") ? src : "";
    }

    static WebResourceResponse open(AssetManager assets, Uri url) {
        String path = url.getPath();
        if (local(url) && path != null && path.matches("/[A-Za-z0-9._/-]*") && !path.contains("..")) {
            String name = path.substring(1) + (path.endsWith("/") ? "index.html" : "");
            try {
                InputStream data = assets.open(name);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                    + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; "
                    + "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
                String mime = mimeType(name);
                return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                    200, "OK", headers, data);
            } catch (IOException ignored) {
                // Never fall through to the network or substitute HTML for a missing module.
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
    }

    private static String mimeType(String name) {
        switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "txt": return "text/plain";
            case "xml": return "application/xml";
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "json": return "application/json";
            case "woff2": return "font/woff2";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "webp": return "image/webp";
            default: return "application/octet-stream";
        }
    }
}
