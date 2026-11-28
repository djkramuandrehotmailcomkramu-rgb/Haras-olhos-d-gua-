plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "br.carlauncher"
    compileSdk = 34
    defaultConfig {
        applicationId = "br.carlauncher"
        minSdk = 21          // roda em multimídias Android 5.0+
        targetSdk = 28       // targetSdk baixo evita restrições em head units antigas
        versionCode = 1
        versionName = "1.0"
    }
    buildTypes {
        release { isMinifyEnabled = true; isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt")) 
            signingConfig = signingConfigs.getByName("debug") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
