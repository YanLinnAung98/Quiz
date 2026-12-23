plugins {
    // AGP 8.11.1: supports compileSdk 36 (max API 36), needs Gradle 8.13+ and JDK 17.
    id("com.android.application") version "8.11.1" apply false
    // Kotlin 2.2.21: tested with Gradle up to 8.14 and AGP up to 8.11.1.
    id("org.jetbrains.kotlin.android") version "2.2.21" apply false
}
