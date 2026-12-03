package com.rguktong.campuspulse

import android.app.Activity
import android.content.Context
import android.os.Build
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.tasks.await

class NotAStudentException(email: String?) :
    Exception(
        if (email?.endsWith("@" + BuildConfig.STUDENT_DOMAIN) == true) "$email isn't a student ID account."
        else "Please use your @${BuildConfig.STUDENT_DOMAIN} college account${email?.let { " (not $it)" } ?: ""}."
    )

/** Everything the app needs from a server. Firebase in live builds, local storage in demo builds. */
interface Backend {
    val signedInEmail: String?
    suspend fun signIn(activity: Activity, demoEmail: String? = null)
    suspend fun signOut(context: Context)
    suspend fun loadProfile(): Profile?
    suspend fun register(name: String, gender: String, phone: String): Profile
    suspend fun campus(): Campus
    suspend fun uploadLocation(lat: Double, lng: Double, acc: Float, inCampus: Boolean)

    companion object {
        @Volatile private var instance: Backend? = null
        fun get(context: Context): Backend = instance ?: synchronized(this) {
            instance ?: (if (BuildConfig.DEMO) DemoBackend(context.applicationContext) else FirebaseBackend(context.applicationContext))
                .also { instance = it }
        }
    }
}

private val deviceName get() = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}"

class FirebaseBackend(private val app: Context) : Backend {
    private val auth = FirebaseAuth.getInstance()
    private val db = FirebaseFirestore.getInstance()
    private fun me() = db.collection("users").document(auth.currentUser?.uid ?: error("Not signed in"))

    override val signedInEmail get() = auth.currentUser?.email

    override suspend fun signIn(activity: Activity, demoEmail: String?) {
        val clientIdRes = app.resources.getIdentifier("default_web_client_id", "string", app.packageName)
        require(clientIdRes != 0) { "Firebase is not configured (default_web_client_id missing)." }
        val option = GetSignInWithGoogleOption.Builder(app.getString(clientIdRes))
            .setHostedDomainFilter(BuildConfig.STUDENT_DOMAIN)
            .build()
        val result = CredentialManager.create(activity)
            .getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build())
        val cred = result.credential
        require(cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) { "Unexpected credential type" }
        val google = GoogleIdTokenCredential.createFrom(cred.data)
        val user = auth.signInWithCredential(GoogleAuthProvider.getCredential(google.idToken, null)).await().user
        if (StudentId.parse(user?.email) == null) {
            val email = user?.email
            signOut(activity)
            throw NotAStudentException(email)
        }
    }

    override suspend fun signOut(context: Context) {
        auth.signOut()
        runCatching { CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest()) }
    }

    override suspend fun loadProfile(): Profile? {
        val uid = auth.currentUser?.uid ?: return null
        val d = me().get().await()
        if (!d.exists()) return null
        val loc = d.get("lastLocation") as? Map<*, *>
        return Profile(
            uid = uid,
            email = d.getString("email").orEmpty(),
            studentId = d.getString("studentId").orEmpty(),
            name = d.getString("name").orEmpty(),
            gender = d.getString("gender").orEmpty(),
            batch = d.getString("batch").orEmpty(),
            phone = d.getString("phone").orEmpty(),
            status = d.getString("status") ?: "active",
            lastSeen = d.getTimestamp("lastSeen")?.toDate()?.time,
            lat = (loc?.get("lat") as? Number)?.toDouble(),
            lng = (loc?.get("lng") as? Number)?.toDouble(),
        )
    }

    override suspend fun register(name: String, gender: String, phone: String): Profile {
        val email = auth.currentUser?.email
        val p = StudentId.parse(email) ?: throw NotAStudentException(email)
        me().set(
            mapOf(
                "email" to email!!.lowercase(), "studentId" to p.id, "batch" to p.batch, "campusCode" to p.campus,
                "name" to name, "gender" to gender, "phone" to phone, "status" to "active",
                "createdAt" to FieldValue.serverTimestamp(), "device" to deviceName, "appVersion" to BuildConfig.VERSION_NAME,
            )
        ).await()
        return loadProfile()!!
    }

    override suspend fun campus(): Campus {
        val d = runCatching { db.collection("config").document("campus").get().await() }.getOrNull()
        val def = Campus()
        if (d == null || !d.exists()) return def
        return Campus(
            name = d.getString("name") ?: def.name,
            lat = d.getDouble("lat") ?: def.lat,
            lng = d.getDouble("lng") ?: def.lng,
            radius = d.getDouble("radius") ?: def.radius,
        )
    }

    override suspend fun uploadLocation(lat: Double, lng: Double, acc: Float, inCampus: Boolean) {
        me().set(
            mapOf(
                "lastLocation" to mapOf("lat" to lat, "lng" to lng, "acc" to acc.toDouble()),
                "lastSeen" to FieldValue.serverTimestamp(), "inCampus" to inCampus,
                "device" to deviceName, "appVersion" to BuildConfig.VERSION_NAME,
            ),
            SetOptions.merge(),
        ).await()
    }
}

/** Demo build: no server. Accepts a typed college email and keeps everything on the phone. */
class DemoBackend(app: Context) : Backend {
    private val prefs = app.getSharedPreferences("demo_backend", Context.MODE_PRIVATE)

    override val signedInEmail get() = prefs.getString("email", null)

    override suspend fun signIn(activity: Activity, demoEmail: String?) {
        if (StudentId.parse(demoEmail) == null) throw NotAStudentException(demoEmail?.trim()?.lowercase())
        prefs.edit().putString("email", demoEmail!!.trim().lowercase()).apply()
    }

    override suspend fun signOut(context: Context) { prefs.edit().clear().apply() }

    override suspend fun loadProfile(): Profile? {
        val email = signedInEmail ?: return null
        val name = prefs.getString("name", null) ?: return null
        val p = StudentId.parse(email)!!
        return Profile(
            uid = "demo", email = email, studentId = p.id, name = name, gender = prefs.getString("gender", "")!!,
            batch = p.batch, phone = prefs.getString("phone", "")!!, status = "active",
            lastSeen = prefs.getLong("lastSeen", 0).takeIf { it > 0 },
            lat = prefs.getString("lat", null)?.toDouble(), lng = prefs.getString("lng", null)?.toDouble(),
        )
    }

    override suspend fun register(name: String, gender: String, phone: String): Profile {
        prefs.edit().putString("name", name).putString("gender", gender).putString("phone", phone).apply()
        return loadProfile()!!
    }

    override suspend fun campus() = Campus()

    override suspend fun uploadLocation(lat: Double, lng: Double, acc: Float, inCampus: Boolean) {
        prefs.edit().putLong("lastSeen", System.currentTimeMillis())
            .putString("lat", lat.toString()).putString("lng", lng.toString()).apply()
    }
}
