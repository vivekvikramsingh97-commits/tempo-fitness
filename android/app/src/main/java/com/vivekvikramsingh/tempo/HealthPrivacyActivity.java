package com.vivekvikramsingh.tempo;

import android.graphics.Color;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

/** What Tempo does with Health Connect data. Health Connect links here from its permission screens. */
public class HealthPrivacyActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        TextView t = new TextView(this);
        int pad = (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 24, getResources().getDisplayMetrics());
        t.setPadding(pad, pad * 2, pad, pad);
        t.setTextColor(Color.parseColor("#F3F1F1"));
        t.setTextSize(16);
        t.setLineSpacing(0, 1.3f);
        t.setText("Tempo and your health data\n\n"
            + "Tempo only asks for exercise sessions and your step count.\n\n"
            + "Writing: each workout you finish in Tempo is saved to Health Connect, with its start and end time, type and the moves you did.\n\n"
            + "Reading: Tempo reads exercise sessions from the last two weeks that other apps saved, such as runs from Nike Run Club. "
            + "It uses them to show them in your week and to go easier on your legs after a run.\n\n"
            + "Steps: Tempo reads today's total to show it on the home screen.\n\n"
            + "This data stays on your phone. Tempo has no servers and never sends it anywhere. "
            + "If you connect Strava, only your Tempo workouts are sent to Strava, never data from other apps.\n\n"
            + "You can turn this off in Tempo under You, or remove Tempo's access in Health Connect at any time.");
        ScrollView s = new ScrollView(this);
        s.setBackgroundColor(Color.parseColor("#0C0A0A"));
        s.addView(t);
        setContentView(s);
    }
}
