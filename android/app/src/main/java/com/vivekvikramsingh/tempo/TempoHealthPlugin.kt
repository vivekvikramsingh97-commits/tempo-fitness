package com.vivekvikramsingh.tempo

import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * Health Connect: saves each finished Tempo workout as an exercise session, and reads
 * sessions other apps saved (Nike Run Club, Strava, Google Fit…) so Tempo can plan around them.
 * Only exercise sessions are asked for, nothing else.
 */
@CapacitorPlugin(name = "TempoHealth")
class TempoHealthPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var launcher: ActivityResultLauncher<Set<String>>? = null
    private var pending: PluginCall? = null

    private val write = HealthPermission.getWritePermission(ExerciseSessionRecord::class)
    private val read = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val steps = HealthPermission.getReadPermission(StepsRecord::class)
    private val wanted = setOf(write, read, steps)

    override fun load() {
        // Must be registered while the activity is being created, which is when Capacitor loads plugins.
        launcher = activity.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            val call = pending
            pending = null
            call?.resolve(result(granted))
        }
    }

    private fun sdk() = HealthConnectClient.getSdkStatus(context)
    private fun client() = HealthConnectClient.getOrCreate(context)

    private fun result(granted: Set<String>) = JSObject().apply {
        put("available", true)
        put("write", granted.contains(write))
        put("read", granted.contains(read))
    }

    private fun unavailable(call: PluginCall) {
        val s = sdk()
        call.resolve(JSObject().apply {
            put("available", false)
            put("needsUpdate", s == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
        })
    }

    @PluginMethod
    fun status(call: PluginCall) {
        if (sdk() != HealthConnectClient.SDK_AVAILABLE) return unavailable(call)
        scope.launch {
            try {
                call.resolve(result(client().permissionController.getGrantedPermissions()))
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect error")
            }
        }
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val s = sdk()
        if (s != HealthConnectClient.SDK_AVAILABLE) {
            if (s == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) openStore()
            return unavailable(call)
        }
        scope.launch {
            try {
                val granted = client().permissionController.getGrantedPermissions()
                if (granted.containsAll(wanted)) return@launch call.resolve(result(granted))
                val l = launcher ?: return@launch call.reject("Health Connect isn’t ready")
                pending?.resolve(result(granted))
                pending = call
                l.launch(wanted)
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect error")
            }
        }
    }

    @PluginMethod
    fun saveWorkout(call: PluginCall) {
        if (sdk() != HealthConnectClient.SDK_AVAILABLE) return call.reject("Health Connect isn’t available")
        val start = Instant.ofEpochMilli(call.getDouble("start", 0.0)!!.toLong())
        var end = Instant.ofEpochMilli(call.getDouble("end", 0.0)!!.toLong())
        if (!end.isAfter(start)) end = start.plusSeconds(60)
        val zone = ZoneId.systemDefault().rules
        val type = when (call.getString("type")) {
            "running" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
            "mobility" -> ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING
            else -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
        }
        val record = ExerciseSessionRecord(
            startTime = start,
            startZoneOffset = zone.getOffset(start),
            endTime = end,
            endZoneOffset = zone.getOffset(end),
            // Using the workout's id means saving it twice updates it instead of adding a copy.
            metadata = Metadata.manualEntry(clientRecordId = "tempo-" + call.getString("id", "")),
            exerciseType = type,
            title = call.getString("title"),
            notes = call.getString("notes")
        )
        scope.launch {
            try {
                client().insertRecords(listOf(record))
                call.resolve()
            } catch (e: Exception) {
                call.reject(e.message ?: "Couldn’t save to Health Connect")
            }
        }
    }

    @PluginMethod
    fun recentWorkouts(call: PluginCall) {
        if (sdk() != HealthConnectClient.SDK_AVAILABLE) return call.resolve(JSObject().put("workouts", JSArray()))
        val days = call.getInt("days", 14)!!.toLong().coerceIn(1, 30)
        scope.launch {
            try {
                val c = client()
                if (!c.permissionController.getGrantedPermissions().contains(read)) return@launch call.resolve(JSObject().put("workouts", JSArray()))
                val res = c.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.after(Instant.now().minus(Duration.ofDays(days)))))
                val list = JSArray()
                for (r in res.records) {
                    val pkg = r.metadata.dataOrigin.packageName
                    if (pkg == context.packageName) continue
                    list.put(JSObject().apply {
                        put("start", r.startTime.toEpochMilli())
                        put("end", r.endTime.toEpochMilli())
                        put("minutes", Duration.between(r.startTime, r.endTime).seconds / 60.0)
                        put("type", kind(r.exerciseType))
                        put("source", appName(pkg))
                        put("title", r.title ?: "")
                    })
                }
                call.resolve(JSObject().put("workouts", list))
            } catch (e: Exception) {
                call.reject(e.message ?: "Couldn’t read Health Connect")
            }
        }
    }

    /** Steps so far today, added up across every app and device that records them. */
    @PluginMethod
    fun today(call: PluginCall) {
        if (sdk() != HealthConnectClient.SDK_AVAILABLE) return call.resolve(JSObject())
        scope.launch {
            try {
                val c = client()
                if (!c.permissionController.getGrantedPermissions().contains(steps)) return@launch call.resolve(JSObject())
                val start = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant()
                val r = c.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, Instant.now())))
                call.resolve(JSObject().put("steps", r[StepsRecord.COUNT_TOTAL] ?: 0L))
            } catch (e: Exception) {
                call.resolve(JSObject())
            }
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        try {
            activity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        } catch (e: Exception) {
            openStore()
        }
        call.resolve()
    }

    private fun openStore() {
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding")).setPackage("com.android.vending"))
        } catch (e: Exception) {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata")))
        }
    }

    private fun kind(t: Int) = when (t) {
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA, ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING, ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "mobility"
        else -> "workout"
    }

    private fun appName(pkg: String): String = try {
        val pm = context.packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
        when (pkg) {
            "com.nike.plusgps" -> "Nike Run Club"
            "com.strava" -> "Strava"
            else -> "another app"
        }
    }
}
