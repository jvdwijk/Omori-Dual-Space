plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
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
        versionCode = 122
        versionName = "0.5.12"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    sourceSets["main"].assets.srcDir(nwcompatAssets)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.14"
    }

    // JavaSteam's dependencies ship the same license/version files.
    packaging {
        resources {
            excludes += setOf("META-INF/LICENSE*", "META-INF/NOTICE*", "META-INF/DEPENDENCIES", "META-INF/INDEX.LIST", "META-INF/versions/**")
            pickFirsts += setOf("META-INF/*.kotlin_module")
        }
    }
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

    // Steam login + achievements without DroidDeck (PLAN 11.9 test). 1.5.0 = the last JavaSteam
    // built with Kotlin 1.9 (1.5.1+ need Kotlin 2.x, this app is on 1.9.24).
    implementation("in.dragonbra:javasteam:1.5.0")
    // JavaSteam lists protobuf only as a runtime dependency; our code uses its message types.
    implementation("com.google.protobuf:protobuf-java:4.26.1")
    // On Android JavaSteam's CryptoHelper loads org.spongycastle's provider (crashed without it).
    implementation("com.madgag.spongycastle:prov:1.58.0.0")
    // QR code for the Steam login.
    implementation("com.google.zxing:core:3.5.3")
    // Folder access for save backups (Android's folder picker).
    implementation("androidx.documentfile:documentfile:1.0.1")
}
