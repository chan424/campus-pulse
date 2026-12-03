package com.rguktong.campuspulse

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** Parses college IDs such as o233434@rguktong.ac.in, r21xxxx, s22xxxx, ro23xxxx. */
object StudentId {
    private val RE = Regex("^([a-z]{1,3})(\\d{2})(\\d{3,5})@" + Regex.escape(BuildConfig.STUDENT_DOMAIN) + "$")

    data class Parsed(val id: String, val campus: String, val year: String) {
        val batch get() = campus + year
    }

    fun parse(email: String?): Parsed? {
        val m = RE.matchEntire(email?.trim()?.lowercase() ?: return null) ?: return null
        val (c, y, n) = m.destructured
        return Parsed((c + y + n).uppercase(), c.uppercase(), y)
    }
}

data class Profile(
    val uid: String,
    val email: String,
    val studentId: String,
    val name: String,
    val gender: String,
    val batch: String,
    val phone: String,
    val status: String,
    val lastSeen: Long?,
    val lat: Double?,
    val lng: Double?,
) {
    val blocked get() = status == "blocked"
}

data class Campus(
    val name: String = "RGUKT Ongole",
    val lat: Double = 15.5057,
    val lng: Double = 80.0499,
    val radius: Double = 650.0,
) {
    fun contains(lat: Double, lng: Double) = distanceM(this.lat, this.lng, lat, lng) <= radius
}

fun distanceM(aLat: Double, aLng: Double, bLat: Double, bLng: Double): Double {
    val r = Math.PI / 180
    val h = sin((bLat - aLat) * r / 2).pow(2) + cos(aLat * r) * cos(bLat * r) * sin((bLng - aLng) * r / 2).pow(2)
    return 2 * 6_371_000 * asin(sqrt(h))
}
