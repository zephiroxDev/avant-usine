package dev.zephirox.avantusine.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * 26.5 : paroles sur l'écran de verrouillage et dans la notification de lecture.
 * Le site envoie le morceau, les temps des phrases et l'état de lecture ; ici, une horloge
 * (qui continue écran éteint) choisit la phrase en cours et la met en titre de la session média.
 * Tout se passe sur le fil principal.
 */
final class AuMediaCenter {
  static final String CHANNEL = "au-lecture";
  static final int NOTIF_ID = 2605;
  static final Handler MAIN = new Handler(Looper.getMainLooper());

  static Context app;
  static AuMediaPlugin plugin;
  static MediaSession session;

  static String title = "", artist = "", album = "";
  static Bitmap art;
  static String[] lines = new String[0];
  static double[] times = new double[0];
  static double[] ends = new double[0];
  static boolean playing, active;
  static double basePos, duration, rate = 1;
  static long baseAt = SystemClock.elapsedRealtime();
  static String shown;

  private static final Runnable TICK = new Runnable() {
    @Override public void run() {
      refresh(false);
      if (playing && lines.length > 0) MAIN.postDelayed(this, 250);
    }
  };

  private AuMediaCenter() {}

  static void init(Context context) {
    if (app != null) return;
    app = context.getApplicationContext();
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel ch = new NotificationChannel(CHANNEL, "Lecture", NotificationManager.IMPORTANCE_LOW);
      ch.setDescription("Le morceau en cours et la ligne des paroles.");
      ch.setShowBadge(false);
      ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
      manager().createNotificationChannel(ch);
    }
    session = new MediaSession(app, "AvantUsine");
    session.setCallback(new MediaSession.Callback() {
      @Override public void onPlay() { send("play", -1); }
      @Override public void onPause() { send("pause", -1); }
      @Override public void onSkipToNext() { send("next", -1); }
      @Override public void onSkipToPrevious() { send("prev", -1); }
      @Override public void onSeekTo(long pos) { send("seek", pos / 1000.0); }
      @Override public void onStop() { send("pause", -1); }
    });
  }

  static NotificationManager manager() {
    return (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
  }

  static void send(String action, double position) {
    if (plugin != null) plugin.sendAction(action, position);
  }

  static void setTrack(String t, String a, String al) {
    title = t == null ? "" : t;
    artist = a == null ? "" : a;
    album = al == null ? "" : al;
    art = null;
    lines = new String[0];
    times = new double[0];
    ends = new double[0];
    shown = null;
    active = true;
    publish();
  }

  static void setArt(Bitmap b, String forTitle) {
    if (!title.equals(forTitle)) return;
    art = b;
    publish();
  }

  static void setLyrics(String[] l, double[] t, double[] e) {
    lines = l;
    times = t;
    ends = e;
    shown = null;
    refresh(true);
    schedule();
  }

  static void setState(boolean isPlaying, double position, double length, double speed) {
    playing = isPlaying;
    basePos = Math.max(0, position);
    baseAt = SystemClock.elapsedRealtime();
    if (length > 0) duration = length;
    rate = speed > 0 ? speed : 1;
    active = true;
    shown = currentLine();
    publish();
    schedule();
  }

  static void schedule() {
    MAIN.removeCallbacks(TICK);
    if (playing && lines.length > 0) MAIN.postDelayed(TICK, 250);
  }

  static double position() {
    if (!playing) return basePos;
    return basePos + (SystemClock.elapsedRealtime() - baseAt) / 1000.0 * rate;
  }

  /** Même règle que le lecteur du site : la phrase commencée la plus récente, ou « ♪ » pendant une pause musicale. */
  static String currentLine() {
    if (lines.length == 0 || times.length == 0) return null;
    double t = position();
    int i = -1;
    for (int k = 0; k < times.length && k < lines.length; k++) { if (times[k] <= t) i = k; else break; }
    if (i < 0) return null;
    double next = i + 1 < times.length ? times[i + 1] : Double.MAX_VALUE;
    double end = i < ends.length && ends[i] > 0 ? ends[i] : (next < Double.MAX_VALUE ? next : times[i] + 4);
    if (t > end + 0.25 && next > t + 0.6) return "♪";
    String line = lines[i];
    if (line == null || line.trim().isEmpty()) return null;
    return piece(line.trim(), t, times[i], Math.min(end, next));
  }

  /** 26.5.1 : le titre de la notification tient sur une ligne (~30 signes). Une phrase plus longue est coupée
   *  en morceaux entre deux mots, affichés l'un après l'autre au rythme de la phrase. */
  static final int FIT = 26;
  static String piece(String line, double t, double start, double end) {
    if (line.length() <= FIT + 4) return line;
    java.util.List<String> parts = new java.util.ArrayList<>();
    StringBuilder cur = new StringBuilder();
    for (String w : line.split("\\s+")) {
      if (cur.length() > 0 && cur.length() + 1 + w.length() > FIT) { parts.add(cur.toString()); cur.setLength(0); }
      if (cur.length() > 0) cur.append(' ');
      cur.append(w);
    }
    if (cur.length() > 0) {
      // Un dernier morceau d'un ou deux mots se recolle au précédent s'il reste lisible.
      String last = cur.toString();
      int n = parts.size();
      if (n > 0 && last.length() < 9 && parts.get(n - 1).length() + 1 + last.length() <= FIT + 6) parts.set(n - 1, parts.get(n - 1) + " " + last);
      else parts.add(last);
    }
    if (parts.size() == 1) return parts.get(0);
    double len = Math.max(0.5, end - start), total = 0, done = 0;
    for (String part : parts) total += part.length();
    for (int k = 0; k < parts.size(); k++) {
      done += parts.get(k).length();
      if (t < start + len * done / total - 0.15 || k == parts.size() - 1) {
        return (k > 0 ? "… " : "") + parts.get(k) + (k < parts.size() - 1 ? " …" : "");
      }
    }
    return parts.get(parts.size() - 1);
  }

  static void refresh(boolean force) {
    String line = currentLine();
    if (!force && same(line, shown)) return;
    shown = line;
    publish();
  }

  static boolean same(String a, String b) { return a == null ? b == null : a.equals(b); }

  static String headline() { return shown != null ? shown : title; }

  /** 26.5.1 : « JuL  •  Vol. 3 » bien espacés (espaces insécables), sans le nom de l'appli en double. */
  static final String SEP = "  •  ";
  static String shortAlbum() {
    java.util.regex.Matcher m = java.util.regex.Pattern.compile("Vol\\.?\\s*(\\d+)").matcher(album);
    return m.find() ? "Vol. " + m.group(1) : album;
  }
  static String subline() {
    String who = artist.replaceAll("[\\s\\u00a0\\u202f]*·[\\s\\u00a0\\u202f]*", SEP);
    String vol = shortAlbum();
    if (shown == null) return vol.isEmpty() ? who : who + SEP + vol;
    return who.isEmpty() ? title : title + SEP + who;
  }

  static void publish() {
    if (app == null || session == null || !active) return;
    MediaMetadata.Builder m = new MediaMetadata.Builder()
      .putString(MediaMetadata.METADATA_KEY_TITLE, headline())
      .putString(MediaMetadata.METADATA_KEY_ARTIST, subline())
      .putString(MediaMetadata.METADATA_KEY_ALBUM, shown == null ? "" : shortAlbum())
      .putLong(MediaMetadata.METADATA_KEY_DURATION, (long) (duration * 1000));
    if (art != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
    session.setMetadata(m.build());
    long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
      | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO;
    session.setPlaybackState(new PlaybackState.Builder()
      .setActions(actions)
      .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, (long) (basePos * 1000), playing ? (float) rate : 0f, baseAt)
      .build());
    session.setActive(true);
    try {
      if (AuMediaService.instance != null) {
        AuMediaService.instance.update(playing);
      } else if (playing) {
        Intent s = new Intent(app, AuMediaService.class).setAction(AuMediaService.SHOW);
        if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(s); else app.startService(s);
      } else {
        manager().notify(NOTIF_ID, build(app));
      }
    } catch (Exception ignored) {
      // Android refuse parfois de démarrer un service depuis l'arrière-plan : la notification simple suffit alors.
      try { manager().notify(NOTIF_ID, build(app)); } catch (Exception alsoIgnored) { }
    }
  }

  static PendingIntent action(Context c, String name, int code) {
    Intent i = new Intent(c, AuMediaService.class).setAction(name);
    return PendingIntent.getService(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  static Notification build(Context c) {
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
    Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
    if (open != null) b.setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    b.setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle(headline())
      .setContentText(subline())
      .setSubText(shown == null ? null : shortAlbum())
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(playing)
      .setShowWhen(false)
      .setOnlyAlertOnce(true)
      .addAction(new Notification.Action.Builder(Icon.createWithResource(c, android.R.drawable.ic_media_previous), "Précédent", action(c, AuMediaService.PREV, 1)).build())
      .addAction(playing
        ? new Notification.Action.Builder(Icon.createWithResource(c, android.R.drawable.ic_media_pause), "Pause", action(c, AuMediaService.PAUSE, 2)).build()
        : new Notification.Action.Builder(Icon.createWithResource(c, android.R.drawable.ic_media_play), "Lecture", action(c, AuMediaService.PLAY, 3)).build())
      .addAction(new Notification.Action.Builder(Icon.createWithResource(c, android.R.drawable.ic_media_next), "Suivant", action(c, AuMediaService.NEXT, 4)).build())
      .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
    if (art != null) b.setLargeIcon(art);
    return b.build();
  }

  static void clear() {
    MAIN.removeCallbacks(TICK);
    playing = false;
    active = false;
    lines = new String[0];
    times = new double[0];
    ends = new double[0];
    shown = null;
    if (AuMediaService.instance != null) AuMediaService.instance.finish();
    if (app != null) manager().cancel(NOTIF_ID);
    if (session != null) session.setActive(false);
  }
}
