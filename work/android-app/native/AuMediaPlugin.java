package dev.zephirox.avantusine.android;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** 26.5 : relie le lecteur du site à la notification et à l'écran de verrouillage (voir AuMediaCenter). */
@CapacitorPlugin(name = "AuMedia")
public class AuMediaPlugin extends Plugin {
  @Override public void load() {
    AuMediaCenter.plugin = this;
    AuMediaCenter.MAIN.post(() -> AuMediaCenter.init(getContext()));
  }

  void sendAction(String action, double position) {
    JSObject o = new JSObject();
    o.put("action", action);
    if (position >= 0) o.put("position", position);
    notifyListeners("action", o);
  }

  @PluginMethod public void track(PluginCall call) {
    final String title = call.getString("title", "");
    final String artist = call.getString("artist", "");
    final String album = call.getString("album", "");
    final String artwork = call.getString("artwork", "");
    AuMediaCenter.MAIN.post(() -> { AuMediaCenter.init(getContext()); AuMediaCenter.setTrack(title, artist, album); });
    if (artwork != null && (artwork.startsWith("http") || artwork.startsWith("data:image/"))) {
      new Thread(() -> {
        Bitmap b = loadArt(artwork);
        if (b != null) AuMediaCenter.MAIN.post(() -> AuMediaCenter.setArt(b, title));
      }).start();
    }
    call.resolve();
  }

  @PluginMethod public void lyrics(PluginCall call) {
    JSArray l = call.getArray("lines");
    JSArray t = call.getArray("times");
    JSArray e = call.getArray("ends");
    int n = l == null || t == null ? 0 : Math.min(l.length(), t.length());
    final String[] lines = new String[n];
    final double[] times = new double[n];
    final double[] ends = new double[n];
    try {
      for (int i = 0; i < n; i++) {
        lines[i] = l.optString(i, "");
        times[i] = t.optDouble(i, 0);
        ends[i] = e != null && i < e.length() ? e.optDouble(i, 0) : 0;
      }
    } catch (Exception bad) {
      call.reject("Paroles illisibles");
      return;
    }
    AuMediaCenter.MAIN.post(() -> AuMediaCenter.setLyrics(lines, times, ends));
    call.resolve();
  }

  @PluginMethod public void state(PluginCall call) {
    final boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
    final double position = call.getDouble("position", 0.0);
    final double duration = call.getDouble("duration", 0.0);
    final double rate = call.getDouble("rate", 1.0);
    AuMediaCenter.MAIN.post(() -> { AuMediaCenter.init(getContext()); AuMediaCenter.setState(playing, position, duration, rate); });
    call.resolve();
  }

  @PluginMethod public void clear(PluginCall call) {
    AuMediaCenter.MAIN.post(AuMediaCenter::clear);
    call.resolve();
  }

  @Override protected void handleOnDestroy() {
    AuMediaCenter.MAIN.post(AuMediaCenter::clear);
    if (AuMediaCenter.plugin == this) AuMediaCenter.plugin = null;
  }

  /** Pochette : fichiers de l'appli (https://localhost/…) ou adresse internet, réduite à 256 px. */
  private Bitmap loadArt(String url) {
    try {
      // 26.6 : musique importée, pochette envoyée en texte (data:image/jpeg;base64,…)
      if (url.startsWith("data:")) {
        byte[] raw = android.util.Base64.decode(url.substring(url.indexOf(',') + 1), android.util.Base64.DEFAULT);
        Bitmap d = BitmapFactory.decodeByteArray(raw, 0, raw.length);
        return d == null ? null : Bitmap.createScaledBitmap(d, 256, 256, true);
      }
      URL u = new URL(url);
      InputStream in;
      if ("localhost".equals(u.getHost())) {
        in = getContext().getAssets().open("public" + u.getPath());
      } else {
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(8000);
        in = c.getInputStream();
      }
      Bitmap b;
      try { b = BitmapFactory.decodeStream(in); } finally { in.close(); }
      if (b == null) return null;
      int size = 256;
      if (b.getWidth() <= size && b.getHeight() <= size) return b;
      return Bitmap.createScaledBitmap(b, size, size, true);
    } catch (Exception e) {
      return null;
    }
  }
}
