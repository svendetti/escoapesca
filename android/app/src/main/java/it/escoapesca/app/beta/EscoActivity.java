package it.escoapesca.app.beta;

import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.LauncherActivityMetadata;
import com.google.androidbrowserhelper.trusted.SessionStore;
import com.google.androidbrowserhelper.trusted.SharedPreferencesTokenStore;
import com.google.androidbrowserhelper.trusted.TwaLauncher;
import com.google.androidbrowserhelper.trusted.splashscreens.SplashScreenStrategy;

/** Keep Notturna independent of the device's light or dark theme. */
public final class EscoActivity extends LauncherActivity {
    @Override
    protected TwaLauncher createTwaLauncher() {
        LauncherActivityMetadata metadata = getMetadata();
        return new TwaLauncher(this, metadata.launchingBrowser,
                SessionStore.makeSessionId(getTaskId()), new SharedPreferencesTokenStore(this),
                metadata.launchingBrowserToken) {
            @Override
            public void launch(TrustedWebActivityIntentBuilder builder, CustomTabsCallback callback,
                    SplashScreenStrategy splash, Runnable completion, FallbackStrategy fallback) {
                builder.setColorScheme(CustomTabsIntent.COLOR_SCHEME_DARK);
                super.launch(builder, callback, splash, completion, fallback);
            }
        };
    }
}
