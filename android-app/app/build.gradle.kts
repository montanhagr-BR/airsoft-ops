import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "br.com.airsoftops"
    compileSdk = 37

    defaultConfig {
        applicationId = "br.com.airsoftops"
        minSdk = 26
        targetSdk = 37
        versionCode = 47
        versionName = "1.0.0-beta.10"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // APK instalado por fora da loja: o app se atualiza sozinho (GitHub Releases).
        buildConfigField("boolean", "SELF_UPDATE", "true")
        vectorDrawables.useSupportLibrary = true
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug").apply {
                storeFile = rootProject.file(".debug/debug.keystore")
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            }
        }
        release {
            isMinifyEnabled = false
            // Versão da Play Store: a loja cuida das atualizações (política do Google Play).
            buildConfigField("boolean", "SELF_UPDATE", "false")
            // Chave privada de envio (upload key): android-app/keystore.properties (fora do Git),
            // criado por scripts/criar-chave-play.ps1, ou as variáveis ANDROID_UPLOAD_*.
            val props = Properties()
            val propsFile = rootProject.file("keystore.properties")
            if (propsFile.exists()) propsFile.inputStream().use { props.load(it) }
            fun secret(key: String, env: String) = props.getProperty(key) ?: providers.environmentVariable(env).orNull
            val uploadStore = secret("storeFile", "ANDROID_UPLOAD_KEYSTORE")
            if (uploadStore != null) {
                signingConfig = signingConfigs.create("playUpload") {
                    storeFile = rootProject.file(uploadStore)
                    storePassword = secret("storePassword", "ANDROID_UPLOAD_STORE_PASSWORD")
                    keyAlias = secret("keyAlias", "ANDROID_UPLOAD_KEY_ALIAS")
                    keyPassword = secret("keyPassword", "ANDROID_UPLOAD_KEY_PASSWORD")
                }
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.09.00")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("com.android.billingclient:billing-ktx:8.0.0")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")

    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
}
