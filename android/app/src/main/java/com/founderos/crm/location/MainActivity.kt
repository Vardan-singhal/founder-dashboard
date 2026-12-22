package com.founderos.crm.location

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.text.InputType
import android.util.Base64
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.time.Instant

class MainActivity : ComponentActivity() {
    private lateinit var client: LocationClient
    private lateinit var view: LinearLayout
    private lateinit var status: TextView
    private var active = false
    private var busy = false
    private var photo: String? = null

    private val permissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        message(if (hasTrackingPermissions()) "Permissions granted. Continue with check-in." else "Precise location and notifications are required to track an active shift.")
    }
    private val camera = registerForActivityResult(ActivityResultContracts.TakePicturePreview()) { image ->
        if (image != null) {
            photo = jpeg(image)
            message("Selfie captured.")
        } else message("Camera capture was cancelled.")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        client = LocationClient(this)
        loginScreen()
        if (PrivateStore(this).get("cookie") != null) runAction { showAccount(client.me()) }
    }

    override fun onResume() {
        super.onResume()
        if (active && !busy) lifecycleScope.launch { runCatching { client.flush() } }
    }

    private fun message(text: String) { status.text = text }
    private fun form(title: String) {
        photo = null
        view = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 20, 24, 24) }
        val scroll = ScrollView(this).apply { isFillViewport = true; addView(view) }
        setContentView(scroll)
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { element, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            element.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        text(title, 25f)
        status = text("", 15f)
        status.accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
    }

    private fun text(value: String, size: Float = 16f) = TextView(this).apply {
        text = value; textSize = size; setPadding(0, 8, 0, 8); view.addView(this)
    }
    private fun input(label: String, type: Int = InputType.TYPE_CLASS_TEXT) = EditText(this).apply {
        hint = label; inputType = type; view.addView(this)
    }
    private fun button(label: String, task: () -> Unit) = Button(this).apply {
        text = label; setOnClickListener { if (!busy) task() }; view.addView(this)
    }
    private fun runAction(task: suspend () -> Unit) {
        if (busy) return
        busy = true
        message("Working…")
        lifecycleScope.launch {
            try { task() }
            catch (cancel: CancellationException) { throw cancel }
            catch (error: Exception) { message(error.message ?: "The request failed. Try again.") }
            finally { busy = false }
        }
    }

    private fun loginScreen() {
        active = false
        form("Founder OS · Employee sign-in")
        val email = input("CRM email", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val password = input("CRM password", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        button("Sign in") { runAction {
            val user = client.login(email.text.toString().trim(), password.text.toString())
            password.text.clear()
            showAccount(user)
        } }
    }

    private suspend fun showAccount(user: JSONObject) {
        active = true
        val config = client.config()
        if (user.optInt("locationConsentVersion") != config.getInt("consentVersion")) {
            form("Location and camera consent")
            text("We use your precise location, accuracy, Android integrity verdict and check-in camera photo to verify attendance and field visits. Active tracking starts with check-in and ends at check-out or the configured working hours. The visible shift notification stays on while tracking. Offline positions are queued for review.")
            text("Your manager and workspace owner can review evidence. Work hours: " + config.getString("start") + "–" + config.getString("end") + " " + config.getString("timezone") + ". Retention: " + config.getInt("retentionDays") + " days.")
            val agree = CheckBox(this).apply { text = "I agree to the location and camera policy."; view.addView(this) }
            button("Accept and continue") { if (agree.isChecked) runAction { client.consent(); showAccount(client.me()) } }
            button("Sign out") { runAction { signOut() } }
            return
        }
        val shift = client.shift()
        val visits = client.visits()
        form("Shift and visit verification")
        text(if (shift == null) "No active shift" else "Checked in until " + shift.optString("trackingUntil"))
        button("Register this Android device") { runAction {
            client.submit(client.report("bind"))
            message("Device registered.")
        } }
        button("Grant tracking permissions") {
            val requested = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) requested.add(Manifest.permission.POST_NOTIFICATIONS)
            permissions.launch(requested.toTypedArray())
        }
        if (shift == null) {
            val office = input("Office QR code")
            button("Scan office QR") { runAction {
                val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
                val value = GmsBarcodeScanning.getClient(this, options).startScan().await().rawValue
                check(value != null && value.matches(Regex("[0-9]+[.][A-Za-z0-9_-]{43}"))) { "This QR is not a Founder OS office code." }
                office.setText(value)
                message("Office QR captured.")
            } }
            button("Open selfie camera") { openCamera() }
            button("Check in and start tracking") { runAction {
                check(hasTrackingPermissions()) { "Grant precise location and notification access first." }
                val selfie = requireNotNull(photo) { "Capture a selfie first." }
                requireWorkingHours()
                val proof = client.report("office-in", client.fix()).put("officeCode", office.text.toString().trim())
                val result = client.submit(proof, selfie)
                startTracking(result)
                showAccount(client.me())
                message("Checked in: " + result.optJSONObject("verification")?.optString("status").orEmpty())
            } }
        } else {
            button("Resume tracking for this shift") { runAction { startTracking(shift); message("Tracking resumed.") } }
            button("Check out and stop tracking") { runAction {
                stopService(Intent(this, TrackingService::class.java))
                client.submit(client.report("shift-out"))
                showAccount(client.me())
            } }
        }
        val entries = (0 until visits.length()).map { visits.getJSONObject(it) }
        if (entries.isNotEmpty()) {
            text("Assigned field visits")
            val picker = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item,
                    entries.map { it.getString("purpose") + " · " + it.getString("status") })
                view.addView(this)
            }
            fun currentVisit() = entries[picker.selectedItemPosition.coerceAtLeast(0)].getString("id")
            val otp = input("Client verification code", InputType.TYPE_CLASS_NUMBER)
            button("Send OTP to registered client") { runAction { client.otp(currentVisit()); message("Code sent to registered client.") } }
            button("Capture visit selfie") { openCamera() }
            button("Check in to visit") { runAction {
                val selfie = requireNotNull(photo) { "Capture a selfie first." }
                check(hasLocation()) { "Grant precise location access first." }
                requireWorkingHours()
                val data = client.report("visit-in", client.fix()).put("visitId", currentVisit()).put("otp", otp.text.toString().trim())
                val result = client.submit(data, selfie); showAccount(client.me())
                message("Visit checked in: " + result.optJSONObject("checkIn")?.optJSONObject("verification")?.optString("status").orEmpty())
            } }
            button("Check out of visit") { runAction {
                client.submit(client.report("visit-out").put("visitId", currentVisit()))
                showAccount(client.me())
            } }
        }
        button("Sync queued locations") { runAction { client.flush(); message("Offline queue checked.") } }
        button("Sign out") { runAction { signOut() } }
        lifecycleScope.launch { runCatching { client.primeIntegrity() } }
    }

    private suspend fun requireWorkingHours() {
        check(!client.config().isNull("windowEndsAt")) { "Location check-in is available during configured working hours." }
    }

    private suspend fun startTracking(shift: JSONObject) {
        check(hasTrackingPermissions()) { "Grant precise location and notification access first." }
        val config = client.config()
        val end = Instant.parse(shift.getString("trackingUntil")).toEpochMilli()
        val server = Instant.parse(config.getString("serverAt")).toEpochMilli()
        check(end > server) { "The working window has ended." }
        val intent = Intent(this, TrackingService::class.java).putExtra("shift", shift.getString("id"))
            .putExtra("until", SystemClock.elapsedRealtime() + end - server)
            .putExtra("interval", config.getLong("intervalMin") * 60000L)
        ContextCompat.startForegroundService(this, intent)
    }

    private suspend fun signOut() {
        stopService(Intent(this, TrackingService::class.java))
        try { client.logout() } finally { loginScreen() }
    }
    private fun hasLocation() = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    private fun hasTrackingPermissions() = hasLocation() && (Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
    private fun openCamera() { runCatching { camera.launch(null) }.onFailure { message("A camera app is unavailable.") } }
    private fun jpeg(bitmap: Bitmap): String {
        val output = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 85, output)
        return "data:image/jpeg;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }
}
