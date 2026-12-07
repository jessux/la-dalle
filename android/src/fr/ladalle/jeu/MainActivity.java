package fr.ladalle.jeu;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Affiche le jeu web embarqué (assets/) en plein écran. */
public class MainActivity extends Activity {
    /** Chaque push sur main publie ici la-dalle.apk et version.txt (son versionCode). */
    private static final String REL = "https://github.com/jessux/la-dalle/releases/latest/download/";
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF101316);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // record et réglage du son
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // la taille de police du système casserait les cartes
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        update();
    }

    /** Au lancement : s'il existe une version plus récente sur GitHub, on la télécharge et on l'installe. */
    private void update() {
        final Activity me = this;
        new Thread(new Runnable() { @Override public void run() {
            try {
                long have = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                if (Long.parseLong(new String(fetch(REL + "version.txt"), "UTF-8").trim()) <= have) return;
                byte[] apk = fetch(REL + "la-dalle.apk");
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                PackageInstaller.Session s = pi.openSession(pi.createSession(p));
                OutputStream o = s.openWrite("la-dalle.apk", 0, apk.length);
                o.write(apk); s.fsync(o); o.close();
                runOnUiThread(new Runnable() { @Override public void run() {
                    Toast.makeText(me, "Mise à jour de La Dalle… relance le jeu ensuite", Toast.LENGTH_LONG).show();
                }});
                // ponytail: l'installation ferme l'appli, même en pleine partie (sauvegarde de la vague en cours) ; attendre l'écran titre si ça gêne
                Intent back = new Intent(me, MainActivity.class).setAction("fr.ladalle.jeu.MAJ");
                s.commit(PendingIntent.getActivity(me, 0, back, PendingIntent.FLAG_UPDATE_CURRENT
                        | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
                s.close();
            } catch (Exception e) { /* hors ligne, GitHub injoignable… : on joue avec la version installée */ }
        }}).start();
    }

    private static byte[] fetch(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(30000);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toByteArray();
        }
    }

    /** Retour de l'installation : si le système veut une confirmation (première fois, Android < 12…), on lui ouvre son écran. */
    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getIntExtra(PackageInstaller.EXTRA_STATUS, 0) != PackageInstaller.STATUS_PENDING_USER_ACTION) return;
        Intent ok = i.getParcelableExtra(Intent.EXTRA_INTENT);
        if (ok != null) startActivity(ok);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** Retour : met en pause pendant une partie, quitte sinon. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.__dalle && __dalle.back())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) { if (!"true".equals(r)) finish(); }
        });
    }
}
