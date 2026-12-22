package com.founderos.crm.location

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException

internal class TrackingService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var tracking: Job? = null
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val shiftId = intent?.getStringExtra("shift") ?: return stop()
        val until = intent.getLongExtra("until", 0)
        val interval = intent.getLongExtra("interval", 300000).coerceAtLeast(60000)
        if (until <= SystemClock.elapsedRealtime()) return stop()
        if (!allowed(Manifest.permission.ACCESS_FINE_LOCATION) ||
            Build.VERSION.SDK_INT >= 33 && !allowed(Manifest.permission.POST_NOTIFICATIONS)) return stop()

        val channel = "founder-shift-tracking"
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(channel, "Shift location", NotificationManager.IMPORTANCE_LOW))
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled() ||
            manager.getNotificationChannel(channel).importance == NotificationManager.IMPORTANCE_NONE) return stop()
        val notification = NotificationCompat.Builder(this, channel).setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Founder OS shift tracking").setContentText("Recording location during your checked-in shift.")
            .setOngoing(true).setCategory(NotificationCompat.CATEGORY_SERVICE).build()
        try {
            val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
            ServiceCompat.startForeground(this, 21, notification, type)
        } catch (_: SecurityException) { return stop() }
        tracking?.cancel()
        tracking = scope.launch {
            val client = LocationClient(this@TrackingService)
            try {
                while (isActive && SystemClock.elapsedRealtime() < until) {
                    try {
                        client.flush()
                        if (client.shift()?.optString("id") != shiftId) break
                    } catch (_: IOException) {
                        // The server deadline still bounds collection during loss of connectivity.
                    }
                    if (SystemClock.elapsedRealtime() >= until || !allowed(Manifest.permission.ACCESS_FINE_LOCATION) ||
                        !NotificationManagerCompat.from(this@TrackingService).areNotificationsEnabled() ||
                        manager.getNotificationChannel(channel).importance == NotificationManager.IMPORTANCE_NONE) break
                    try {
                        val left = until - SystemClock.elapsedRealtime()
                        if (left <= 0) break
                        val location = withTimeoutOrNull(left) { client.fix() } ?: break
                        if (SystemClock.elapsedRealtime() < until) client.deliverPing(location, shiftId)
                    } catch (error: ApiFailure) {
                        if (error.status == 401 || error.status == 403 || error.status == 409) break
                        val message = NotificationCompat.Builder(this@TrackingService, channel)
                            .setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Founder OS shift tracking")
                            .setContentText(error.message).setOngoing(true).build()
                        getSystemService(NotificationManager::class.java).notify(21, message)
                    } catch (cancel: CancellationException) { throw cancel }
                    catch (_: IllegalStateException) { /* No usable fix in this interval. */ }
                    val remaining = until - SystemClock.elapsedRealtime()
                    if (remaining > 0) delay(minOf(interval, remaining))
                }
            } catch (cancel: CancellationException) { throw cancel }
            catch (_: Exception) { /* Stop collection if the server or device invalidates the shift. */ }
            finally { if (isActive) stopSelf(startId) }
        }
        return START_NOT_STICKY
    }

    private fun allowed(permission: String) = ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    private fun stop(): Int { stopSelf(); return START_NOT_STICKY }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
}
