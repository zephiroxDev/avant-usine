package dev.zephirox.avantusine.android;

import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** 26.5 : garde la lecture en vie écran éteint (service de premier plan « lecture ») et reçoit les boutons de la notification. */
public class AuMediaService extends Service {
  static final String SHOW = "dev.zephirox.avantusine.android.SHOW";
  static final String PLAY = "dev.zephirox.avantusine.android.PLAY";
  static final String PAUSE = "dev.zephirox.avantusine.android.PAUSE";
  static final String NEXT = "dev.zephirox.avantusine.android.NEXT";
  static final String PREV = "dev.zephirox.avantusine.android.PREV";
  static AuMediaService instance;
  private boolean foreground;

  @Override public IBinder onBind(Intent intent) { return null; }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    instance = this;
    String a = intent == null ? null : intent.getAction();
    if (SHOW.equals(a) || AuMediaCenter.playing) update(true);
    if (PLAY.equals(a)) AuMediaCenter.send("play", -1);
    else if (PAUSE.equals(a)) AuMediaCenter.send("pause", -1);
    else if (NEXT.equals(a)) AuMediaCenter.send("next", -1);
    else if (PREV.equals(a)) AuMediaCenter.send("prev", -1);
    if (!foreground && !AuMediaCenter.playing && !SHOW.equals(a)) {
      // Démarré seulement pour un bouton, sans lecture en cours : rien à garder en vie.
      if (AuMediaCenter.app != null) AuMediaCenter.manager().notify(AuMediaCenter.NOTIF_ID, AuMediaCenter.build(this));
    }
    return START_NOT_STICKY;
  }

  /** Lecture : notification de premier plan. Pause : la notification reste, mais peut être balayée. */
  void update(boolean keepAlive) {
    if (AuMediaCenter.app == null) AuMediaCenter.init(getApplicationContext());
    android.app.Notification n = AuMediaCenter.build(this);
    if (keepAlive) {
      try {
        if (Build.VERSION.SDK_INT >= 29) startForeground(AuMediaCenter.NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(AuMediaCenter.NOTIF_ID, n);
        foreground = true;
      } catch (Exception refused) {
        // Android peut refuser le premier plan depuis l'arrière-plan : on affiche au moins la notification.
        AuMediaCenter.manager().notify(AuMediaCenter.NOTIF_ID, n);
      }
    } else {
      if (foreground) { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH); else stopForeground(false); foreground = false; }
      AuMediaCenter.manager().notify(AuMediaCenter.NOTIF_ID, n);
    }
  }

  void finish() {
    if (foreground) { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true); foreground = false; }
    stopSelf();
  }

  @Override public void onTaskRemoved(Intent rootIntent) {
    // L'appli a été fermée depuis les applis récentes : on arrête tout, comme le son.
    AuMediaCenter.clear();
    super.onTaskRemoved(rootIntent);
  }

  @Override public void onDestroy() {
    instance = null;
    super.onDestroy();
  }
}
