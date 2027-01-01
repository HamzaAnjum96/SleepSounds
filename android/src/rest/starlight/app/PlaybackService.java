package rest.starlight.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Binder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import java.io.IOException;
import java.io.InputStream;

/** The existing Web Audio graph owns sound and audio focus. This service keeps
 * its process foreground during playback and routes system controls back to it. */
public final class PlaybackService extends Service {
    static final int PLAY = 1, PAUSE = 2, STOP = 3, PREVIOUS = 4, NEXT = 5, VOLUME = 6;
    private static final int NOTIFICATION = 1;
    private static final String CHANNEL = "mix";
    private static final String SHOW_VOLUME = "rest.starlight.app.SHOW_VOLUME";
    private static final String VOLUME_LABEL = "Media volume";
    private static final String STOP_MIX = "rest.starlight.app.STOP_MIX";
    private static final long ACTIONS = PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY
        | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP
        | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SKIP_TO_NEXT;
    private AudioManager audio;
    private MediaSession session;
    private NotificationManager notifications;
    private Messenger transport;
    private PendingIntent open;
    private String title, cover = "";
    private Bitmap moon, artwork;
    private final HandlerThread decoder = new HandlerThread("Starlight covers");
    private final Handler main = new Handler(Looper.getMainLooper());
    private Handler images;
    private boolean playing;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (playing && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) send(PAUSE);
        }
    };

    @Override public IBinder onBind(Intent intent) { return new Binder(); }

    @Override public void onCreate() {
        super.onCreate();
        audio = getSystemService(AudioManager.class);
        notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(
            CHANNEL, "Sleep sounds", NotificationManager.IMPORTANCE_LOW));
        open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        session = new MediaSession(this, "starlight");
        session.setSessionActivity(open);
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { send(PLAY); }
            @Override public void onPause() { send(PAUSE); }
            @Override public void onSkipToPrevious() { send(PREVIOUS); }
            @Override public void onSkipToNext() { send(NEXT); }
            @Override public void onStop() { send(STOP); }
            @Override public void onCustomAction(String action, Bundle extras) {
                if (SHOW_VOLUME.equals(action)) send(VOLUME);
                else if (STOP_MIX.equals(action)) send(STOP);
            }
        });
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = 2;
        artwork = moon = BitmapFactory.decodeResource(getResources(), R.drawable.moon, options);
        decoder.start();
        images = new Handler(decoder.getLooper());
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, filter);
    }

    private void send(int command) {
        if (transport == null || !transport.getBinder().isBinderAlive()) {
            stopSelf();
            return;
        }
        if (command == VOLUME) {
            // System UI owns the media timeline. Ask for the active output's
            // real media slider without changing its level or the mix.
            try {
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_SAME,
                    AudioManager.FLAG_SHOW_UI);
            } catch (SecurityException ignored) { /* Restricted device audio policy. */ }
            return;
        }
        try {
            transport.send(Message.obtain(null, command));
        } catch (RemoteException gone) { stopSelf(); }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        int command = intent.getIntExtra("command", 0);
        if (command != 0) {
            send(command);
            return START_NOT_STICKY;
        }
        transport = intent.getParcelableExtra("transport");
        playing = intent.getBooleanExtra("playing", false);
        String newTitle = intent.getStringExtra("title");
        String newCover = intent.getStringExtra("artwork");
        if (newCover == null) newCover = "";
        if (!cover.equals(newCover) || title == null || !title.equals(newTitle)) {
            title = newTitle;
            if (!cover.equals(newCover)) loadCover(newCover);
            publishMetadata();
        }

        // Android 13+ derives the transport from PlaybackState. The mix is
        // continuous, so don't publish a duration, seek actions or a timeline.
        PlaybackState.Builder state = new PlaybackState.Builder().setActions(ACTIONS)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f);
        if (Build.VERSION.SDK_INT >= 33) {
            if (!audio.isVolumeFixed()) state.addCustomAction(SHOW_VOLUME, VOLUME_LABEL, R.drawable.media_volume);
            state.addCustomAction(STOP_MIX, "Stop mix", R.drawable.media_stop);
        }
        session.setPlaybackState(state.build());
        session.setActive(true);

        if (playing) {
            startForeground(NOTIFICATION, card());
        } else {
            stopForeground(STOP_FOREGROUND_DETACH);
            notifications.notify(NOTIFICATION, card());
        }
        return START_NOT_STICKY;
    }

    private void publishMetadata() {
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, "Starlight")
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, artwork).build());
    }

    // The packaged 512px square fills compact icons and can be cropped by
    // System UI for larger backdrops. Ignore late loads after a skip or stop.
    private void loadCover(String path) {
        images.removeCallbacksAndMessages(null);
        cover = path;
        artwork = moon;
        if (path.isEmpty()) return;
        images.post(() -> {
            try (InputStream stream = getAssets().open(path)) {
                Bitmap image = BitmapFactory.decodeStream(stream);
                if (image == null) return;
                main.post(() -> {
                    if (session == null || !path.equals(cover)) return;
                    artwork = image;
                    publishMetadata();
                    notifications.notify(NOTIFICATION, card());
                });
            } catch (IOException ignored) { /* Keep the bundled moon for a missing cover. */ }
        });
    }

    private Notification card() {
        // Legacy Android and some OEM players take actions from MediaStyle.
        Notification.Builder builder = new Notification.Builder(this, CHANNEL)
            .setContentTitle(title).setContentText("Starlight")
            .setSmallIcon(R.drawable.status).setLargeIcon(artwork)
            .setColorized(true)
            .setShowWhen(false).setOnlyAlertOnce(true).setOngoing(playing)
            .setContentIntent(open)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2))
            .addAction(action(PREVIOUS, android.R.drawable.ic_media_previous, "Previous"))
            .addAction(playing
                ? action(PAUSE, android.R.drawable.ic_media_pause, "Pause")
                : action(PLAY, android.R.drawable.ic_media_play, "Play"))
            .addAction(action(NEXT, android.R.drawable.ic_media_next, "Next"));
        if (!audio.isVolumeFixed()) builder.addAction(action(VOLUME, R.drawable.media_volume, VOLUME_LABEL));
        builder.addAction(action(STOP, R.drawable.media_stop, "Stop mix"));
        if (Build.VERSION.SDK_INT >= 31) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return builder.build();
    }

    private Notification.Action action(int command, int icon, String label) {
        Intent intent = new Intent(this, PlaybackService.class).putExtra("command", command);
        PendingIntent tap = PendingIntent.getService(this, command, intent, PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), label, tap).build();
    }

    @Override public void onDestroy() {
        unregisterReceiver(noisy);
        decoder.quit();
        transport = null;
        session.setCallback(null);
        session.release();
        session = null;
        notifications.cancel(NOTIFICATION);
        super.onDestroy();
    }
}
