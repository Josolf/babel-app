package io.github.josolf.babel

import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer

/** Le moteur de l'archive chiffrée, écrit en Rust et commun à Windows : android/moteur/src/lib.rs. */
object Moteur {
    init { System.loadLibrary("babel") }
    @JvmStatic external fun ouvrir(monde: Monde, reglages: ByteArray)
    /** `{nom, donnees}` pour ce que demande l'interface, `{quoi, …}` pour l'app. Rend `{bon}` ou `{genre, code, valeur}`. */
    @JvmStatic external fun appeler(demande: ByteArray): ByteArray
    @JvmStatic external fun image(adresse: ByteArray): ByteArray?
    /** Prévient d'une avancée. `false` : la personne a annulé. */
    @JvmStatic external fun suivre(suivi: Long, fait: Long, total: Long): Boolean

    fun faire(quoi: String, vararg plus: Pair<String, Any>): Any? {
        val r = JSONObject(String(appeler(JSONObject(mapOf("quoi" to quoi) + plus).toString().toByteArray())))
        if (r.has("genre")) throw Erreur(r.getString("genre"), r.getString("code"), r.optString("valeur").ifEmpty { null })
        return r.opt("bon")
    }
}

/** Ce qu'Android apporte au moteur : le réseau, le coffre-fort, les fichiers choisis. Appelé depuis Rust, sur n'importe quel fil. */
class Monde(private val gh: Github, private val coffre: Coffre, private val choisir: (String) -> File, private val avancer: (String, Long, Long) -> Unit) {
    @Suppress("unused") // Rust trouve cette méthode par son nom : la garder dans regles.pro.
    fun rappeler(entete: ByteArray, corps: ByteArray?, suivi: Long): ByteArray {
        var contenu = ByteArray(0)
        val r = try {
            val d = JSONObject(String(entete))
            when (d.getString("quoi")) {
                "reseau" -> gh.pourMoteur(d, corps) { fait, total -> Moteur.suivre(suivi, fait, total) }.let { (e, c) -> contenu = c; e }
                "coffre.lire" -> JSONObject().putOpt("valeur_lue", coffre.lire(nom(d)))
                "coffre.ecrire" -> { coffre.ranger(d.getString("contenu"), nom(d)); JSONObject() }
                "coffre.oublier" -> { coffre.oublier(nom(d)); JSONObject() }
                "choisi" -> JSONObject().put("chemin", choisir(d.getString("chemin")).path)
                "avancer" -> { avancer(d.getString("id"), d.getLong("fait"), d.getLong("total")); JSONObject() }
                else -> throw Erreur("interdit", "demandeRefusee")
            }
        } catch (e: Exception) { enJson(e) }
        val o = r.toString().toByteArray()
        return ByteBuffer.allocate(4 + o.size + contenu.size).putInt(o.size).put(o).put(contenu).array()
    }
    /** Jamais la même entrée que le jeton. */
    private fun nom(d: JSONObject) = "archive:${d.getString("nom")}"
}
