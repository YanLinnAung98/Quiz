plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.shwequiz.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.shwequiz.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.2"
    }
    /* v36 signed release: keystore path/passwords come ONLY from
       environment variables (GitHub Secrets in CI). No key or
       password is ever committed. Without the env vars the release
       build stays unsigned (local debug builds unaffected). */
    signingConfigs {
        create("release") {
            val ksPath = System.getenv("SHWEQUIZ_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("SHWEQUIZ_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("SHWEQUIZ_KEY_ALIAS")
                keyPassword = System.getenv("SHWEQUIZ_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (!System.getenv("SHWEQUIZ_KEYSTORE_PATH").isNullOrBlank())
                signingConfig = signingConfigs.getByName("release")
        }
        debug { }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    // No native libraries in this app; keep any dependency .so uncompressed
    // and page-aligned for 16 KB page-size devices.
    packaging { jniLibs { useLegacyPackaging = false } }
}
dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.13.0")
}
