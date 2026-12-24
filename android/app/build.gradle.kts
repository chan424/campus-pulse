plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Live mode is switched on simply by dropping Firebase's google-services.json
// into android/app/. Without it the APK runs in self-contained DEMO mode.
val hasFirebase = file("google-services.json").exists()
if (hasFirebase) apply(plugin = "com.google.gms.google-services")

val ciVersion = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.rguktong.campuspulse"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.rguktong.campuspulse"
        minSdk = 26
        targetSdk = 35
        versionCode = ciVersion
        versionName = "1.0.$ciVersion"
        buildConfigField("boolean", "DEMO", (!hasFirebase).toString())
        buildConfigField("String", "STUDENT_DOMAIN", "\"rguktong.ac.in\"")
    }

    // The release key is private and never lives in this repository. Release builds read it
    // from CP_KEYSTORE (a file path) and CP_STORE_PASS. See docs/SETUP.md, "Signing key".
    // Debug builds use the Android tools' own debug key on each computer.
    val keyFile = System.getenv("CP_KEYSTORE").orEmpty()
    val keyPass = System.getenv("CP_STORE_PASS").orEmpty()
    val hasReleaseKey = keyFile.isNotBlank() && keyPass.isNotBlank()

    signingConfigs {
        if (hasReleaseKey) create("release") {
            storeFile = file(keyFile)
            storePassword = keyPass
            keyAlias = "campuspulse"
            keyPassword = keyPass
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Without a key the release APK stays unsigned, and Android refuses to install it.
            signingConfig = if (hasReleaseKey) signingConfigs.getByName("release") else null
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")

    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
}
