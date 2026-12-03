package com.rguktong.campuspulse

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.format.DateUtils
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.rguktong.campuspulse.ui.CampusTheme
import com.rguktong.campuspulse.ui.Palette
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CampusTheme {
                val vm: MainViewModel = viewModel()
                val screen by vm.screen.collectAsStateWithLifecycle()
                Surface(Modifier.fillMaxSize(), color = Palette.bg) {
                    AnimatedContent(screen, contentKey = { it::class }, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "screen") { s ->
                        when (s) {
                            Screen.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Palette.accent) }
                            is Screen.SignIn -> SignInScreen(s) { email -> vm.signIn(this@MainActivity, email) }
                            is Screen.Register -> RegisterScreen(s, vm::register)
                            is Screen.Home -> HomeScreen(s.profile, onSignOut = vm::signOut)
                            is Screen.Blocked -> BlockedScreen(s.profile, onRetry = vm::refresh, onSignOut = vm::signOut)
                        }
                    }
                }
            }
        }
    }
}

// ───────────────────────────── shared bits

@Composable
private fun Page(content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.fillMaxSize().systemBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 18.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
    content = content,
)

@Composable
private fun Logo(size: Int = 64) = Box(
    Modifier.size(size.dp).clip(RoundedCornerShape((size * 0.31).dp))
        .background(Brush.linearGradient(listOf(Color(0xFF6D64FF), Palette.accent, Color(0xFF2B23B8)))),
    contentAlignment = Alignment.Center,
) { Icon(Icons.Rounded.Timeline, null, tint = Color.White, modifier = Modifier.size((size * 0.55).dp)) }

@Composable
private fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Column(
    modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).border(1.dp, Palette.line, RoundedCornerShape(20.dp)).padding(16.dp),
    content = content,
)

@Composable
private fun PrimaryButton(text: String, enabled: Boolean = true, busy: Boolean = false, onClick: () -> Unit) = Button(
    onClick, enabled = enabled && !busy, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp),
    colors = ButtonDefaults.buttonColors(containerColor = Palette.accent),
) {
    if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
    else Text(text, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
}

@Composable
private fun ErrorText(msg: String?) {
    if (msg != null) Text(msg, color = Palette.danger, fontSize = 13.sp, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
}

// ───────────────────────────── sign in

@Composable
private fun SignInScreen(s: Screen.SignIn, onSignIn: (String?) -> Unit) = Page {
    Spacer(Modifier.height(40.dp))
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Logo(76)
        Text("Campus Pulse", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = Palette.ink)
        Text("RGUKT Ongole student presence.\nSign in once with your college account.", color = Palette.ink2, textAlign = TextAlign.Center)
    }
    Spacer(Modifier.height(48.dp))
    if (BuildConfig.DEMO) {
        var email by remember { mutableStateOf("") }
        Surface(color = Palette.accentSoft, shape = RoundedCornerShape(14.dp)) {
            Text("Demo build — type any college email, e.g. o233434@rguktong.ac.in", Modifier.padding(12.dp), fontSize = 13.sp, color = Palette.ink2)
        }
        OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("College email") }, singleLine = true,
            shape = RoundedCornerShape(14.dp), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
        PrimaryButton("Continue", busy = s.busy) { onSignIn(email) }
    } else {
        OutlinedButton(
            { onSignIn(null) }, Modifier.fillMaxWidth().height(56.dp), enabled = !s.busy, shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, Palette.line), colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White, contentColor = Palette.ink),
        ) {
            if (s.busy) CircularProgressIndicator(Modifier.size(22.dp), color = Palette.accent, strokeWidth = 2.5.dp)
            else {
                Text("G", fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, color = Color(0xFF4285F4))
                Spacer(Modifier.width(12.dp)); Text("Continue with Google", fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            }
        }
    }
    ErrorText(s.error)
    Text("Only @${BuildConfig.STUDENT_DOMAIN} student accounts", color = Palette.ink3, fontSize = 12.sp, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
}

// ───────────────────────────── register

@Composable
private fun RegisterScreen(s: Screen.Register, onRegister: (String, String, String) -> Unit) = Page {
    var name by rememberSaveable { mutableStateOf("") }
    var gender by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var consent by rememberSaveable { mutableStateOf(false) }
    val phoneOk = phone.isBlank() || phone.filter(Char::isDigit).length == 10
    val valid = name.trim().length >= 3 && gender.isNotEmpty() && consent && phoneOk

    Text("Welcome! 👋", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Palette.ink)
    Text("One-time registration. Takes 20 seconds.", color = Palette.ink2)
    ReadOnly("College email", s.email)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f)) { ReadOnly("Student ID", s.id.id) }
        Box(Modifier.width(110.dp)) { ReadOnly("Batch", s.id.batch) }
    }
    OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), label = { Text("Full name (as in college records)") },
        singleLine = true, shape = RoundedCornerShape(14.dp))
    Text("Gender", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Palette.ink2)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        listOf("Male" to "👦  Boy", "Female" to "👧  Girl").forEach { (v, label) ->
            val on = gender == v
            Box(
                Modifier.weight(1f).height(54.dp).clip(RoundedCornerShape(14.dp))
                    .background(if (on) Palette.accentSoft else Color.White)
                    .border(1.5.dp, if (on) Palette.accent else Palette.line, RoundedCornerShape(14.dp))
                    .clickable { gender = v },
                contentAlignment = Alignment.Center,
            ) { Text(label, fontWeight = FontWeight.SemiBold, color = if (on) Palette.accent else Palette.ink) }
        }
    }
    OutlinedTextField(phone, { phone = it.take(14) }, Modifier.fillMaxWidth(), label = { Text("Phone (optional)") }, singleLine = true,
        isError = !phoneOk, shape = RoundedCornerShape(14.dp), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
    Row(
        Modifier.clip(RoundedCornerShape(14.dp)).background(Color.White).border(1.dp, Palette.line, RoundedCornerShape(14.dp))
            .clickable { consent = !consent }.padding(12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Checkbox(consent, { consent = it }, colors = CheckboxDefaults.colors(checkedColor = Palette.accent))
        Text("I agree to share this phone's location with RGUKT Ongole administration for campus presence and safety. " +
            "Only authorised admins can see it, and it stops when I sign out.", fontSize = 13.sp, color = Palette.ink2, modifier = Modifier.padding(top = 12.dp))
    }
    ErrorText(s.error)
    PrimaryButton("Register", enabled = valid, busy = s.busy) { onRegister(name, gender, phone) }
}

@Composable
private fun ReadOnly(label: String, value: String) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Palette.ink2)
    Text(value, Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color(0xFFEFF0F6)).padding(14.dp),
        fontFamily = FontFamily.Monospace, fontSize = 14.sp, color = Palette.ink2, maxLines = 1)
}

// ───────────────────────────── home

@SuppressLint("BatteryLife")
@Composable
private fun HomeScreen(p: Profile, onSignOut: () -> Unit) = Page {
    val ctx = LocalContext.current
    var fg by remember { mutableStateOf(LocationSync.hasForeground(ctx)) }
    var bg by remember { mutableStateOf(LocationSync.hasBackground(ctx)) }
    var battery by remember { mutableStateOf(LocationSync.batteryUnrestricted(ctx)) }
    var tick by remember { mutableIntStateOf(0) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        fg = LocationSync.hasForeground(ctx); bg = LocationSync.hasBackground(ctx); battery = LocationSync.batteryUnrestricted(ctx)
        if (fg) LocationSync.syncNow(ctx)
    }
    LaunchedEffect(Unit) { while (true) { delay(5_000); tick++ } }
    val bgLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { bg = it; LocationSync.syncNow(ctx) }
    val fgLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        fg = r.values.any { it }; if (fg) LocationSync.syncNow(ctx)
    }

    Column {
        Text("Signed in", color = Palette.ink3, fontSize = 13.sp)
        Text("Hi, ${p.name.substringBefore(' ')}", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = Palette.ink)
    }
    // ID card
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(Palette.accent, Color(0xFF2B23B8)))).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column { CardLabel("Student"); Text(p.name, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold) }
        Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            listOf("ID" to p.studentId, "Batch" to p.batch, "Gender" to if (p.gender == "Male") "Boy" else "Girl").forEach { (k, v) ->
                Column { CardLabel(k); Text(v, color = Color.White, fontFamily = FontFamily.Monospace, fontSize = 14.sp) }
            }
        }
    }
    // presence
    val last = remember(tick) { LocationSync.lastSync(ctx) }
    val inCampus = remember(tick) { LocationSync.lastInCampus(ctx) }
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            val color = when { !fg -> Palette.danger; inCampus == true -> Palette.green; inCampus == false -> Palette.amber; else -> Palette.ink3 }
            Box(Modifier.size(52.dp).clip(CircleShape).background(color.copy(alpha = .14f)), contentAlignment = Alignment.Center) {
                Box(Modifier.size(16.dp).clip(CircleShape).background(color))
            }
            Column {
                Text(
                    when { !fg -> "Location is off"; inCampus == true -> "You're on campus"; inCampus == false -> "You're off campus"; else -> "Getting your location…" },
                    fontWeight = FontWeight.Bold, fontSize = 17.sp, color = Palette.ink,
                )
                Text(
                    if (last > 0) "Shared " + DateUtils.getRelativeTimeSpanString(last, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS) else "Not shared yet",
                    color = Palette.ink2, fontSize = 13.sp,
                )
            }
        }
    }
    // setup checklist
    Panel {
        Text("Setup", fontWeight = FontWeight.Bold, color = Palette.ink, modifier = Modifier.padding(bottom = 4.dp))
        CheckRow(Icons.Rounded.LocationOn, "Location permission", fg, "Allow") {
            fgLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
        }
        CheckRow(Icons.Rounded.Sync, "Allow all the time", bg, "Fix", enabled = fg) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                // Android 11+ only grants this from the Settings page.
                ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")))
            } else bgLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        }
        CheckRow(Icons.Rounded.BatteryChargingFull, "Unrestricted battery", battery, "Fix") {
            ctx.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}")))
        }
        if (fg && !bg && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
            Text("Tap Fix → Permissions → Location → \"Allow all the time\".", fontSize = 12.sp, color = Palette.ink2, modifier = Modifier.padding(top = 6.dp))
    }
    Text(
        if (fg && bg) "That's it — you can close the app. It keeps working in the background." else "Finish setup so your presence keeps updating when the app is closed.",
        color = Palette.ink2, fontSize = 13.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
    )
    OutlinedButton({ LocationSync.syncNow(ctx) }, Modifier.fillMaxWidth(), enabled = fg, shape = RoundedCornerShape(14.dp)) {
        Icon(Icons.Rounded.MyLocation, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Share location now")
    }
    TextButton(onSignOut, Modifier.fillMaxWidth()) { Text("Sign out", color = Palette.ink2) }
}

@Composable
private fun CardLabel(t: String) = Text(t.uppercase(), color = Color.White.copy(alpha = .7f), fontSize = 11.sp, letterSpacing = 1.sp)

@Composable
private fun CheckRow(icon: ImageVector, label: String, ok: Boolean, action: String, enabled: Boolean = true, onFix: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = if (ok) Palette.green else Palette.ink3, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        Text(label, Modifier.weight(1f), color = Palette.ink, fontSize = 14.sp)
        if (ok) Icon(Icons.Rounded.CheckCircle, "Done", tint = Palette.green)
        else FilledTonalButton(onFix, enabled = enabled, contentPadding = PaddingValues(horizontal = 14.dp)) { Text(action) }
    }
}

// ───────────────────────────── blocked

@Composable
private fun BlockedScreen(p: Profile, onRetry: () -> Unit, onSignOut: () -> Unit) = Page {
    Spacer(Modifier.height(60.dp))
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(72.dp).clip(CircleShape).background(Palette.danger.copy(alpha = .12f)), contentAlignment = Alignment.Center) {
            Icon(Icons.Rounded.Block, null, tint = Palette.danger, modifier = Modifier.size(36.dp))
        }
        Text("Account on hold", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Palette.ink)
        Text("${p.studentId} has been paused by the administration.\nPlease contact the NCS office.", color = Palette.ink2, textAlign = TextAlign.Center)
    }
    Spacer(Modifier.height(40.dp))
    PrimaryButton("Check again", onClick = onRetry)
    TextButton(onSignOut, Modifier.fillMaxWidth()) { Text("Sign out", color = Palette.ink2) }
}
