package io.github.josolf.babel

import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.Normalizer
import java.util.concurrent.atomic.AtomicBoolean

/** L'adresse de GitHub, sauf dans la version d'essai. */
private const val API = BuildConfig.API
private const val ENVOI = BuildConfig.ENVOI

/** `code` : une entrée de « natif » dans noyau/textes/. L'interface écrit la phrase, dans sa langue. */
class Erreur(val genre: String, val code: String, val valeur: String? = null) : Exception(code)

fun enJson(e: Exception): JSONObject = when (e) {
    is Erreur -> JSONObject().put("genre", e.genre).put("code", e.code).putOpt("valeur", e.valeur)
    is IOException -> JSONObject().put("genre", "hors_ligne").put("code", "injoignable")
    else -> JSONObject().put("genre", "autre").put("code", "systeme").put("valeur", e.message ?: e.javaClass.simpleName)
}
fun maintenant() = System.currentTimeMillis() / 1000
fun hexa(o: ByteArray) = o.joinToString("") { "%02x".format(it) }

/** Ce que l'interface a le droit de demander : les mêmes règles que sur Windows (src-tauri/src/regles.rs). */
object Regles {
    private val DEPOT = Regex("[A-Za-z0-9-]+/[A-Za-z0-9._-]+")
    private val SHA = Regex("[0-9a-f]{40}")
    fun depot(d: String) = DEPOT.matches(d) && d.substringAfter('/') !in setOf(".", "..")
    fun sha(s: String) = SHA.matches(s)
    fun nom(s: String) = s.isNotBlank() && s.length <= 200 && s == s.trim() && !s.startsWith(".") && s.none { it.isISOControl() || it in "\\/:*?\"<>|" }
    fun chemin(c: String): Boolean {
        if (".." in c || "//" in c || c.any { it.isISOControl() || it.isWhitespace() || it in "\\#%@" }) return false
        val p = c.substringBefore('?').split('/')
        return p.size >= 3 && p[0] == "repos" && depot("${p[1]}/${p[2]}")
    }
    /** Écrire : seulement dans l'archive, et seulement ce dont Babel se sert. Jamais d'envoi forcé. */
    fun ecriture(methode: String, c: String, archive: String, corps: JSONObject?): Boolean {
        if (!chemin(c) || '?' in c) return false
        val p = c.split('/')
        if ("${p[1]}/${p[2]}" != archive) return false
        val suite = p.drop(3).joinToString("/")
        return when (methode) {
            "POST" -> suite in setOf("git/blobs", "git/trees", "git/commits", "releases")
            // Le premier commit d'un dépôt vide ; sans « sha », GitHub refuse d'écraser un fichier existant.
            "PUT" -> suite == "contents/README.md" && corps != null && !corps.has("sha")
            "PATCH" -> suite == "git/refs/heads/main" && corps != null && (!corps.has("force") || corps.opt("force") == false)
            "DELETE" -> Regex("releases/(assets/)?[0-9]+").matches(suite)
            else -> false
        }
    }
    /** GitHub renomme ce qu'il n'accepte pas : autant choisir un nom sûr nous-mêmes. */
    fun nomRelease(n: String): String = Normalizer.normalize(n, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace(Regex("[^A-Za-z0-9_.-]"), "-").trim('.', '-').ifEmpty { "fichier" }
}

/** Réponses de GitHub, images et modèles déjà vus. Plafonné : les plus anciens partent d'abord. */
class Cache(private val dossier: File, @Volatile var plafond: Long) {
    private var total = -1L
    private fun fichier(cle: String) = File(dossier, hexa(MessageDigest.getInstance("SHA-256").digest(cle.toByteArray())))
    private fun liste() = dossier.listFiles()?.filter { it.isFile } ?: emptyList()

    fun lire(cle: String): ByteArray? = fichier(cle).let { f -> try { f.readBytes().also { f.setLastModified(System.currentTimeMillis()) } } catch (_: IOException) { null } }

    @Synchronized fun ecrire(cle: String, contenu: ByteArray) {
        if (contenu.size > plafond / 4) return
        try {
            dossier.mkdirs()
            if (total < 0) total = taille()
            val f = fichier(cle); val avant = f.length(); val tmp = File(dossier, "${f.name}.part")
            tmp.writeBytes(contenu)
            if (!tmp.renameTo(f)) { tmp.delete(); return }
            total += contenu.size - avant
            if (total > plafond) for (x in liste().sortedBy { it.lastModified() }) {
                if (total <= plafond * 9 / 10) break
                val t = x.length(); if (x != f && x.delete()) total -= t
            }
        } catch (_: IOException) { total = -1 }
    }
    @Synchronized fun taille() = liste().sumOf { it.length() }
    @Synchronized fun vider() { liste().forEach { it.delete() }; total = 0 }
}

class Github(private val cache: Cache) {
    @Volatile var jeton: String? = null
    @Volatile var depot = "vous/babel"
    /** Ce que GitHub dit du jeton dans ses réponses : ses droits, s'il ouvre tout le compte, et sa date de fin. */
    @Volatile var droits: String? = null
    @Volatile var expire: String? = null
    private fun noterAcces(c: HttpURLConnection) {
        c.getHeaderField("x-oauth-scopes")?.let { droits = it }
        c.getHeaderField("github-authentication-token-expiration")?.let { expire = it }
    }

    /** Suit les redirections à la main : le jeton ne part que vers api.github.com. */
    fun demander(adresse: String, accepte: String, etag: String? = null, avecJeton: Boolean = true, plus: Map<String, String> = emptyMap()): HttpURLConnection {
        var url = URL(adresse)
        repeat(6) {
            if (url.protocol != "https" && !BuildConfig.ESSAI) throw Erreur("interdit", "demandeRefusee")
            val c = url.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 10_000; c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", "babel-app"); c.setRequestProperty("Accept", accepte)
            plus.forEach { (n, v) -> c.setRequestProperty(n, v) }
            if (avecJeton && url.authority == URL(API).authority) {
                c.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
                jeton?.let { j -> c.setRequestProperty("Authorization", "Bearer $j") }
                etag?.let { e -> c.setRequestProperty("If-None-Match", e) }
            }
            val s = c.responseCode
            if (avecJeton && url.authority == URL(API).authority) noterAcces(c)
            if (s !in listOf(301, 302, 303, 307, 308)) return c
            url = URL(url, c.getHeaderField("Location") ?: throw Erreur("autre", "redirection"))
            c.disconnect()
        }
        throw Erreur("autre", "redirection")
    }
    private fun corps(c: HttpURLConnection) = (if (c.responseCode >= 400) c.errorStream else c.inputStream)?.use { it.readBytes() } ?: ByteArray(0)
    private fun json(o: ByteArray): Any = try { JSONTokener(String(o)).nextValue() ?: JSONObject.NULL } catch (_: Exception) { JSONObject.NULL }

    /** Une modification. Rien n'est mis en cache, et rien n'est renvoyé tout seul si la connexion tombe. */
    private fun ecrire(methode: String, adresse: String, type: String, taille: Long, corps: (java.io.OutputStream) -> Unit): HttpURLConnection {
        val c = URL(adresse).openConnection() as HttpURLConnection
        c.requestMethod = methode; c.instanceFollowRedirects = false
        c.connectTimeout = 10_000; c.readTimeout = 60_000
        c.setRequestProperty("User-Agent", "babel-app"); c.setRequestProperty("Accept", "application/vnd.github+json"); c.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
        c.setRequestProperty("Authorization", "Bearer ${jeton ?: throw Erreur("jeton", "connexionRequise")}")
        if (taille >= 0) {
            c.doOutput = true; c.setFixedLengthStreamingMode(taille); c.setRequestProperty("Content-Type", type)
            c.outputStream.use(corps)
        }
        return c
    }
    fun modifier(methode: String, chemin: String, corps: JSONObject?): JSONObject {
        if (!Regles.ecriture(methode, chemin, depot, corps)) throw Erreur("interdit", "demandeRefusee")
        val o = corps?.toString()?.toByteArray()
        try {
            val c = ecrire(methode, "$API/$chemin", "application/json", o?.size?.toLong() ?: -1) { it.write(o) }
            val r = JSONObject().put("statut", c.responseCode).put("corps", json(corps(c))).put("hors_ligne", false).put("date", maintenant())
            c.getHeaderField("x-ratelimit-remaining")?.toLongOrNull()?.let { r.put("reste", it) }
            c.getHeaderField("x-ratelimit-reset")?.toLongOrNull()?.let { r.put("reprise", it) }
            return r
        } catch (_: IOException) { throw Erreur("hors_ligne", "injoignable") }
    }

    /** Un gros fichier, envoyé dans une Release de l'archive sans passer par la mémoire. */
    fun envoyer(release: Long, voulu: String, taille: Long, source: java.io.InputStream, stop: AtomicBoolean, suivi: (Long, Long) -> Unit): JSONObject {
        if (taille >= 2L shl 30) throw Erreur("trop_gros", "plusDe2Go")
        val nom = Regles.nomRelease(voulu); val somme = MessageDigest.getInstance("SHA-256")
        val c = try {
            ecrire("POST", "$ENVOI/repos/$depot/releases/$release/assets?name=$nom", "application/octet-stream", taille) { s ->
                val tampon = ByteArray(1 shl 16); var envoye = 0L
                while (true) {
                    if (stop.get()) throw Erreur("annule", "envoiAnnule")
                    val n = source.read(tampon); if (n < 0) break
                    s.write(tampon, 0, n); somme.update(tampon, 0, n); envoye += n; suivi(envoye, taille)
                }
            }.also { it.responseCode }
        } catch (_: IOException) { throw if (stop.get()) Erreur("annule", "envoiAnnule") else Erreur("hors_ligne", "envoiCoupe") }
        if (c.responseCode == 422) throw Erreur("existe", "fichierExiste", nom)
        if (c.responseCode != 201) { c.disconnect(); throw refus(c.responseCode) }
        val v = json(corps(c)) as? JSONObject ?: JSONObject(); val sha = hexa(somme.digest()); val lu = v.optString("digest")
        if ((lu.startsWith("sha256:") && lu != "sha256:$sha") || v.optLong("size", -1) != taille) throw Erreur("corrompu", "envoiIncomplet")
        return JSONObject().put("id", v.optLong("id")).put("nom", v.optString("name", nom)).put("taille", taille).put("sha256", sha)
    }

    /** Une demande du moteur, qui n'a affaire qu'à l'archive. Rend l'en-tête et le contenu. */
    fun pourMoteur(d: JSONObject, envoye: ByteArray?, suivi: (Long, Long) -> Boolean): Pair<JSONObject, ByteArray> {
        fun mot(n: String) = if (d.isNull(n)) null else d.getString(n)
        val methode = d.getString("methode"); val adresse = d.getString("adresse"); val vers = mot("vers"); val etendue = mot("etendue")
        if (!adresse.startsWith("repos/$depot/") || ".." in adresse) throw Erreur("interdit", "demandeRefusee")
        val url = "${if (d.getBoolean("envoi")) ENVOI else API}/$adresse"
        var debut = 0L; var annule = false
        fun avancer(fait: Long, total: Long) { val t = System.currentTimeMillis(); if (t - debut > 100 || fait == total) { debut = t; if (!suivi(fait, total)) annule = true } }
        val c = if (methode == "GET") {
            // Un morceau, ou un fichier à compter octet par octet, arrive sans compression.
            demander(url, d.getString("accepte"), mot("etag"), plus = buildMap { etendue?.let { put("Range", it) }; if (vers != null || etendue != null) put("Accept-Encoding", "identity") })
        } else {
            val f = mot("fichier")?.let { File(it) }
            val taille = f?.length() ?: envoye?.size?.toLong() ?: -1
            try {
                ecrire(methode, url, if (f != null) "application/octet-stream" else "application/json", taille) { s ->
                    if (f == null) s.write(envoye!!) else f.inputStream().use { e ->
                        val tampon = ByteArray(1 shl 16); var fait = 0L
                        while (true) { val n = e.read(tampon); if (n < 0) break; s.write(tampon, 0, n); fait += n; avancer(fait, taille); if (annule) throw Erreur("annule", "envoiAnnule") }
                    }
                }.also { it.responseCode; noterAcces(it) }
            } catch (e: IOException) { throw if (annule) Erreur("annule", "envoiAnnule") else e }
        }
        fun entier(n: String) = c.getHeaderField(n)?.toLongOrNull()
        val r = JSONObject().put("statut", c.responseCode).putOpt("etag", c.getHeaderField("ETag")).putOpt("reste", entier("x-ratelimit-remaining")).putOpt("reprise", entier("x-ratelimit-reset")).putOpt("attendre", entier("retry-after"))
        if (vers == null || c.responseCode !in 200..299) return r to corps(c)
        val total = c.contentLengthLong; var recu = 0L; val tampon = ByteArray(1 shl 16)
        c.inputStream.use { e -> File(vers).outputStream().use { s ->
            while (true) { val n = e.read(tampon); if (n < 0) break; s.write(tampon, 0, n); recu += n; avancer(recu, if (total < 0) recu else total); if (annule) throw Erreur("annule", "telechargementAnnule") }
        } }
        if (total >= 0 && total != recu) throw Erreur("corrompu", "fichierIncomplet")
        return r to ByteArray(0)
    }

    /** Un dépôt privé sur le compte connecté. Un jeton limité n'en a pas le droit : l'interface propose alors la page de GitHub. */
    fun creerDepot(nom: String, description: String): String {
        if (!Regles.depot("a/$nom")) throw Erreur("saisie", "nomDepotRefuse")
        val o = JSONObject().put("name", nom).put("private", true).put("auto_init", true).put("description", description).toString().toByteArray()
        val c = ecrire("POST", "$API/user/repos", "application/json", o.size.toLong()) { it.write(o) }
        return when (c.responseCode) {
            201 -> (json(corps(c)) as JSONObject).getString("full_name")
            422 -> throw Erreur("existe", "depotExiste", nom)
            403, 404 -> throw Erreur("refuse", "jetonSansCreation")
            else -> throw refus(c.responseCode)
        }
    }

    fun appeler(chemin: String, cacheDabord: Boolean): JSONObject {
        if (!Regles.chemin(chemin)) throw Erreur("interdit", "demandeRefusee")
        val cle = "api:$chemin"
        val garde = cache.lire(cle)?.let { json(it) as? JSONObject }
        fun rendre(statut: Int, corps: Any, horsLigne: Boolean, date: Long) = JSONObject().put("statut", statut).put("corps", corps).put("hors_ligne", horsLigne).put("date", date)
        if (cacheDabord) return garde?.let { rendre(200, it.get("corps"), false, it.getLong("date")) } ?: throw Erreur("absent", "rienEnCache")
        try {
            val c = demander("$API/$chemin", "application/vnd.github+json", garde?.optString("etag")?.ifEmpty { null })
            val statut = c.responseCode
            fun entete(r: JSONObject): JSONObject {
                c.getHeaderField("x-ratelimit-remaining")?.toLongOrNull()?.let { r.put("reste", it) }
                (c.getHeaderField("x-ratelimit-reset")?.toLongOrNull() ?: c.getHeaderField("retry-after")?.toLongOrNull()?.plus(maintenant()))?.let { r.put("reprise", it) }
                return r
            }
            if (statut == 304 && garde != null) return entete(rendre(200, garde.get("corps"), false, maintenant()))
            val corps = json(corps(c))
            if (statut == 200) cache.ecrire(cle, JSONObject().put("etag", c.getHeaderField("ETag") ?: "").put("corps", corps).put("date", maintenant()).toString().toByteArray())
            return entete(rendre(statut, corps, false, maintenant()))
        } catch (_: IOException) {
            return garde?.let { rendre(200, it.get("corps"), true, it.getLong("date")) } ?: throw Erreur("hors_ligne", "injoignable")
        }
    }

    /** L'empreinte d'un contenu ne change jamais : une fois en cache, plus aucune demande. */
    fun blob(autre: String?, sha: String): ByteArray {
        val d = autre ?: depot
        if (!Regles.sha(sha) || !Regles.depot(d)) throw Erreur("interdit", "demandeRefusee")
        cache.lire("blob:$sha")?.let { return it }
        val c = demander("$API/repos/$d/git/blobs/$sha", "application/vnd.github.raw+json")
        if (c.responseCode != 200) { c.disconnect(); throw refus(c.responseCode) }
        return corps(c).also { cache.ecrire("blob:$sha", it) }
    }

    fun compte(): String {
        val c = demander("$API/user", "application/vnd.github+json")
        if (c.responseCode != 200) { c.disconnect(); throw refus(c.responseCode) }
        return (json(corps(c)) as JSONObject).getString("login")
    }
    fun existe(d: String): Boolean {
        val c = demander("$API/repos/$d", "application/vnd.github+json"); val s = c.responseCode; c.disconnect()
        if (s != 200 && s != 404) throw refus(s)
        return s == 200
    }

    /** Écrit dans `vers`, vérifie la taille et l'empreinte. */
    fun telecharger(origine: JSONObject, attendu: String?, taille: Long, stop: AtomicBoolean, vers: java.io.OutputStream, suivi: (Long, Long) -> Unit) {
        val d = origine.optString("depot").ifEmpty { depot }
        if (!Regles.depot(d)) throw Erreur("interdit", "demandeRefusee")
        val (chemin, accepte) = when (origine.getString("type")) {
            "blob" -> { val s = origine.getString("sha"); if (!Regles.sha(s)) throw Erreur("interdit", "demandeRefusee"); "git/blobs/$s" to "application/vnd.github.raw+json" }
            "release" -> "releases/assets/${origine.getLong("fichier")}" to "application/octet-stream"
            "source" -> "zipball" to "application/vnd.github+json"
            else -> throw Erreur("interdit", "demandeRefusee")
        }
        val c = demander("$API/repos/$d/$chemin", accepte)
        if (c.responseCode != 200) { c.disconnect(); throw refus(c.responseCode) }
        val total = if (c.contentLengthLong >= 0) c.contentLengthLong else taille
        val somme = MessageDigest.getInstance("SHA-256"); val tampon = ByteArray(1 shl 16); var recu = 0L
        c.inputStream.use { e ->
            while (true) {
                if (stop.get()) throw Erreur("annule", "telechargementAnnule")
                val n = e.read(tampon); if (n < 0) break
                vers.write(tampon, 0, n); somme.update(tampon, 0, n); recu += n; suivi(recu, total)
            }
        }
        if ((total >= 0 && total != recu) || (taille >= 0 && taille != recu)) throw Erreur("corrompu", "fichierIncomplet")
        if (attendu != null && attendu.removePrefix("sha256:") != hexa(somme.digest())) throw Erreur("corrompu", "empreinteFausse")
    }

    private fun refus(s: Int) = when (s) {
        401 -> Erreur("jeton", "jetonExpire")
        403, 429 -> Erreur("refuse", "githubRefuse")
        404 -> Erreur("introuvable", "introuvable")
        else -> Erreur("autre", "githubARepondu", "$s")
    }
}
