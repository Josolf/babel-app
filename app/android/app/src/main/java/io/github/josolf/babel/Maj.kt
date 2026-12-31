package io.github.josolf.babel

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.CompletableFuture

/** Le seul endroit d'où un APK peut venir. */
private val SOURCE = if (BuildConfig.ESSAI) "http://127.0.0.1:18099/maj/" else "https://github.com/Josolf/babel-app/releases/download/"

/** La mise à jour de l'app : chercher, télécharger et vérifier, puis passer la main à l'installateur d'Android. */
class Maj(private val app: Principale, private val gh: Github) {
    private val fichier = File(app.cacheDir, "maj/Babel.apk")
    private val moi: PackageInfo = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_SIGNING_CERTIFICATES)

    /** La fiche de la dernière version. Demandée sans jeton : elle est publique. */
    private fun fiche(): JSONObject {
        val c = gh.demander(BuildConfig.MAJ, "application/json", avecJeton = false)
        if (c.responseCode != 200) { c.disconnect(); throw Erreur("autre", "majIllisible") }
        return try { JSONObject(String(c.inputStream.use { it.readBytes() })) } catch (_: JSONException) { throw Erreur("autre", "majIllisible") }
    }
    private fun numero(v: String) = v.split(".").let { p -> if (p.size == 3 && p.all { it.toIntOrNull() in 0..99 }) p.fold(0L) { n, x -> n * 100 + x.toInt() } else throw Erreur("autre", "majIllisible") }

    fun chercher(): JSONObject? {
        val f = fiche(); val version = f.optString("version")
        if (numero(version) <= moi.longVersionCode || !f.has("android")) return null
        return JSONObject().put("version", version).put("notes", f.optString("notes"))
    }

    fun telecharger(suivi: (Long, Long) -> Unit) {
        val a = fiche().optJSONObject("android") ?: throw Erreur("autre", "majIllisible")
        val url = a.optString("url"); val taille = a.optLong("taille", -1)
        if (!url.startsWith(SOURCE) || taille !in 1..(200L shl 20)) throw Erreur("corrompu", "majRefusee")
        fichier.parentFile!!.mkdirs(); fichier.delete()
        try {
            val c = gh.demander(url, "application/octet-stream", avecJeton = false)
            if (c.responseCode != 200) { c.disconnect(); throw Erreur("autre", "majIllisible") }
            val somme = MessageDigest.getInstance("SHA-256"); val tampon = ByteArray(1 shl 16); var recu = 0L
            c.inputStream.use { e -> fichier.outputStream().use { s ->
                while (true) {
                    val n = e.read(tampon); if (n < 0) break
                    recu += n; if (recu > taille) throw Erreur("corrompu", "majRefusee")
                    s.write(tampon, 0, n); somme.update(tampon, 0, n); suivi(recu, taille)
                }
            } }
            if (recu != taille) throw Erreur("hors_ligne", "telechargementCoupe")
            if (hexa(somme.digest()) != a.optString("sha256")) throw Erreur("corrompu", "majRefusee")
            controler()
        } catch (e: IOException) { fichier.delete(); throw Erreur("hors_ligne", "telechargementCoupe") } catch (e: Erreur) { fichier.delete(); throw e }
    }

    /** Même app, même signature, version plus récente. Android le vérifie aussi : ici, le refus est expliqué avant d'ouvrir l'installateur. */
    private fun controler() {
        val p = app.packageManager.getPackageArchiveInfo(fichier.path, PackageManager.GET_SIGNING_CERTIFICATES)
        if (p == null || p.packageName != app.packageName || p.longVersionCode <= moi.longVersionCode) throw Erreur("corrompu", "majRefusee")
        // Certains Android ne lisent pas la signature d'un fichier : l'installateur tranchera.
        val sienne = p.signingInfo?.apkContentsSigners?.toSet() ?: return
        if (sienne != moi.signingInfo?.apkContentsSigners?.toSet()) throw Erreur("corrompu", "majRefusee")
    }

    /** Ne rend la main qu'en cas d'échec ou d'abandon : sinon, Android remplace l'app. */
    fun installer() {
        if (!fichier.isFile) throw Erreur("autre", "majIllisible")
        if (!app.packageManager.canRequestPackageInstalls()) {
            app.lancer(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.packageName}")))
            throw Erreur("autorisation", "majAutorisation")
        }
        val attente = CompletableFuture<Erreur?>(); SuiteMaj.attente = attente
        val i = app.packageManager.packageInstaller
        val numero = i.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(app.packageName); setSize(fichier.length()) })
        i.openSession(numero).use { s ->
            s.openWrite("babel", 0, fichier.length()).use { o -> fichier.inputStream().use { it.copyTo(o) }; s.fsync(o) }
            val drapeaux = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            s.commit(PendingIntent.getBroadcast(app, numero, Intent(app, SuiteMaj::class.java), drapeaux).intentSender)
        }
        attente.get()?.let { throw it }
    }
}

/** Les nouvelles de l'installateur. Fermé aux autres apps : lui seul peut faire ouvrir sa fenêtre de confirmation. */
class SuiteMaj : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (val s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION") val suite = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                try { c.startActivity(suite!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { attente?.complete(Erreur("autre", "majRatee", e.javaClass.simpleName)) }
            }
            PackageInstaller.STATUS_SUCCESS -> attente?.complete(null)
            PackageInstaller.STATUS_FAILURE_ABORTED, PackageInstaller.STATUS_FAILURE_BLOCKED -> {
                val bloquee = s == PackageInstaller.STATUS_FAILURE_BLOCKED || i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty().contains("VERIFICATION")
                attente?.complete(if (bloquee) Erreur("annule", "majBloquee") else Erreur("annule", "majAnnulee"))
            }
            else -> attente?.complete(Erreur("autre", "majRatee", i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "$s"))
        }
    }
    companion object { @Volatile var attente: CompletableFuture<Erreur?>? = null }
}
