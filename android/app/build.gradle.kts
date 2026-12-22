plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun quoted(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
val crmUrl = providers.environmentVariable("CRM_ANDROID_BASE_URL").orElse("")
val projectNumber = providers.environmentVariable("CRM_PLAY_CLOUD_PROJECT_NUMBER").orElse("0")
val packageId = providers.environmentVariable("LOCATION_ANDROID_PACKAGE").orElse("com.founderos.crm.location")

android {
    namespace = "com.founderos.crm.location"
    compileSdk = 35
    defaultConfig {
        applicationId = packageId.get()
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "CRM_URL", quoted(crmUrl.get().trimEnd('/')))
        buildConfigField("long", "PLAY_PROJECT_NUMBER", projectNumber.get().toLong().toString() + "L")
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.fragment:fragment:1.8.5")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("com.google.android.play:integrity:1.4.0")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
}
