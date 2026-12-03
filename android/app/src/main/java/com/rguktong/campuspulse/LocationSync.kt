package com.rguktong.campuspulse

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.os.PowerManager
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.TimeUnit

/**
 * Background presence sync.
 *
 * Runs every 15 minutes (Android's minimum for periodic work) and is battery-friendly:
 * it only writes to the server when the phone has moved more than [MOVE_M] metres,
 * crossed the campus boundary, or [HEARTBEAT_MIN] minutes have passed. Students who
 * sit in the hostel all evening cost one write per hour instead of four.
 */
object LocationSync {
    private const val PERIODIC = "presence-periodic"
    private const val NOW = "presence-now"
    const val MOVE_M = 40.0
    const val HEARTBEAT_MIN = 55L

    fun schedule(context: Context) {
        val req = PeriodicWorkRequestBuilder<PresenceWorker>(15, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.UPDATE, req)
    }

    fun syncNow(context: Context) {
        val req = OneTimeWorkRequestBuilder<PresenceWorker>()
            .setInputData(workDataOf("force" to true))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, req)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC)
        context.getSharedPreferences("sync", Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun hasForeground(c: Context) = granted(c, Manifest.permission.ACCESS_FINE_LOCATION) || granted(c, Manifest.permission.ACCESS_COARSE_LOCATION)
    fun hasBackground(c: Context) = granted(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
    fun batteryUnrestricted(c: Context) = (c.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(c.packageName)
    private fun granted(c: Context, p: String) = ContextCompat.checkSelfPermission(c, p) == PackageManager.PERMISSION_GRANTED

    fun lastSync(c: Context): Long = c.getSharedPreferences("sync", Context.MODE_PRIVATE).getLong("t", 0)
    fun lastInCampus(c: Context): Boolean? = c.getSharedPreferences("sync", Context.MODE_PRIVATE)
        .let { if (it.contains("in")) it.getBoolean("in", false) else null }
}

class PresenceWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    @SuppressLint("MissingPermission")
    override suspend fun doWork(): Result {
        val c = applicationContext
        if (!LocationSync.hasForeground(c)) return Result.success()
        val backend = Backend.get(c)
        if (backend.signedInEmail == null) return Result.success()

        val fused = LocationServices.getFusedLocationProviderClient(c)
        val cts = CancellationTokenSource()
        val loc: Location = withTimeoutOrNull(30_000) {
            runCatching { fused.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cts.token).await() }.getOrNull()
        } ?: runCatching { fused.lastLocation.await() }.getOrNull() ?: run { cts.cancel(); return Result.retry() }

        val prefs = c.getSharedPreferences("sync", Context.MODE_PRIVATE)
        val campus = runCatching { backend.campus() }.getOrDefault(Campus())
        val inCampus = campus.contains(loc.latitude, loc.longitude)
        val lastT = prefs.getLong("t", 0)
        val lastLat = prefs.getFloat("lat", Float.NaN).toDouble()
        val lastLng = prefs.getFloat("lng", Float.NaN).toDouble()
        val moved = lastLat.isNaN() || distanceM(lastLat, lastLng, loc.latitude, loc.longitude) > LocationSync.MOVE_M
        val crossed = prefs.contains("in") && prefs.getBoolean("in", false) != inCampus
        val due = System.currentTimeMillis() - lastT > TimeUnit.MINUTES.toMillis(LocationSync.HEARTBEAT_MIN)
        val force = inputData.getBoolean("force", false)
        if (!(force || moved || crossed || due)) return Result.success()

        return try {
            backend.uploadLocation(loc.latitude, loc.longitude, loc.accuracy, inCampus)
            prefs.edit().putLong("t", System.currentTimeMillis()).putBoolean("in", inCampus)
                .putFloat("lat", loc.latitude.toFloat()).putFloat("lng", loc.longitude.toFloat()).apply()
            Result.success()
        } catch (e: Exception) {
            // PERMISSION_DENIED means the admin blocked/deleted this student: don't keep retrying.
            if (e.message?.contains("PERMISSION_DENIED") == true) Result.success() else Result.retry()
        }
    }
}
