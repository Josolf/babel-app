import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La même version que l'app Windows.
// -PversionEssai : pour essayer une mise à jour, sans toucher à ce fichier.
val version = (findProperty("versionEssai") as String?) ?: Regex("\"version\": \"([^\"]+)\"").find(file("../../src-tauri/tauri.conf.json").readText())!!.groupValues[1]
val cle = file("${System.getProperty("user.home")}/.babel/keystore.properties")

android {
    namespace = "io.github.josolf.babel"
    compileSdk = 34
    defaultConfig {
        applicationId = "io.github.josolf.babel"
        minSdk = 29
        targetSdk = 34
        versionName = version
        buildConfigField("String", "API", "\"https://api.github.com\"")
        buildConfigField("String", "ENVOI", "\"https://uploads.github.com\"")
        buildConfigField("boolean", "ESSAI", "false")
        buildConfigField("String", "MAJ", "\"https://github.com/Josolf/babel-app/releases/latest/download/latest.json\"")
        versionCode = version.split(".").fold(0) { n, x -> n * 100 + x.toInt() }
    }
    // La clé de signature reste hors du dépôt. Sans elle, l'APK est signé avec la clé de débogage du PC.
    signingConfigs {
        if (cle.isFile) create("release") {
            val p = Properties().apply { cle.inputStream().use { load(it) } }
            storeFile = file(p.getProperty("storeFile"))
            storePassword = p.getProperty("storePassword")
            keyAlias = p.getProperty("keyAlias")
            keyPassword = p.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "regles.pro")
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
        // La même app, à côté de la vraie, reliée au faux GitHub de tests/telephone.mjs.
        create("essai") {
            initWith(getByName("release"))
            applicationIdSuffix = ".essai"
            signingConfig = signingConfigs.getByName("debug")
            buildConfigField("String", "API", "\"http://127.0.0.1:18099\"")
            buildConfigField("String", "ENVOI", "\"http://127.0.0.1:18099\"")
            buildConfigField("boolean", "ESSAI", "true")
            buildConfigField("String", "MAJ", "\"http://127.0.0.1:18099/maj/latest.json\"")
            matchingFallbacks += "release"
        }
    }
    // L'interface vient telle quelle de « npm run build ».
    sourceSets.getByName("main").assets.srcDir("../../dist")
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { buildConfig = true }
}

kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
