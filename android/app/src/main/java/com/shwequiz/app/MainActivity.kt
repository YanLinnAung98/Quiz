package com.shwequiz.app

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.max

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private var mainFrameFailed = false

    // Predictive back (default at targetSdk 36): this callback stays disabled
    // unless the WebView can really go back, so the system back-to-home
    // animation plays when back would exit the app. When enabled, back
    // navigates web history instead.
    private val backCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() {
            webView.goBack()
        }
    }

    private fun updateBackCallback() {
        backCallback.isEnabled = ::webView.isInitialized && webView.canGoBack() &&
            webView.url?.startsWith("file:///android_asset") != true
    }

    private fun hideSystemBars() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Fullscreen immersive, edge-to-edge (enforced at targetSdk 35+;
        // status/nav bars swipe to show transiently).
        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemBars()

        webView = WebView(this)
        webView.layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )

        // Root wrapper carries insets padding (WebView itself does not
        // reliably honor padding): display-cutout padding keeps game UI out
        // from under a notch/camera in any orientation (large screens ignore
        // the portrait lock at targetSdk 36), and IME padding keeps web
        // inputs visible above the keyboard, since adjustResize alone does
        // not resize the window when decorFitsSystemWindows is false.
        val root = FrameLayout(this)
        root.setBackgroundColor(0xFF0D0B2E.toInt())
        root.addView(webView)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(
                cutout.left,
                cutout.top,
                cutout.right,
                max(cutout.bottom, ime.bottom)
            )
            insets
        }
        setContentView(root)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            userAgentString = userAgentString + " ShweQuizAndroid/1.1"
        }
        webView.setBackgroundColor(0xFF0D0B2E.toInt())
        WebView.setWebContentsDebuggingEnabled(false)

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                val host = url.host ?: return true
                // Keep game + live server inside app; external links open browser
                return if (host == "yanlinnaung98.github.io" ||
                    host.endsWith("workers.dev")
                ) {
                    false
                } else {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url.toString())))
                    true
                }
            }

            override fun onReceivedError(
                view: WebView, request: WebResourceRequest, error: WebResourceError
            ) {
                if (request.isForMainFrame && !mainFrameFailed) {
                    mainFrameFailed = true
                    view.loadUrl("file:///android_asset/offline.html")
                }
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (url.startsWith(GAME_URL)) mainFrameFailed = false
                updateBackCallback()
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                updateBackCallback()
            }
        }

        onBackPressedDispatcher.addCallback(this, backCallback)

        val startUrl = intent?.data?.toString()?.takeIf { it.startsWith(GAME_URL) } ?: GAME_URL
        if (savedInstanceState == null) {
            webView.loadUrl(startUrl)
        } else {
            webView.restoreState(savedInstanceState)
        }
        updateBackCallback()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        // Immersive mode is dropped after dialogs/keyboard; restore it.
        if (hasFocus) hideSystemBars()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() { super.onPause(); webView.onPause() }
    override fun onResume() { super.onResume(); webView.onResume() }

    override fun onDestroy() {
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        const val GAME_URL = "https://yanlinnaung98.github.io/Quiz/"
    }
}
