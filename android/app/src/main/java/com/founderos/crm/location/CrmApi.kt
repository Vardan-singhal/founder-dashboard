package com.founderos.crm.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.os.SystemClock
import androidx.core.location.LocationCompat
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.StandardIntegrityManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.UUID

internal class ApiFailure(val status: Int, message: String) : Exception(message)

internal class CrmApi(private val store: PrivateStore) {
    suspend fun call(path: String, body: JSONObject? = null): Any? = withContext(Dispatchers.IO) {
        check(BuildConfig.CRM_URL.startsWith("https://")) { "Configure an HTTPS CRM_ANDROID_BASE_URL." }
        val url = URL(BuildConfig.CRM_URL + "/api/v1" + path)
        check(url.protocol == "https" && url.host.isNotBlank() && url.userInfo == null) { "Configure an HTTPS CRM_ANDROID_BASE_URL." }
        val connection = url.openConnection() as HttpURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 8000
            connection.readTimeout = 18000
            connection.setRequestProperty("X-Founder-Client", "pwa")
            connection.setRequestProperty("Accept", "application/json")
            store.get("cookie")?.let { connection.setRequestProperty("Cookie", it) }
            if (body != null) {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val data = stream?.bufferedReader()?.use { reader -> runCatching { JSONObject(reader.readText()) }.getOrNull() }
            if (status !in 200..299) throw ApiFailure(status, data?.optJSONObject("error")?.optString("message") ?: "CRM request failed ($status).")
            connection.headerFields.values.flatten().firstOrNull { it.startsWith("__Host-founder_session=") }
                ?.substringBefore(';')?.let { store.put("cookie", if (it.endsWith("=")) null else it) }
            data?.opt("data")
        } finally { connection.disconnect() }
    }
    suspend fun obj(path: String, body: JSONObject? = null) = call(path, body) as? JSONObject ?: JSONObject()
}

internal class LocationClient(context: Context) {
    private val store = PrivateStore(context)
    private val api = CrmApi(store)
    private val fused = LocationServices.getFusedLocationProviderClient(context)
    private val integrity = IntegrityManagerFactory.createStandard(context)
    private var provider: StandardIntegrityManager.StandardIntegrityTokenProvider? = null

    suspend fun login(email: String, password: String): JSONObject {
        val result = api.obj("/auth/login", JSONObject().put("email", email).put("password", password))
        val user = result.getJSONObject("user")
        if (user.optBoolean("mustChangePassword") || user.optString("role") != "employee") {
            logout()
            error("Use an employee account with its permanent CRM password.")
        }
        store.put("account", user.getString("id"))
        return user
    }
    suspend fun logout() {
        try { api.obj("/auth/logout", JSONObject()) }
        finally { store.put("cookie", null); store.put("account", null) }
    }
    suspend fun me() = api.obj("/auth/me").getJSONObject("user")
    suspend fun consent() = api.obj("/location/consent", JSONObject().put("version", 1))
    suspend fun config() = api.obj("/location/config")
    suspend fun shift() = api.obj("/tracking/shift/current").optJSONObject("shift")
    suspend fun visits() = api.call("/location/my-visits") as? JSONArray ?: JSONArray()
    suspend fun otp(id: String) = api.obj("/location/visit-otp", JSONObject().put("visitId", id))

    @SuppressLint("MissingPermission")
    suspend fun fix(): Location {
        val request = CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_HIGH_ACCURACY)
            .setMaxUpdateAgeMillis(0).setDurationMillis(12000).build()
        val cancel = CancellationTokenSource()
        try { return fused.getCurrentLocation(request, cancel.token).await() ?: error("No fresh location fix. Move to an open area and retry.") }
        finally { cancel.cancel() }
    }

    suspend fun primeIntegrity() {
        if (BuildConfig.PLAY_PROJECT_NUMBER <= 0L || provider != null) return
        provider = integrity.prepareIntegrityToken(StandardIntegrityManager.PrepareIntegrityTokenRequest.builder()
            .setCloudProjectNumber(BuildConfig.PLAY_PROJECT_NUMBER).build()).await()
    }

    private suspend fun integrityToken(bytes: ByteArray): String? = try {
        primeIntegrity()
        provider?.request(StandardIntegrityManager.StandardIntegrityTokenRequest.builder().setRequestHash(url64(sha256(bytes))).build())?.await()?.token()
    } catch (cancel: CancellationException) { throw cancel }
    catch (_: Exception) { null }

    private fun account() = store.get("account") ?: error("Sign in before sending a location report.")

    suspend fun submit(payload: JSONObject, selfie: String? = null): JSONObject {
        val key = DeviceKey(account())
        val kind = payload.getString("kind")
        if (!payload.optBoolean("offline") && provider == null) {
            try { primeIntegrity() } catch (cancel: CancellationException) { throw cancel } catch (_: Exception) { /* Server will retain an unverified report. */ }
        }
        if (kind == "bind") payload.put("publicKey", key.publicKey())
        if (selfie != null) payload.put("selfieHash", hexSha256(android.util.Base64.decode(selfie.substringAfter(','), android.util.Base64.DEFAULT)))
        val challenge = api.obj("/location/challenge", JSONObject().put("kind", kind).put("visitId", payload.opt("visitId")))
        payload.put("challenge", challenge.getString("challenge"))
        val bytes = payload.toString().toByteArray(Charsets.UTF_8)
        val body = JSONObject().put("payload", url64(bytes)).put("signature", key.sign(bytes))
        if (selfie != null) body.put("selfie", selfie)
        if (!payload.optBoolean("offline") && !payload.optBoolean("mock")) integrityToken(bytes)?.let { body.put("integrityToken", it) }
        return api.obj("/location/android", body)
    }

    fun report(kind: String, position: Location? = null): JSONObject = JSONObject()
        .put("kind", kind).put("reportId", UUID.randomUUID().toString())
        .put("capturedAt", Instant.now().toString()).put("mock", position?.let { LocationCompat.isMock(it) } ?: false)
        .apply {
            if (position != null) {
                put("lat", position.latitude).put("lng", position.longitude).put("accuracy", position.accuracy.toDouble())
                put("fixAgeMs", (SystemClock.elapsedRealtimeNanos() - position.elapsedRealtimeNanos) / 1_000_000L)
            }
        }

    suspend fun deliverPing(position: Location, shiftId: String) = queueLock.withLock {
        val queueKey = "queue:" + account()
        val pending = readQueue(queueKey)
        val report = report("ping", position).put("shiftId", shiftId)
        try { submit(report) }
        catch (failure: IOException) {
            pending.put(report.put("offline", true))
            store.put(queueKey, pending.takeLastReports().toString())
        }
    }

    suspend fun flush() = queueLock.withLock {
        val queueKey = "queue:" + account()
        val pending = readQueue(queueKey)
        while (pending.length() > 0) {
            val report = pending.getJSONObject(0)
            val tooOld = runCatching { Instant.now().minusSeconds(86400).isAfter(Instant.parse(report.getString("capturedAt"))) }.getOrDefault(true)
            if (!tooOld) {
                try { submit(report) }
                catch (error: ApiFailure) { if (error.status == 401 || error.status == 429 || error.status >= 500) throw error }
                catch (_: IOException) { return@withLock }
            }
            pending.remove(0)
            store.put(queueKey, if (pending.length() == 0) null else pending.toString())
        }
    }

    private fun readQueue(key: String) = store.get(key)?.let(::JSONArray) ?: JSONArray()
    private fun JSONArray.takeLastReports() = JSONArray().also { result ->
        for (index in (length() - 1000).coerceAtLeast(0) until length()) result.put(getJSONObject(index))
    }
    companion object { private val queueLock = Mutex() }
}
