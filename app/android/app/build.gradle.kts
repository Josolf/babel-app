import java.util.Properties
import javax.inject.Inject

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La même version que l'app Windows.
// -PversionEssai : pour essayer une mise à jour, sans toucher à ce fichier.
val version = (findProperty("versionEssai") as String?) ?: Regex("\"version\": \"([^\"]+)\"").find(file("../../src-tauri/tauri.conf.json").readText())!!.groupValues[1]
val cle = file("${System.getProperty("user.home")}/.babel/keystore.properties")

// Le moteur de l'archive, en Rust. Il faut le NDK d'Android, et une fois : rustup target add aarch64-linux-android armv7-linux-androideabi
abstract class ConstruireMoteur @Inject constructor(private val execution: ExecOperations) : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val sources: ConfigurableFileCollection
    @get:Internal abstract val crate: DirectoryProperty
    @get:Internal abstract val ndk: DirectoryProperty
    @get:OutputDirectory abstract val sortie: DirectoryProperty
    @TaskAction fun construire() {
        val windows = System.getProperty("os.name").startsWith("Windows")
        val outils = ndk.get().asFile.resolve("toolchains/llvm/prebuilt").listFiles()!!.first().resolve("bin")
        val maison = System.getProperty("user.home")
        for ((cible, clang, abi) in listOf(Triple("aarch64-linux-android", "aarch64-linux-android29-clang", "arm64-v8a"), Triple("armv7-linux-androideabi", "armv7a-linux-androideabi29-clang", "armeabi-v7a"))) {
            val c = outils.resolve(if (windows) "$clang.cmd" else clang).path; val nom = cible.replace('-', '_')
            execution.exec {
                workingDir = crate.get().asFile
                commandLine("cargo", "build", "--release", "--locked", "--quiet", "--target", cible)
                environment("CARGO_TARGET_${nom.uppercase()}_LINKER", c); environment("CC_$nom", c); environment("AR_$nom", outils.resolve(if (windows) "llvm-ar.exe" else "llvm-ar").path)
                // Des pages de 16 Ko pour les téléphones récents, et aucun chemin de ce PC dans l'APK.
                environment("CARGO_ENCODED_RUSTFLAGS", listOf("-Clink-arg=-Wl,-z,max-page-size=16384", "--remap-path-prefix=$maison${File.separator}.cargo=cargo", "--remap-path-prefix=${crate.get().asFile.resolve("../../..").canonicalPath}=babel", "--remap-path-prefix=$maison=pc").joinToString("\u001f"))
            }
            crate.get().asFile.resolve("target/$cible/release/libbabel.so").copyTo(sortie.get().asFile.resolve("$abi/libbabel.so"), overwrite = true)
        }
    }
}
val construireMoteur = tasks.register<ConstruireMoteur>("construireMoteur") {
    crate = file("../moteur")
    sources.from(fileTree("../moteur") { include("src/**", "Cargo.*") }, fileTree("../../../moteur") { include("src/**", "Cargo.*") })
    // Le plus récent des NDK installés, sauf si ANDROID_NDK_HOME en désigne un.
    ndk = System.getenv("ANDROID_NDK_HOME")?.let { file(it) } ?: androidComponents.sdkComponents.sdkDirectory.get().asFile.resolve("ndk").listFiles()?.maxByOrNull { it.name.substringBefore('.').toInt() } ?: error("Installer le NDK d'Android : voir docs/DEVELOPPER.md.")
}
androidComponents { onVariants { it.sources.jniLibs?.addGeneratedSourceDirectory(construireMoteur, ConstruireMoteur::sortie) } }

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
    // Compressé dans l'APK, extrait à l'installation pour le seul processeur du téléphone : plus léger à télécharger et une fois installé.
    packaging { jniLibs { useLegacyPackaging = true } }
    buildFeatures { buildConfig = true }
}

kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
