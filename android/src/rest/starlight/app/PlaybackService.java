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
import android.os.Build;
import android.os.IBinder;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;

/** The existing Web Audio graph owns sound and audio focus. This service keeps
 * its process foreground during playback and routes system controls back to it. */
public final class PlaybackService extends Service {
    static final int PLAY = 1, PAUSE = 2, STOP = 3;
    private static final int NOTIFICATION = 1;
    private static final String CHANNEL = "mix";
    private MediaSession session;
    private NotificationManager notifications;
    private Messenger transport;
    private Bitmap artwork;
    private boolean playing;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (playing && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) send(PAUSE);
        }
    };

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(
            CHANNEL, "Sleep sounds", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "starlight");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { send(PLAY); }
            @Override public void onPause() { send(PAUSE); }
            @Override public void onStop() { send(STOP); }
        });
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = 2;
        artwork = BitmapFactory.decodeResource(getResources(), R.drawable.moon, options);
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, filter);
    }

    private void send(int command) {
        if (transport == null) { stopSelf(); return; }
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
        String title = intent.getStringExtra("title");
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, "starlight")
            .putBitmap(MediaMetadata.METADATA_KEY_ART, artwork).build());
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f).build());
        session.setActive(true);

        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        session.setSessionActivity(open);
        Notification card = new Notification.Builder(this, CHANNEL)
            .setContentTitle(title).setContentText("starlight")
            .setSmallIcon(R.drawable.status).setLargeIcon(artwork)
            .setShowWhen(false).setOnlyAlertOnce(true).setOngoing(playing)
            .setContentIntent(open)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0))
            .addAction(playing
                ? action(PAUSE, android.R.drawable.ic_media_pause, "Pause")
                : action(PLAY, android.R.drawable.ic_media_play, "Play"))
            .build();
        if (playing) {
            startForeground(NOTIFICATION, card);
        } else {
            stopForeground(STOP_FOREGROUND_DETACH);
            notifications.notify(NOTIFICATION, card);
        }
        return START_NOT_STICKY;
    }

    private Notification.Action action(int command, int icon, String label) {
        Intent intent = new Intent(this, PlaybackService.class).putExtra("command", command);
        PendingIntent tap = PendingIntent.getService(this, command, intent, PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), label, tap).build();
    }

    @Override public void onDestroy() {
        unregisterReceiver(noisy);
        session.release();
        notifications.cancel(NOTIFICATION);
        super.onDestroy();
    }
}
