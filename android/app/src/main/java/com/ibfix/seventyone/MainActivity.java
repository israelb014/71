package com.ibfix.seventyone;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {
    /** The background job skips while the app is on screen (the app syncs itself then). */
    public static volatile boolean foreground = false;

    @Override
    @SuppressWarnings("unchecked")
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Health71Plugin.class);
        registerPlugin(ApkUpdaterPlugin.class);
        try { // debug builds only (src/debug): fake Health Connect data for emulator tests
            registerPlugin((Class<? extends Plugin>) Class.forName("com.ibfix.seventyone.DebugSeedPlugin"));
        } catch (ClassNotFoundException ignored) { }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override public void onResume() { super.onResume(); foreground = true; }
    @Override public void onPause() { super.onPause(); foreground = false; }
}
