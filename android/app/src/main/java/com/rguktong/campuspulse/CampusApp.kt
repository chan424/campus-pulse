package com.rguktong.campuspulse

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import android.app.Activity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class CampusApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Re-arm the periodic sync on every process start (survives updates & reboots via WorkManager).
        if (Backend.get(this).signedInEmail != null) LocationSync.schedule(this)
    }
}

sealed interface Screen {
    data object Loading : Screen
    data class SignIn(val error: String? = null, val busy: Boolean = false) : Screen
    data class Register(val email: String, val id: StudentId.Parsed, val busy: Boolean = false, val error: String? = null) : Screen
    data class Home(val profile: Profile) : Screen
    data class Blocked(val profile: Profile) : Screen
}

class MainViewModel(private val app: Application) : AndroidViewModel(app) {
    private val backend = Backend.get(app)
    private val _screen = MutableStateFlow<Screen>(Screen.Loading)
    val screen = _screen.asStateFlow()

    init { refresh() }

    fun refresh() = viewModelScope.launch {
        val email = backend.signedInEmail
        if (email == null) { _screen.value = Screen.SignIn(); return@launch }
        try {
            val profile = backend.loadProfile()
            _screen.value = when {
                profile == null -> StudentId.parse(email)?.let { Screen.Register(email, it) } ?: Screen.SignIn(NotAStudentException(email).message)
                profile.blocked -> { LocationSync.cancel(app); Screen.Blocked(profile) }
                else -> { LocationSync.schedule(app); Screen.Home(profile) }
            }
        } catch (e: Exception) {
            // Offline on launch: keep the student signed in, show a retry-able sign-in error.
            _screen.value = Screen.SignIn("Couldn't reach the server. Check your internet and try again.")
        }
    }

    fun signIn(activity: Activity, demoEmail: String?) = viewModelScope.launch {
        _screen.value = Screen.SignIn(busy = true)
        try {
            backend.signIn(activity, demoEmail)
            refresh()
        } catch (e: Exception) {
            val msg = when {
                e is NotAStudentException -> e.message
                e.javaClass.simpleName.contains("Cancellation") -> null
                e.javaClass.simpleName.contains("NoCredential") -> "No Google account found. Add your @${BuildConfig.STUDENT_DOMAIN} account to this phone in Settings → Accounts."
                else -> e.message ?: "Sign-in failed"
            }
            _screen.value = Screen.SignIn(msg)
        }
    }

    fun register(name: String, gender: String, phone: String) = viewModelScope.launch {
        val cur = _screen.value as? Screen.Register ?: return@launch
        _screen.value = cur.copy(busy = true, error = null)
        try {
            backend.register(name.trim(), gender, phone.trim())
            refresh()
        } catch (e: Exception) {
            _screen.value = cur.copy(busy = false, error = e.message ?: "Registration failed")
        }
    }

    fun signOut() = viewModelScope.launch {
        LocationSync.cancel(app)
        backend.signOut(app)
        _screen.value = Screen.SignIn()
    }
}
