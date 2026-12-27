import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// nwcompat (git submodule, MIT) is built by tools/build-nwcompat.sh into
// vendor/nwcompat/dist. Its files are served from APK assets; we never edit them.
val nwcompatDir = rootProject.file("../vendor/nwcompat")
val nwcompatAssets = layout.buildDirectory.dir("generated/nwcompat-assets")

val copyNwcompat by tasks.registering(Sync::class) {
    from(nwcompatDir) {
        include("nwcompat.js", "nwcompat.css")
    }
    from(nwcompatDir.resolve("dist")) {
        include("bundle.js")
    }
    // nwcompat's own achievement list (names, descriptions, icon links): the DEEDS list when
    // the player isn't signed in to Steam (AchievementList.kt).
    from(nwcompatDir.resolve("node")) {
        include("achievements.js")
        into("omorids")
        rename { "nwcompat-achievements.js" }
    }
    from(nwcompatDir.resolve("nwcompat-loader-main.js")) {
        into("js")
        rename { "main.js" }
    }
    into(nwcompatAssets)
    doFirst {
        check(nwcompatDir.resolve("dist/bundle.js").exists()) {
            "vendor/nwcompat/dist/bundle.js missing — run tools/build-nwcompat.sh first"
        }
    }
}

android {
    namespace = "com.omorids.companion"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.omorids.companion"
        minSdk = 30
        targetSdk = 34
        versionCode = 261
        versionName = "0.7.18"
    }

    // One key for every build (debug included), so GitHub releases and builds from this PC
    // install over each other and the in-app updater can replace either. The key lives outside
    // the repo; App/keystore.properties (git-ignored) points to it. Without that file (someone
    // else building from source) Gradle's own debug key is used.
    val keyProps = rootProject.file("keystore.properties").takeIf { it.isFile }?.let { f ->
        Properties().apply { f.inputStream().use { load(it) } }
    }
    signingConfigs {
        if (keyProps != null) create("release") {
            storeFile = file(keyProps.getProperty("storeFile"))
            storePassword = keyProps.getProperty("storePassword")
            keyAlias = keyProps.getProperty("keyAlias")
            keyPassword = keyProps.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keyProps != null) signingConfig = signingConfigs.getByName("release")
        }
        debug {
            if (keyProps != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    sourceSets["main"].assets.srcDir(nwcompatAssets)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    // JavaSteam's dependencies ship the same license/version files.
    packaging {
        resources {
            excludes += setOf("META-INF/LICENSE*", "META-INF/NOTICE*", "META-INF/DEPENDENCIES", "META-INF/INDEX.LIST", "META-INF/versions/**")
            pickFirsts += setOf("META-INF/*.kotlin_module")
        }
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

tasks.named("preBuild") { dependsOn(copyNwcompat) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.4")
    implementation("androidx.activity:activity-compose:1.9.1")
    implementation("androidx.savedstate:savedstate-ktx:1.2.1")

    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")

    // Steam login + achievements without DroidDeck (PLAN 11.9 test). 1.8.0 (was 1.5.0) for the
    // CDN client + depot downloader, same as Moon-DS (PLAN, in-app download).
    implementation("in.dragonbra:javasteam:1.8.0")
    // JavaSteam lists protobuf only as a runtime dependency; our code uses its message types.
    implementation("com.google.protobuf:protobuf-java:4.31.1")
    // Game download (PLAN, in-app download step 3). Chunk decompression: JavaSteam leaves xz and
    // zstd out (Moon-DS crashed on the first chunk without xz). zstd-jni 1.5.7-12: the last AAR
    // that doesn't need compileSdk 37.
    implementation("in.dragonbra:javasteam-depotdownloader:1.8.0")
    implementation("org.tukaani:xz:1.13")
    implementation("com.github.luben:zstd-jni:1.5.7-12@aar")
    // On Android JavaSteam's CryptoHelper loads org.spongycastle's provider (crashed without it).
    implementation("com.madgag.spongycastle:prov:1.58.0.0")
    // QR code for the Steam login.
    implementation("com.google.zxing:core:3.5.3")
    // Folder access for save backups (Android's folder picker).
    implementation("androidx.documentfile:documentfile:1.0.1")
    // Unit tests on the PC (gradlew testDebugUnitTest): plain-Kotlin helpers such as GameFolders.
    testImplementation("junit:junit:4.13.2")
}
