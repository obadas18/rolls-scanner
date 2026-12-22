package com.obada.rollsscanner;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.media.Image;
import android.net.Uri;
import android.os.Bundle;
import android.util.Size;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;

import androidx.activity.ComponentActivity;
import androidx.annotation.OptIn;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ExperimentalGetImage;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.MeteringPoint;
import androidx.camera.core.Preview;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import android.os.Handler;
import android.os.Looper;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Shows the scanner page from the app's own files, and scans barcodes with the phone's camera. */
public class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/assets/index.html";
    private static final int REQ_CAMERA = 1, REQ_FILE = 2, REQ_NATIVE = 3;
    private static final int DARK = 0xFF101715;

    private WebView web;
    private FrameLayout camBox;
    private PreviewView preview;
    private Overlay overlay;
    private PermissionRequest pendingCamera;
    private ValueCallback<Uri[]> fileCallback;

    private final ExecutorService analysisExecutor = Executors.newSingleThreadExecutor();
    private ProcessCameraProvider provider;
    private Camera camera;
    private BarcodeScanner scanner;
    private String pendingCfg;
    private boolean scanning;
    private volatile float boxW = .86f, boxH = .34f;
    private volatile int viewW = 1, viewH = 1;
    private String focusMode = "auto";
    /** Which reader: "google" (ML Kit), "zxing", or "both" (the page records a code when the two agree). */
    private volatile String engine = "both";
    private volatile MultiFormatReader zx;
    private byte[] yBuf, zxBuf;
    private int zxN;
    /** Zoom 0..1, set by the bar over the camera or a two-finger pinch. */
    private float zoomLin;
    private SeekBar zoomBar;
    private TextView torchBtn;
    private boolean torchOn;
    private boolean pinching;
    private BarcodeScannerOptions.Builder optionsBase;
    private volatile long lastHit;
    private final Handler ui = new Handler(Looper.getMainLooper());
    /** Only for focus "auto2" (the old way): refocus on the centre every 2.5 s while nothing is read. */
    private final Runnable refocus = new Runnable() {
        @Override
        public void run() {
            if (!scanning || camera == null) return;
            if ("auto2".equals(focusMode) && System.currentTimeMillis() - lastHit > 2500) centerFocus();
            ui.postDelayed(this, 2500);
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(DARK);
        getWindow().setNavigationBarColor(DARK);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(DARK);

        camBox = new FrameLayout(this);
        camBox.setBackgroundColor(Color.BLACK);
        preview = new PreviewView(this);
        preview.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        preview.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
        overlay = new Overlay(this);
        camBox.addView(preview, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        camBox.addView(overlay, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        camBox.setVisibility(View.GONE);
        camBox.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            viewW = Math.max(1, r - l);
            viewH = Math.max(1, b - t);
        });
        final ScaleGestureDetector pinch = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override
            public boolean onScale(ScaleGestureDetector d) {
                setZoom(zoomLin + (d.getScaleFactor() - 1f) * 0.8f, true);
                return true;
            }
        });
        overlay.setOnTouchListener((v, e) -> {
            pinch.onTouchEvent(e);
            int a = e.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) pinching = false;
            if (e.getPointerCount() > 1 || pinch.isInProgress()) pinching = true;
            if (a == MotionEvent.ACTION_UP && !pinching) {
                focusAt(e.getX(), e.getY());
                if (web != null) web.evaluateJavascript("window.__nativeTap&&__nativeTap()", null);
            }
            return true;
        });
        float dp = getResources().getDisplayMetrics().density;
        zoomBar = new SeekBar(this);
        zoomBar.setMax(100);
        int pad = (int) (12 * dp);
        zoomBar.setPadding(pad, pad, pad, pad);
        zoomBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar sb, int p, boolean fromUser) {
                if (fromUser) setZoom(p / 100f, true);
            }

            @Override
            public void onStartTrackingTouch(SeekBar sb) {
            }

            @Override
            public void onStopTrackingTouch(SeekBar sb) {
            }
        });
        // bottom of the camera: zoom out (−), the zoom bar, zoom in (+), like a dedicated scanner app
        LinearLayout zoomRow = new LinearLayout(this);
        zoomRow.setOrientation(LinearLayout.HORIZONTAL);
        zoomRow.setGravity(Gravity.CENTER_VERTICAL);
        zoomRow.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        zoomRow.setPadding((int) (8 * dp), (int) (4 * dp), (int) (8 * dp), (int) (6 * dp));
        zoomRow.addView(roundButton("−", dp, v -> setZoom(zoomLin - 0.1f, true)));
        zoomRow.addView(zoomBar, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        zoomRow.addView(roundButton("+", dp, v -> setZoom(zoomLin + 0.1f, true)));
        camBox.addView(zoomRow, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
        // top right of the camera: the torch
        torchBtn = roundButton("🔦", dp, v -> setTorch(!torchOn));
        torchBtn.setVisibility(View.GONE);
        FrameLayout.LayoutParams tl = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.RIGHT);
        tl.setMargins(0, (int) (8 * dp), (int) (8 * dp), 0);
        camBox.addView(torchBtn, tl);
        int camH = (int) (getResources().getDisplayMetrics().heightPixels * 0.40f);
        root.addView(camBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, camH));

        web = new WebView(this);
        web.setBackgroundColor(DARK);
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "NativeScan");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(() -> {
                    if (!HOST.equals(req.getOrigin().getHost())) {
                        req.deny();
                        return;
                    }
                    if (hasCamera()) {
                        req.grant(req.getResources());
                    } else {
                        pendingCamera = req;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(p.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        if (state != null) web.restoreState(state);
        else web.loadUrl(HOME);
    }

    private boolean hasCamera() {
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    /** What the page can call. */
    private class Bridge {
        @JavascriptInterface
        public void start(String cfg) {
            runOnUiThread(() -> startScan(cfg));
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(MainActivity.this::stopScan);
        }

        @JavascriptInterface
        public void torch(boolean on) {
            runOnUiThread(() -> setTorch(on));
        }

        @JavascriptInterface
        public void zoom(double z) {
            runOnUiThread(() -> setZoom((float) z, false));
        }

        /** Fetches the published codes sheet (CSV) for the page; only Google Sheets addresses. Answers through __nativeSheet. */
        @JavascriptInterface
        public void fetchSheet(String url) {
            if (url == null || !url.startsWith("https://docs.google.com/spreadsheets/")) return;
            new Thread(() -> {
                String text = null;
                HttpURLConnection h = null;
                try {
                    h = (HttpURLConnection) new URL(url).openConnection();
                    h.setConnectTimeout(10000);
                    h.setReadTimeout(15000);
                    h.setInstanceFollowRedirects(true);
                    if (h.getResponseCode() == 200) {
                        try (InputStream in = h.getInputStream()) {
                            ByteArrayOutputStream out = new ByteArrayOutputStream();
                            byte[] buf = new byte[8192];
                            int n, total = 0;
                            while ((n = in.read(buf)) > 0 && total < 2_000_000) {
                                out.write(buf, 0, n);
                                total += n;
                            }
                            text = new String(out.toByteArray(), StandardCharsets.UTF_8);
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    if (h != null) h.disconnect();
                }
                final String t = text;
                runOnUiThread(() -> web.evaluateJavascript("window.__nativeSheet&&__nativeSheet(" + (t == null ? "null" : JSONObject.quote(t)) + ")", null));
            }).start();
        }

        @JavascriptInterface
        public void flash() {
            runOnUiThread(() -> overlay.flash());
        }
    }

    private void sendState(String json) {
        web.evaluateJavascript("window.__nativeState&&__nativeState(" + json + ")", null);
    }

    private void startScan(String cfgText) {
        if (!hasCamera()) {
            pendingCfg = cfgText;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_NATIVE);
            return;
        }
        JSONObject cfg;
        try {
            cfg = new JSONObject(cfgText);
        } catch (Exception e) {
            cfg = new JSONObject();
        }
        final JSONObject c = cfg;
        JSONArray box = c.optJSONArray("box");
        if (box != null && box.length() == 2) {
            boxW = (float) box.optDouble(0, .86);
            boxH = (float) box.optDouble(1, .34);
        }
        overlay.setBox(boxW, boxH);
        overlay.setLine(c.optBoolean("line", true));
        focusMode = c.optString("focus", "auto");

        BarcodeScannerOptions.Builder ob = new BarcodeScannerOptions.Builder();
        if ("ean13".equals(c.optString("fmt"))) {
            ob.setBarcodeFormats(Barcode.FORMAT_EAN_13);
        } else {
            ob.setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_CODE_128, Barcode.FORMAT_UPC_A,
                    Barcode.FORMAT_ITF, Barcode.FORMAT_CODE_39, Barcode.FORMAT_EAN_8, Barcode.FORMAT_CODABAR);
        }
        optionsBase = ob;

        engine = c.optString("eng", "both");
        List<BarcodeFormat> zf = new ArrayList<>();
        zf.add(BarcodeFormat.EAN_13);
        if (!"ean13".equals(c.optString("fmt"))) {
            zf.add(BarcodeFormat.CODE_128);
            zf.add(BarcodeFormat.UPC_A);
            zf.add(BarcodeFormat.ITF);
            zf.add(BarcodeFormat.CODE_39);
            zf.add(BarcodeFormat.EAN_8);
            zf.add(BarcodeFormat.CODABAR);
        }
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, zf);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        MultiFormatReader zr = new MultiFormatReader();
        zr.setHints(hints);
        zx = zr;
        if (scanner != null) scanner.close();
        scanner = null;

        camBox.setVisibility(View.VISIBLE);
        scanning = true;
        final ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(this);
        f.addListener(() -> {
            try {
                provider = f.get();
                bind(c);
            } catch (Exception e) {
                failed("start");
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void bind(JSONObject c) {
        if (!scanning || provider == null) return;
        provider.unbindAll();
        String res = c.optString("res", "1080");
        ResolutionStrategy rs;
        // preview and analysis both 4:3, so the frame that is read shows exactly what the worker sees;
        // with different shapes the read frame was narrower and could cut the ends of a wide barcode
        AspectRatioStrategy ar = AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY;
        if ("max".equals(res)) {
            // high, but no more than about 8 MP: phones with 50/108 MP sensors would
            // otherwise hand ML Kit huge frames and read only a few times a second
            rs = new ResolutionStrategy(new Size(3264, 2448), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER);
        } else {
            Size size = "720".equals(res) ? new Size(1280, 960) : new Size(1920, 1440);
            rs = new ResolutionStrategy(size, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER);
        }
        ResolutionSelector sel = new ResolutionSelector.Builder().setAspectRatioStrategy(ar).setResolutionStrategy(rs).build();

        Preview p = new Preview.Builder().setResolutionSelector(new ResolutionSelector.Builder().setAspectRatioStrategy(ar).build()).build();
        p.setSurfaceProvider(preview.getSurfaceProvider());
        ImageAnalysis ia = new ImageAnalysis.Builder()
                .setResolutionSelector(sel)
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build();
        ia.setAnalyzer(analysisExecutor, this::analyze);
        try {
            camera = provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, p, ia);
        } catch (Exception e) {
            failed("bind");
            return;
        }
        setZoom((float) c.optDouble("zoom", 0), false);
        BarcodeScannerOptions.Builder ob = optionsBase != null ? optionsBase : new BarcodeScannerOptions.Builder();
        scanner = BarcodeScanning.getClient(ob.build());
        lastHit = System.currentTimeMillis();
        ui.removeCallbacks(refocus);
        ui.postDelayed(() -> centerFocus(), 300);
        if ("auto2".equals(focusMode)) ui.postDelayed(refocus, 2500);
        torchOn = false;
        if (torchBtn != null) {
            torchBtn.setVisibility(camera.getCameraInfo().hasFlashUnit() ? View.VISIBLE : View.GONE);
            ((GradientDrawable) torchBtn.getBackground()).setColor(0x66000000);
        }
        sendState("{\"on\":true,\"torch\":false,\"hasTorch\":" + camera.getCameraInfo().hasFlashUnit() + "}");
    }

    private TextView roundButton(String label, float dp, View.OnClickListener click) {
        TextView t = new TextView(this);
        t.setText(label);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        t.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(0x66000000);
        bg.setStroke((int) (1 * dp), 0x88FFFFFF);
        t.setBackground(bg);
        int s = (int) (42 * dp);
        t.setLayoutParams(new LinearLayout.LayoutParams(s, s));
        t.setWidth(s);
        t.setHeight(s);
        t.setOnClickListener(click);
        return t;
    }

    private void setTorch(boolean on) {
        if (camera == null) return;
        torchOn = on;
        camera.getCameraControl().enableTorch(on);
        if (torchBtn != null) ((GradientDrawable) torchBtn.getBackground()).setColor(on ? 0xFFFACC15 : 0x66000000);
        sendState("{\"torch\":" + on + "}");
    }

    /** Sets the zoom (0..1) on the camera and the bar; report=true also tells the page so it is kept. */
    private void setZoom(float z, boolean report) {
        zoomLin = Math.max(0f, Math.min(1f, z));
        if (camera != null) camera.getCameraControl().setLinearZoom(zoomLin);
        if (zoomBar != null) zoomBar.setProgress(Math.round(zoomLin * 100));
        if (report) sendState("{\"zoom\":" + zoomLin + "}");
    }

    private void failed(String why) {
        stopScan();
        sendState("{\"error\":" + JSONObject.quote(why) + "}");
    }

    private void stopScan() {
        scanning = false;
        ui.removeCallbacks(refocus);
        if (provider != null) provider.unbindAll();
        camera = null;
        camBox.setVisibility(View.GONE);
    }

    private void centerFocus() {
        if (camera == null) return;
        MeteringPoint pt = preview.getMeteringPointFactory().createPoint(viewW / 2f, viewH / 2f);
        camera.getCameraControl().startFocusAndMetering(new FocusMeteringAction.Builder(pt, FocusMeteringAction.FLAG_AF | FocusMeteringAction.FLAG_AE)
                .setAutoCancelDuration(2, TimeUnit.SECONDS).build());
    }

    private void focusAt(float x, float y) {
        if (camera == null) return;
        MeteringPoint pt = preview.getMeteringPointFactory().createPoint(x, y);
        FocusMeteringAction.Builder b = new FocusMeteringAction.Builder(pt, FocusMeteringAction.FLAG_AF | FocusMeteringAction.FLAG_AE);
        if ("tap".equals(focusMode)) b.disableAutoCancel();
        else b.setAutoCancelDuration(3, TimeUnit.SECONDS);
        camera.getCameraControl().startFocusAndMetering(b.build());
        overlay.focusRing(x, y);
    }

    @OptIn(markerClass = ExperimentalGetImage.class)
    private void analyze(ImageProxy proxy) {
        Image img = proxy.getImage();
        BarcodeScanner sc = scanner;
        String eng = engine;
        boolean useG = !"zxing".equals(eng), useZ = !"google".equals(eng);
        if (img == null || !scanning || (useG && sc == null)) {
            proxy.close();
            return;
        }
        int rot = proxy.getImageInfo().getRotationDegrees();
        final int iw = rot % 180 == 0 ? proxy.getWidth() : proxy.getHeight();
        final int ih = rot % 180 == 0 ? proxy.getHeight() : proxy.getWidth();
        if (useZ) {
            Result z = null;
            try {
                z = zxRead(img, rot, iw, ih);
            } catch (Exception ignored) {
            }
            if (z != null) send(z.getText(), z.getBarcodeFormat().name().replace('_', '-'), "z");
        }
        if (!useG) {
            proxy.close();
            return;
        }
        InputImage in = InputImage.fromMediaImage(img, rot);
        sc.process(in)
                .addOnSuccessListener(list -> pick(list, iw, ih))
                .addOnCompleteListener(t -> proxy.close());
    }

    /**
     * Reads the scan box with ZXing: copies the camera's grey (Y) plane for the box, turned upright,
     * so the bars stand across the rows ZXing reads. Returns null when nothing was read.
     */
    private Result zxRead(Image img, int rot, int iw, int ih) {
        MultiFormatReader r = zx;
        if (r == null) return null;
        Image.Plane p = img.getPlanes()[0];
        int W = img.getWidth(), H = img.getHeight(), rs = p.getRowStride(), ps = p.getPixelStride();
        ByteBuffer b = p.getBuffer().duplicate();
        b.rewind();
        int n = b.remaining();
        if (yBuf == null || yBuf.length < n) yBuf = new byte[n];
        b.get(yBuf, 0, n);
        float scale = Math.max(viewW / (float) iw, viewH / (float) ih);
        // the whole visible width, not just the box: an EAN needs a white margin left and right of the bars,
        // and a barcode that fills the box had its margins cut, so ZXing could not read it
        int cw = (int) Math.min(iw, viewW / scale), ch = (int) Math.min(ih, boxH * viewH / scale * 1.15f);
        int step = Math.max(1, (int) Math.ceil(cw / 1400.0));
        int ow = cw / step, oh = ch / step;
        if (ow < 40 || oh < 20) return null;
        int x0 = (iw - cw) / 2, y0 = (ih - ch) / 2;
        if (zxBuf == null || zxBuf.length < ow * oh) zxBuf = new byte[ow * oh];
        byte[] out = zxBuf;
        for (int j = 0; j < oh; j++) {
            int uy = y0 + j * step, o = j * ow;
            for (int i = 0; i < ow; i++) {
                int ux = x0 + i * step, sx, sy;
                switch (rot) {
                    case 90: sx = uy; sy = H - 1 - ux; break;
                    case 180: sx = W - 1 - ux; sy = H - 1 - uy; break;
                    case 270: sx = W - 1 - uy; sy = ux; break;
                    default: sx = ux; sy = uy;
                }
                int k = sy * rs + sx * ps;
                out[o + i] = k < n ? yBuf[k] : 0;
            }
        }
        PlanarYUVLuminanceSource src = new PlanarYUVLuminanceSource(out, ow, oh, 0, 0, ow, oh, false);
        try {
            // alternate the two ways ZXing turns grey into black and white: one copes better with glare, the other with blur
            boolean hybrid = (zxN++ & 1) == 0;
            return r.decodeWithState(new BinaryBitmap(hybrid ? new HybridBinarizer(src) : new GlobalHistogramBinarizer(src)));
        } catch (Exception e) {
            return null;
        } finally {
            r.reset();
        }
    }

    private void send(String v, String fmt, String src) {
        lastHit = System.currentTimeMillis();
        runOnUiThread(() -> {
            if (scanning) web.evaluateJavascript("window.__nativeScan&&__nativeScan(" + JSONObject.quote(v) + "," + JSONObject.quote(fmt) + "," + JSONObject.quote(src) + ")", null);
        });
    }

    /** Sends the code nearest the middle of the scan box to the page. */
    private void pick(List<Barcode> list, int iw, int ih) {
        if (list == null || list.isEmpty()) return;
        float scale = Math.max(viewW / (float) iw, viewH / (float) ih);
        float halfW = boxW * viewW / scale / 2f, halfH = boxH * viewH / scale / 2f;
        float cx = iw / 2f, cy = ih / 2f;
        String best = null;
        int bestF = 0;
        float bestD = Float.MAX_VALUE;
        for (Barcode b : list) {
            String raw = b.getRawValue();
            Rect r = b.getBoundingBox();
            if (raw == null || r == null) continue;
            float x = r.exactCenterX(), y = r.exactCenterY();
            if (Math.abs(x - cx) > halfW || Math.abs(y - cy) > halfH) continue;
            float d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
            if (d < bestD) {
                bestD = d;
                best = raw;
                bestF = b.getFormat();
            }
        }
        if (best == null) return;
        send(best, formatName(bestF), "g");
    }

    private static String formatName(int f) {
        switch (f) {
            case Barcode.FORMAT_EAN_13: return "EAN-13";
            case Barcode.FORMAT_CODE_128: return "Code 128";
            case Barcode.FORMAT_UPC_A: return "UPC-A";
            case Barcode.FORMAT_ITF: return "ITF";
            case Barcode.FORMAT_CODE_39: return "Code 39";
            case Barcode.FORMAT_EAN_8: return "EAN-8";
            case Barcode.FORMAT_CODABAR: return "Codabar";
            default: return "?";
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (code == REQ_CAMERA && pendingCamera != null) {
            if (ok) pendingCamera.grant(pendingCamera.getResources());
            else pendingCamera.deny();
            pendingCamera = null;
        } else if (code == REQ_NATIVE) {
            String c = pendingCfg;
            pendingCfg = null;
            if (ok && c != null) startScan(c);
            else sendState("{\"error\":\"denied\"}");
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        } else {
            super.onActivityResult(code, result, data);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (scanner != null) scanner.close();
        analysisExecutor.shutdown();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Draws the scan box, a red aiming line, a green flash on each roll, and a focus ring. */
    private static class Overlay extends View {
        private final Paint dim = new Paint(), frame = new Paint(Paint.ANTI_ALIAS_FLAG), corner = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(), ok = new Paint(), ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float bw = .86f, bh = .34f, fx = -1, fy = -1;
        private boolean showLine = true;
        private long flashAt, ringAt;

        Overlay(Context c) {
            super(c);
            dim.setColor(0x2E000000);
            frame.setColor(0x73FFFFFF);
            frame.setStyle(Paint.Style.STROKE);
            frame.setStrokeWidth(2);
            corner.setColor(0xFF2F80ED);
            corner.setStyle(Paint.Style.STROKE);
            corner.setStrokeWidth(10);
            corner.setStrokeCap(Paint.Cap.SQUARE);
            line.setColor(0x73EF4444);
            line.setStrokeWidth(2);
            ok.setColor(0x7722C55E);
            ring.setColor(0xFFFACC15);
            ring.setStyle(Paint.Style.STROKE);
            ring.setStrokeWidth(4);
        }

        void setBox(float w, float h) {
            bw = w;
            bh = h;
            invalidate();
        }

        void setLine(boolean on) {
            showLine = on;
            invalidate();
        }

        void flash() {
            flashAt = System.currentTimeMillis();
            invalidate();
            postInvalidateDelayed(1010);
        }

        void focusRing(float x, float y) {
            fx = x;
            fy = y;
            ringAt = System.currentTimeMillis();
            invalidate();
            postInvalidateDelayed(800);
        }

        @Override
        protected void onDraw(Canvas c) {
            int w = getWidth(), h = getHeight();
            float l = w * (1 - bw) / 2, t = h * (1 - bh) / 2, r = w - l, b = h - t;
            Path p = new Path();
            p.setFillType(Path.FillType.EVEN_ODD);
            p.addRect(0, 0, w, h, Path.Direction.CW);
            p.addRect(l, t, r, b, Path.Direction.CW);
            c.drawPath(p, dim);
            c.drawRect(l, t, r, b, frame);
            // blue corner brackets
            float k = Math.max(36, Math.min(r - l, b - t) * 0.12f), e = 5;
            float L = l + e, T = t + e, R = r - e, B = b - e;
            c.drawLine(L, T, L + k, T, corner);
            c.drawLine(L, T, L, T + k, corner);
            c.drawLine(R, T, R - k, T, corner);
            c.drawLine(R, T, R, T + k, corner);
            c.drawLine(L, B, L + k, B, corner);
            c.drawLine(L, B, L, B - k, corner);
            c.drawLine(R, B, R - k, B, corner);
            c.drawLine(R, B, R, B - k, corner);
            if (showLine) c.drawLine(l + 12, (t + b) / 2, r - 12, (t + b) / 2, line);
            long now = System.currentTimeMillis();
            if (now - flashAt < 1000) c.drawRect(0, 0, w, h, ok);
            if (fx >= 0 && now - ringAt < 750) c.drawCircle(fx, fy, 60, ring);
        }
    }
}
