import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Signature de publication : renseigner keystore.properties à la racine (voir README)
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "fr.pupitre.atelier"
    compileSdk = 36
    ndkVersion = "28.2.13676358"

    defaultConfig {
        applicationId = (findProperty("appId") as String?) ?: "fr.pupitre.atelier.cinematic"
        minSdk = 24
        targetSdk = 36
        versionCode = 231
        versionName = "5.10.0"
        ndk { abiFilters += "arm64-v8a" }
        externalNativeBuild { cmake { arguments += "-DANDROID_STL=c++_shared" } }
    }

    val releaseStorePath = keystoreProps.getProperty("storeFile") ?: System.getenv("PUPITRE_KEYSTORE_PATH")
    val releaseStorePass = keystoreProps.getProperty("storePassword") ?: System.getenv("PUPITRE_KEYSTORE_PASSWORD")
    val releaseKeyAlias = keystoreProps.getProperty("keyAlias") ?: System.getenv("PUPITRE_KEY_ALIAS")
    val releaseKeyPass = keystoreProps.getProperty("keyPassword") ?: System.getenv("PUPITRE_KEY_PASSWORD")
    val hasReleaseSigning = !releaseStorePath.isNullOrBlank() && !releaseStorePass.isNullOrBlank() && !releaseKeyAlias.isNullOrBlank() && !releaseKeyPass.isNullOrBlank()

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = rootProject.file(releaseStorePath!!)
                storePassword = releaseStorePass
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPass
                keystoreProps.getProperty("storeType")?.let { storeType = it }
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("release")
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        buildConfig = true
        prefab = true
    }
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
    // CMake packages the current build. Local legacy copies would mask it.
    sourceSets.getByName("main").jniLibs.setSrcDirs(emptyList<String>())
    androidResources {
        // Les polices et scripts de l'interface ne doivent pas être compressés
        noCompress += listOf("ogg", "pseg", "flac", "wav", "woff2", "js", "css", "html")
    }
}

dependencies {
    implementation("com.google.oboe:oboe:1.9.3")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
}
