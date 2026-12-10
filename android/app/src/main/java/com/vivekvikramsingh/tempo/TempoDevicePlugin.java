package com.vivekvikramsingh.tempo;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/** Things Android's web view cannot do by itself: speak, keep the screen on, and open Tempo's settings page. */
@CapacitorPlugin(name = "TempoDevice")
public class TempoDevicePlugin extends Plugin {

    private TextToSpeech voice;
    private boolean voiceReady = false;

    @Override
    public void load() {
        voice = new TextToSpeech(getContext(), status -> {
            voiceReady = status == TextToSpeech.SUCCESS;
            if (voiceReady) {
                int ok = voice.setLanguage(Locale.getDefault());
                if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) voice.setLanguage(Locale.ENGLISH);
                voice.setSpeechRate(1.1f);
            }
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (voiceReady && text != null && !text.isEmpty()) voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tempo");
        call.resolve();
    }

    @PluginMethod
    public void hush(PluginCall call) {
        if (voiceReady) voice.stop();
        call.resolve();
    }

    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void settings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (voice != null) voice.shutdown();
        super.handleOnDestroy();
    }
}
