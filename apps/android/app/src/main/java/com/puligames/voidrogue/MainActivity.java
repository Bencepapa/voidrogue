package com.puligames.voidrogue;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** The game on the whole screen. It is the same build as the web page, read from the files of the app. */
public class MainActivity extends Activity {
	/** An address that Google keeps free for this. Saved games belong to it: never change it. */
	private static final String HOST = "appassets.androidplatform.net";
	private static final Map<String, String> TYPES = new HashMap<>();
	static {
		String[] all = { "html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "webmanifest", "application/manifest+json", "png", "image/png", "webp", "image/webp", "jpg", "image/jpeg", "svg", "image/svg+xml", "mp3", "audio/mpeg", "wasm", "application/wasm", "woff2", "font/woff2" };
		for (int i = 0; i < all.length; i += 2) TYPES.put(all[i], all[i + 1]);
	}
	private WebView web;

	@Override
	protected void onCreate(Bundle state) {
		super.onCreate(state);
		if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
		if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
		open();
	}

	private void open() {
		web = new WebView(this);
		web.setBackgroundColor(0xFF0B0E14);
		web.setOverScrollMode(View.OVER_SCROLL_NEVER);
		WebSettings s = web.getSettings();
		s.setJavaScriptEnabled(true);
		s.setDomStorageEnabled(true);
		s.setMediaPlaybackRequiresUserGesture(false);
		s.setAllowFileAccess(false);
		s.setAllowContentAccess(false);
		s.setTextZoom(100);
		s.setUserAgentString(s.getUserAgentString() + " VoidrogueApp");
		web.setWebViewClient(new Files());
		setContentView(web);
		wholeScreen();
		web.loadUrl("https://" + HOST + "/index.html");
	}

	@SuppressWarnings("deprecation")
	private void wholeScreen() {
		if (Build.VERSION.SDK_INT >= 30) {
			getWindow().setDecorFitsSystemWindows(false);
			WindowInsetsController c = getWindow().getInsetsController();
			if (c == null) return;
			c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
			c.hide(WindowInsets.Type.systemBars());
		} else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
	}

	@Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) wholeScreen(); }
	// (the page hears of it as "visibilitychange" and stops its music)
	@Override protected void onPause() { web.onPause(); super.onPause(); }
	@Override protected void onResume() { super.onResume(); web.onResume(); }
	@Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

	/** The game shuts what is open; on its title the app goes to the background. */
	@SuppressWarnings("deprecation")
	@Override
	public void onBackPressed() {
		web.evaluateJavascript("!!(window.goBack && window.goBack())", done -> { if (!"true".equals(done)) moveTaskToBack(true); });
	}

	private class Files extends WebViewClient {
		@Override
		public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
			Uri url = request.getUrl();
			if (!HOST.equals(url.getHost())) return null;
			String path = url.getPath() == null ? "" : url.getPath().substring(1), name = path.isEmpty() ? "index.html" : path;
			Map<String, String> headers = new HashMap<>();
			try {
				InputStream in = getAssets().open(name);
				String type = TYPES.get(name.substring(name.lastIndexOf('.') + 1));
				if (type == null) type = "application/octet-stream";
				String text = type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null;
				headers.put("Accept-Ranges", "bytes");
				String range = null;
				for (Map.Entry<String, String> h : request.getRequestHeaders().entrySet()) if (h.getKey().equalsIgnoreCase("Range")) range = h.getValue();
				// Music is asked for in parts, and could not start again from its beginning without them. The WebView itself takes
				// the part out of the stream: it only has to be told that there are parts.
				if (range == null || !range.matches("bytes=\\d+-\\d*")) return new WebResourceResponse(type, text, 200, "OK", headers, in);
				String[] ends = range.substring(6).split("-");
				long size = in.available(), from = Long.parseLong(ends[0]), to = ends.length > 1 ? Math.min(Long.parseLong(ends[1]), size - 1) : size - 1;
				headers.put("Content-Range", "bytes " + from + "-" + to + "/" + size);
				return new WebResourceResponse(type, text, 206, "Partial Content", headers, in);
			} catch (IOException e) {
				return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
			}
		}

		@Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return !HOST.equals(request.getUrl().getHost()); }

		/** Android may take the page away when memory is short: the game was saved after the last turn, so load it again. */
		@Override
		public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
			view.destroy();
			open();
			return true;
		}
	}
}
