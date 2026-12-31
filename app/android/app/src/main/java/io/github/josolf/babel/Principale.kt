package io.github.josolf.babel

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.provider.MediaStore.ACTION_IMAGE_CAPTURE
import android.provider.OpenableColumns
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private const val HOTE = "app.babel"
private const val IMAGES = 1
private const val CACHE = 300L shl 20
/** Avec une archive chiffrée, presque tout est dans le cache du moteur : celui-ci ne garde que les autres dépôts. */
private const val PETIT_CACHE = 50L shl 20
private const val FICHIERS = 2
private const val REGLES_PAGE = "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"

/** L'interface est la même que sur Windows, servie depuis l'APK. Ici : GitHub, le cache, les fichiers et les brouillons. */
class Principale : Activity() {
    private lateinit var vue: WebView
    private lateinit var cache: Cache
    private lateinit var gh: Github
    private lateinit var coffre: Coffre
    private lateinit var maj: Maj
    private val fils = Executors.newFixedThreadPool(6)
    /** Chargé au premier besoin : l'écran s'affiche sans l'attendre. */
    private val moteur by lazy {
        val d = JSONObject().put("depot", gh.depot).put("donnees", File(filesDir, "archive").path).put("cache", File(cacheDir, "archive").path).put("plafond", CACHE - PETIT_CACHE).put("travail", File(noBackupFilesDir, "travail").path)
        Moteur.apply { ouvrir(Monde(gh, coffre, ::copier, ::avancerMoteur), d.toString().toByteArray()) }
    }
    private val enCours = ConcurrentHashMap<String, AtomicBoolean>()
    private val enregistres = ConcurrentHashMap.newKeySet<String>()
    /** Les fichiers choisis par la personne : l'interface ne peut en lire aucun autre. */
    private val choisis = ConcurrentHashMap<String, Long>()
    private var choixImages: ValueCallback<Array<Uri>>? = null
    @Volatile private var choixFichiers: CompletableFuture<List<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        cache = Cache(File(cacheDir, "github"), CACHE)
        coffre = Coffre(this)
        gh = Github(cache).apply { jeton = coffre.lire(); coffre.depot?.let { depot = it } }
        maj = Maj(this, gh)
        if (BuildConfig.ESSAI) WebView.setWebContentsDebuggingEnabled(true)
        vue = WebView(this)
        vue.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true
            allowFileAccess = false; allowContentAccess = false
            textZoom = (resources.configuration.fontScale * 100).toInt()
        }
        vue.setBackgroundColor(getColor(R.color.mur))
        vue.webViewClient = object : WebViewClient() {
            // Aucune page extérieure ne s'ouvre ici : les liens passent par le navigateur.
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = r.url.host != HOTE
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = if (r.url.scheme == "blob" || r.url.scheme == "data") null else servir(r.url)
        }
        // « Ajouter des images » : le sélecteur du téléphone.
        vue.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, retour: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                choixImages?.onReceiveValue(null); choixImages = retour
                photo = null
                // Le QR d'un autre appareil : l'app photo du téléphone, sans droit supplémentaire pour Babel.
                if (p.isCaptureEnabled) try { startActivityForResult(prendrePhoto(), IMAGES); return true } catch (_: Exception) { photo = null }
                val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                return try { startActivityForResult(i, IMAGES); true } catch (_: ActivityNotFoundException) { choixImages = null; false }
            }
        }
        vue.addJavascriptInterface(Pont(), "Android")
        setContentView(vue, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        vue.loadUrl("https://$HOTE/")
    }

    @Deprecated("Suffisant ici, et valable sur toutes les versions prises en charge.")
    override fun onActivityResult(demande: Int, resultat: Int, donnees: Intent?) {
        val l = if (resultat != RESULT_OK || donnees == null) emptyList()
            else donnees.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: listOfNotNull(donnees.data)
        if (demande == IMAGES) {
            val prise = photo?.takeIf { resultat == RESULT_OK }
            choixImages?.onReceiveValue((prise?.let { listOf(it) } ?: l).toTypedArray().ifEmpty { null }); choixImages = null
            // La page a une minute pour lire la photo, puis elle disparaît.
            photo?.let { u -> vue.postDelayed({ try { contentResolver.delete(u, null, null) } catch (_: Exception) { } }, if (prise != null) 60_000 else 0) }; photo = null
        }
        if (demande == FICHIERS) choixFichiers?.complete(l)
    }

    private var photo: Uri? = null
    /** La photo passe par une entrée de la galerie, supprimée après lecture : pas besoin de partager un dossier de l'app. */
    private fun prendrePhoto(): Intent {
        val u = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply { put(MediaStore.Images.Media.DISPLAY_NAME, "babel-qr.jpg"); put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg") }) ?: throw IOException()
        photo = u
        return Intent(ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }

    private fun choisirFichiers(): JSONArray {
        val attente = CompletableFuture<List<Uri>>()
        choixFichiers?.complete(emptyList()); choixFichiers = attente
        runOnUiThread {
            val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            try { startActivityForResult(i, FICHIERS) } catch (_: ActivityNotFoundException) { attente.complete(emptyList()) }
        }
        val r = JSONArray()
        for (u in attente.get()) {
            if (u.scheme != "content") continue
            var nom = "fichier"; var taille = -1L
            contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) { c.getString(0)?.let { nom = it }; if (!c.isNull(1)) taille = c.getLong(1) }
            }
            // Certaines apps ne donnent pas la taille : la mesurer.
            if (taille < 0) taille = contentResolver.openInputStream(u)?.use { s -> val t = ByteArray(1 shl 16); var n = 0L; while (true) { val x = s.read(t); if (x < 0) break; n += x }; n } ?: continue
            choisis[u.toString()] = taille
            r.put(JSONObject().put("chemin", u.toString()).put("nom", nom).put("taille", taille))
        }
        return r
    }
    private fun choisi(chemin: String): Long = choisis[chemin] ?: throw Erreur("a_rechoisir", "aRechoisir")
    private fun ouvrirChoisi(chemin: String) = try { contentResolver.openInputStream(Uri.parse(chemin)) } catch (_: Exception) { null } ?: throw Erreur("a_rechoisir", "aRechoisir")

    /** Le moteur lit un vrai fichier : une copie dans l'app, le temps de le chiffrer. Il l'efface après la publication. */
    private fun copier(chemin: String): File {
        choisi(chemin)
        val f = File(File(noBackupFilesDir, "travail/choisis").apply { mkdirs() }, UUID.randomUUID().toString())
        ouvrirChoisi(chemin).use { e -> f.outputStream().use { e.copyTo(it, 1 shl 16) } }
        return f
    }

    private fun brouillon(id: String): File {
        if (!Regex("[a-z0-9-]{1,80}").matches(id)) throw Erreur("interdit", "brouillonRefuse")
        return File(File(filesDir, "brouillons").apply { mkdirs() }, "$id.json")
    }

    /** Au retour dans l'app, l'interface va voir ce qui a changé ailleurs. */
    override fun onResume() { super.onResume(); vue.onResume(); vue.postDelayed({ js("window.dispatchEvent(new Event('focus'))") }, 300) }
    override fun onPause() { vue.onPause(); super.onPause() }

    override fun onDestroy() { choixFichiers?.complete(emptyList());  enCours.values.forEach { it.set(true) }; fils.shutdown(); vue.destroy(); super.onDestroy() }

    /** Retour : ferme la fenêtre ouverte, puis revient d'une page, puis quitte. */
    @Deprecated("Suffisant ici, et valable sur toutes les versions prises en charge.")
    override fun onBackPressed() {
        vue.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return 1}if(location.hash.length>2){history.back();return 1}return 0})()") { if (it != "1") finish() }
    }

    private fun reponse(statut: Int, mime: String, octets: ByteArray, plus: Map<String, String> = emptyMap()) =
        WebResourceResponse(mime, if (mime.startsWith("text/")) "utf-8" else null, statut, if (statut == 200) "OK" else "Absent", plus + ("X-Content-Type-Options" to "nosniff"), ByteArrayInputStream(octets))

    /** Les fichiers de l'interface, et sous /blob/ les images et modèles de GitHub. */
    private fun servir(u: Uri): WebResourceResponse {
        val absent = reponse(404, "text/plain", ByteArray(0))
        if (u.host != HOTE || u.scheme != "https") return absent
        val c = u.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
        val mime = when (c.substringAfterLast('.').lowercase()) {
            "html" -> "text/html"; "js" -> "text/javascript"; "css" -> "text/css"; "woff2" -> "font/woff2"; "woff" -> "font/woff"; "webp" -> "image/webp"; "avif" -> "image/avif"; "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"; "gif" -> "image/gif"; "svg" -> "image/svg+xml"; "stl", "3mf" -> "application/octet-stream"; else -> return absent
        }
        return try {
            if (c.startsWith("a/")) {
                // « a/<version>/<fiche>/images/… » : déchiffré à la demande, jamais gardé par la page.
                if (mime.startsWith("text/")) return absent
                reponse(200, mime, moteur.image(c.removePrefix("a/").toByteArray()) ?: return absent, mapOf("Cache-Control" to "no-store", "Content-Security-Policy" to "default-src 'none'; style-src 'unsafe-inline'"))
            } else if (c.startsWith("blob/")) {
                val p = c.removePrefix("blob/").split('/')
                if (mime.startsWith("text/") || (p.size != 1 && p.size != 3)) return absent
                reponse(200, mime, gh.blob(if (p.size == 3) "${p[0]}/${p[1]}" else null, p.last().substringBeforeLast('.')),
                    mapOf("Cache-Control" to "max-age=31536000, immutable", "Content-Security-Policy" to "default-src 'none'; style-src 'unsafe-inline'"))
            } else reponse(200, mime, assets.open(c).use { it.readBytes() }, if (mime == "text/html") mapOf("Content-Security-Policy" to REGLES_PAGE) else emptyMap())
        } catch (_: Exception) { absent }
    }

    private fun js(code: String) = runOnUiThread { if (!isDestroyed) vue.evaluateJavascript(code.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"), null) }

    inner class Pont {
        @JavascriptInterface fun appeler(id: Int, nom: String, donnees: String) {
            fils.execute {
                val r = try {
                    // Déjà du JSON des deux côtés : des milliers de fiches passent sans être relues ici.
                    if (nom == "moteur") { cache.plafond = PETIT_CACHE; String(moteur.appeler(donnees.toByteArray())) }
                    else JSONObject().put("bon", faire(nom, JSONObject(donnees)) ?: JSONObject.NULL)
                } catch (e: Exception) { enJson(e) }
                js("__babel.rendre($id,$r)")
            }
        }
    }

    private fun faire(nom: String, d: JSONObject): Any? {
        when (nom) {
            "connexion" -> return JSONObject().put("depot", gh.depot).put("partage", "${gh.depot}-partage").put("connecte", gh.jeton != null).put("origine", if (gh.jeton != null) "jeton" else JSONObject.NULL).put("gh", false)
            "connecter" -> connecter(d.getString("jeton").trim(), d.optString("depot").trim())
            "changerDepot" -> {
                val v = d.getString("depot")
                if (!Regles.depot(v)) throw Erreur("saisie", "formeDepot")
                if (!gh.existe(v)) throw Erreur("depot_absent", "depotAbsent", v)
                adopter(v)
            }
            "creerDepot" -> { if (d.getBoolean("public")) throw Erreur("interdit", "demandeRefusee"); return gh.creerDepot(d.getString("nom"), d.getString("description")) }
            // La clé de l'archive et ses copies quittent aussi le téléphone, sauf pour remplacer un jeton expiré.
            "deconnecter" -> {
                val garder = d.optBoolean("garder")
                if (!garder) { val r = JSONObject(String(moteur.appeler("""{"nom":"fermer"}""".toByteArray()))); if (r.has("genre")) throw Erreur(r.getString("genre"), r.getString("code")) }
                coffre.oublier(); gh.jeton = null; gh.droits = null; gh.expire = null; if (!garder) cache.vider() }
            "acces" -> return JSONObject().put("droits", gh.droits ?: JSONObject.NULL).put("expire", gh.expire ?: JSONObject.NULL)
            "majChercher" -> return maj.chercher()
            "majTelecharger" -> maj.telecharger(avancement("maj"))
            "majInstaller" -> maj.installer()
            "api" -> {
                val m = d.optString("methode", "GET")
                return if (m == "GET") gh.appeler(d.getString("chemin"), d.optBoolean("cacheDabord"))
                    // Une archive chiffrée ne s'écrit que par le moteur : rien ne peut y partir en clair.
                    else if (moteur.faire("ouverte") == true) throw Erreur("interdit", "demandeRefusee") else gh.modifier(m, d.getString("chemin"), d.optJSONObject("corps"))
            }
            "choisirFichiers" -> return choisirFichiers()
            "lireChoisi" -> {
                val c = d.getString("chemin")
                if (choisi(c) > 5L shl 20) throw Erreur("trop_gros", "plusDe5Mo")
                return Base64.encodeToString(ouvrirChoisi(c).use { it.readBytes() }, Base64.NO_WRAP)
            }
            // Un morceau d'un fichier choisi, pour le contrôler sans le charger en entier.
            "lireMorceau" -> {
                val c = d.getString("chemin"); val taille = choisi(c); val debut = d.getLong("debut"); val fin = minOf(d.getLong("fin"), taille)
                if (debut < 0 || fin - debut > 8L shl 20) throw Erreur("trop_gros", "demandeRefusee")
                return contentResolver.openFileDescriptor(Uri.parse(c), "r")?.use { p ->
                    FileInputStream(p.fileDescriptor).use { f ->
                        try { f.channel.position(debut) } catch (_: IOException) { f.skip(debut) }
                        val o = ByteArray(maxOf(0L, fin - debut).toInt()); var n = 0
                        while (n < o.size) { val x = f.read(o, n, o.size - n); if (x < 0) break; n += x }
                        Base64.encodeToString(o, 0, n, Base64.NO_WRAP)
                    }
                } ?: throw Erreur("a_rechoisir", "aRechoisir")
            }
            "envoyer" -> {
                val c = d.getString("chemin"); val taille = choisi(c); val id = d.getString("id")
                val stop = AtomicBoolean(false); enCours[id] = stop
                try { return ouvrirChoisi(c).use { gh.envoyer(d.getLong("release"), d.getString("nom"), taille, it, stop, avancement(id)) } } finally { enCours.remove(id) }
            }
            "brouillons" -> return JSONArray().apply { File(filesDir, "brouillons").listFiles()?.filter { it.extension == "json" }?.forEach { f -> try { put(JSONObject(f.readText())) } catch (_: Exception) { } } }
            "brouillonEcrire" -> {
                val f = brouillon(d.getString("id")); val tmp = File(f.path + ".part")
                tmp.writeText(d.getJSONObject("contenu").toString())
                if (!tmp.renameTo(f)) throw Erreur("disque", "enregistrementRate")
            }
            "brouillonSupprimer" -> brouillon(d.getString("id")).delete()
            "texte" -> return String(gh.blob(d.optString("depot").ifEmpty { null }, d.getString("sha")))
            "telecharger" -> return telecharger(d)
            "annuler" -> { enCours[d.getString("id")]?.set(true); moteur.faire("arreter", "id" to d.getString("id")) }
            "montrer" -> montrer(d.getString("chemin"))
            "ouvrir" -> {
                val u = Uri.parse(d.getString("url"))
                if (u.scheme != "https" && u.scheme != "http") throw Erreur("interdit", "adresseRefusee")
                lancer(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)) || throw Erreur("autre", "sansNavigateur")
            }
            "theme" -> runOnUiThread { habiller(d.getBoolean("sombre")) }
            "cacheTaille" -> return cache.taille() + (moteur.faire("cache.taille") as Number).toLong()
            "cacheVider" -> { cache.vider(); moteur.faire("cache.vider") }
            else -> throw Erreur("interdit", "demandeRefusee")
        }
        return null
    }

    /** Les barres du téléphone prennent la couleur de la page. */
    private fun habiller(sombre: Boolean) {
        val mur = getColor(if (sombre) R.color.mur else R.color.mur_clair)
        window.statusBarColor = mur; window.navigationBarColor = mur; vue.setBackgroundColor(mur)
        val clairs = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = if (sombre) 0 else clairs
    }

    private fun connecter(jeton: String, voulu: String) {
        if (jeton.isEmpty() || jeton.any { it.code !in 33..126 }) throw Erreur("saisie", "jetonInvalide")
        if (voulu.isNotEmpty() && !Regles.depot(voulu)) throw Erreur("saisie", "formeDepot")
        val ancien = gh.jeton
        gh.jeton = jeton; gh.droits = null; gh.expire = null
        try {
            val depot = "${gh.compte()}/babel".let { voulu.ifEmpty { it } }
            // Un dépôt absent n'est pas un mauvais jeton : on le garde en mémoire pour pouvoir créer le dépôt.
            if (!gh.existe(depot)) throw Erreur("depot_absent", "depotAbsent", depot)
            coffre.ranger(jeton)
            adopter(depot)
        } catch (e: Exception) { if ((e as? Erreur)?.genre != "depot_absent") gh.jeton = ancien; throw e }
    }
    private fun adopter(depot: String) {
        if (gh.depot == depot && coffre.depot == depot) return
        cache.vider(); gh.depot = depot; coffre.depot = depot
        moteur.faire("depot", "depot" to depot)
    }

    /** Prévient l'interface, dix fois par seconde au plus. */
    private fun avancement(id: String): (Long, Long) -> Unit {
        var dernier = 0L
        return { fait, total ->
            val t = System.currentTimeMillis()
            if (t - dernier > 100) { dernier = t; js("__babel.avancer(${JSONObject().put("id", id).put("recu", fait).put("total", if (total < 0) JSONObject.NULL else total)})") }
        }
    }

    @Volatile private var derniere = 0L
    private fun avancerMoteur(id: String, fait: Long, total: Long) {
        val t = System.currentTimeMillis()
        if (t - derniere > 100 || fait == total) { derniere = t; js("__babel.avancer(${JSONObject().put("id", id).put("recu", fait).put("total", total)})") }
    }

    private fun telecharger(d: JSONObject): String {
        val nom = d.getString("nom"); val id = d.getString("id")
        if (!Regles.nom(nom)) throw Erreur("interdit", "nomFichierRefuse")
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(nom.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
        val table = MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val uri = contentResolver.insert(table, ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, nom); put(MediaStore.Downloads.MIME_TYPE, mime); put(MediaStore.Downloads.IS_PENDING, 1) })
            ?: throw Erreur("disque", "sansTelechargements")
        val stop = AtomicBoolean(false); enCours[id] = stop
        try {
            val o = d.getJSONObject("origine")
            if (o.getString("type") == "archive") {
                // Déchiffré et vérifié dans l'app d'abord : un fichier abîmé n'arrive jamais dans Téléchargements.
                val tmp = File(File(noBackupFilesDir, "travail").apply { mkdirs() }, UUID.randomUUID().toString())
                try {
                    moteur.faire("enregistrer", "id" to o.getString("id"), "jeton" to o.getString("jeton"), "nom" to o.getString("nom"), "vers" to tmp.path, "suivi" to id)
                    contentResolver.openOutputStream(uri)!!.use { s -> tmp.inputStream().use { it.copyTo(s, 1 shl 16) } }
                } finally { tmp.delete() }
            } else contentResolver.openOutputStream(uri)!!.use { s ->
                gh.telecharger(d.getJSONObject("origine"), if (d.isNull("sha256")) null else d.optString("sha256"), if (d.isNull("taille")) -1 else d.optLong("taille", -1), stop, s, avancement(id))
            }
            contentResolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) { contentResolver.delete(uri, null, null); throw e } finally { enCours.remove(id) }
        enregistres.add(uri.toString())
        return uri.toString()
    }

    private fun montrer(chemin: String) {
        if (chemin !in enregistres) throw Erreur("interdit", "pasDeBabel")
        val u = Uri.parse(chemin)
        lancer(Intent(Intent.ACTION_VIEW).setDataAndType(u, contentResolver.getType(u)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) ||
            lancer(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)) || throw Erreur("autre", "dansTelechargements")
    }
    fun lancer(i: Intent) = try { startActivity(i); true } catch (_: ActivityNotFoundException) { false }
}
