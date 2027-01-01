package rest.starlight.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Messenger;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
    private FrameLayout root;
    private WebView mixer, legal;
    private boolean hasSession, bound;

    // Keep the session available during a long pause without keeping a
    // foreground service running. All updates still go through the same
    // ordered start commands, including a rapid play followed by pause.
    private final ServiceConnection player = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder link) {}

        @Override public void onServiceDisconnected(ComponentName name) {
            if (!hasSession) return;
            releasePlayer();
            dispatch("pause");
        }
    };

    private void releasePlayer() {
        if (hasSession) stopService(new Intent(this, PlaybackService.class));
        if (bound) unbindService(player);
        hasSession = bound = false;
    }

    private final Messenger transport = new Messenger(new Handler(Looper.getMainLooper(), msg -> {
        if (msg.what == PlaybackService.PLAY) dispatch("play");
        if (msg.what == PlaybackService.PAUSE) dispatch("pause");
        if (msg.what == PlaybackService.STOP) dispatch("stop");
        if (msg.what == PlaybackService.PREVIOUS) dispatch("previous");
        if (msg.what == PlaybackService.NEXT) dispatch("next");
        return true;
    }));

    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        root = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        setContentView(root);
        mixer = createView();
        mixer.getSettings().setJavaScriptEnabled(true);
        mixer.getSettings().setDomStorageEnabled(true);
        // Lock-screen play is user initiated, but not a DOM gesture.
        mixer.getSettings().setMediaPlaybackRequiresUserGesture(false);
        mixer.addJavascriptInterface(new Host(), "StarlightAndroid");
        mixer.loadUrl(LocalAssets.ORIGIN + "/");
    }

    private WebView createView() {
        WebView web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return LocalAssets.open(getAssets(), request.getUrl());
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return true;
                Uri url = request.getUrl();
                if (LocalAssets.local(url)) {
                    String path = url.getPath();
                    boolean document = "/privacy.html".equals(path) || "/terms.html".equals(path)
                        || "/guide/".equals(path) || "/guide/rain/".equals(path) || "/guide/noise/".equals(path);
                    if (view == legal) {
                        // Keep guides, policy links, anchors and notices in the script-free reader.
                        if (document || "/react-LICENSE.txt".equals(path) || "/lucide-LICENSE.txt".equals(path)
                            || "/fonts/manrope-LICENSE.txt".equals(path) || "/fonts/newsreader-LICENSE.txt".equals(path)) {
                            return false;
                        }
                        if ("/".equals(path) || "/index.html".equals(path)) {
                            String scene = url.getQueryParameter("scene");
                            closeLegal();
                            if (scene != null && scene.matches("builtin-[a-z-]{1,40}")) {
                                mixer.evaluateJavascript("window.dispatchEvent(new CustomEvent('starlight-guide',"
                                    + "{detail:" + org.json.JSONObject.quote(scene) + "}))", null);
                            }
                        }
                    } else if (document && legal == null) {
                        // Keep the mixer document and its running audio graph intact.
                        mixer.setImportantForAccessibility(WebView.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                        legal = createView();
                        legal.loadUrl(url.toString());
                        legal.requestFocus();
                    }
                } else if (request.hasGesture() && "https".equals(url.getScheme()) && url.getHost() != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException ignored) { /* No browser installed. */ }
                }
                return true;
            }
        });
        root.addView(web);
        return web;
    }

    private void closeLegal() {
        root.removeView(legal);
        legal.destroy();
        legal = null;
        mixer.setImportantForAccessibility(WebView.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        mixer.requestFocus();
    }

    @Override public void onBackPressed() { back(); }

    private void back() {
        if (legal != null) {
            if (legal.canGoBack()) legal.goBack();
            else closeLegal();
            return;
        }
        mixer.evaluateJavascript("(() => { const d=document.querySelector('dialog[open]'); if(d){d.close();return true;} if (!document.querySelector('[role=dialog]')) return false;"
            + "(document.activeElement || document.body).dispatchEvent("
            + "new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true;})()",
            handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }

    private void dispatch(String action) {
        // Only fixed transport commands reach this method.
        if (!isDestroyed()) mixer.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('starlight-media',{detail:'" + action + "'}))", null);
    }

    private final class Host {
        @JavascriptInterface public void keepScreenOn(boolean enabled) {
            runOnUiThread(() -> { if (!isDestroyed()) mixer.setKeepScreenOn(enabled); });
        }

        @JavascriptInterface public void playback(String title, boolean playing, boolean active, String artwork,
                                                  String subtitle, int color) {
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                Intent service = new Intent(MainActivity.this, PlaybackService.class)
                    .putExtra("transport", transport).putExtra("playing", playing).putExtra("title", title)
                    .putExtra("subtitle", subtitle).putExtra("color", color)
                    .putExtra("artwork", LocalAssets.cover(artwork));
                if (!active) {
                    releasePlayer();
                    return;
                }
                try {
                    if (playing) {
                        startForegroundService(service);
                        hasSession = true;
                        if (!bound) bound = bindService(new Intent(MainActivity.this, PlaybackService.class),
                            player, BIND_AUTO_CREATE);
                    } else if (hasSession) {
                        startService(service);
                    }
                } catch (IllegalStateException denied) {
                    // Android can disallow a foreground start after leaving the app.
                    // Never keep playing without a visible way to pause.
                    if (playing) dispatch("pause");
                }
            });
        }
    }

    @Override protected void onDestroy() {
        releasePlayer();
        root.removeAllViews();
        if (legal != null) legal.destroy();
        mixer.destroy();
        super.onDestroy();
    }
}
