package com.rguktong.campuspulse.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object Palette {
    val bg = Color(0xFFF6F7FB)
    val ink = Color(0xFF0D1324)
    val ink2 = Color(0xFF5A6480)
    val ink3 = Color(0xFF8A93AB)
    val line = Color(0xFFE6E8F0)
    val accent = Color(0xFF4F46E5)
    val accentSoft = Color(0xFFEEF0FF)
    val green = Color(0xFF0F9D6B)
    val amber = Color(0xFFE08A00)
    val danger = Color(0xFFDC2F45)
}

@Composable
fun CampusTheme(content: @Composable () -> Unit) = MaterialTheme(
    colorScheme = lightColorScheme(
        primary = Palette.accent,
        onPrimary = Color.White,
        primaryContainer = Palette.accentSoft,
        secondaryContainer = Palette.accentSoft,
        onSecondaryContainer = Palette.accent,
        background = Palette.bg,
        surface = Palette.bg,
        onSurface = Palette.ink,
        error = Palette.danger,
    ),
    content = content,
)
