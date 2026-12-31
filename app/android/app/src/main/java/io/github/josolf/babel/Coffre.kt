package io.github.josolf.babel

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Le jeton GitHub et les clés de l'archive, chiffrés par une clé que le téléphone garde dans sa puce. Rien n'est rendu à l'interface. */
class Coffre(contexte: Context) {
    private val p = contexte.getSharedPreferences("babel", Context.MODE_PRIVATE)
    var depot: String?
        get() = p.getString("depot", null)
        set(v) { p.edit().putString("depot", v).apply() }

    private fun cle(): SecretKey {
        val k = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (k.getKey("babel", null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder("babel", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    fun lire(nom: String = "jeton"): String? = try {
        p.getString(nom, null)?.let { Base64.decode(it, Base64.NO_WRAP) }?.let { o ->
            Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, o, 0, 12)); String(doFinal(o, 12, o.size - 12)) }
        }
    } catch (_: Exception) { null }
    fun ranger(valeur: String, nom: String = "jeton") {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, cle()) }
        // Écrit tout de suite : perdre une clé d'archive à cause d'un arrêt brutal serait trop grave.
        if (!p.edit().putString(nom, Base64.encodeToString(c.iv + c.doFinal(valeur.toByteArray()), Base64.NO_WRAP)).commit()) throw Erreur("disque", "enregistrementRate")
    }
    fun oublier(nom: String = "jeton") { p.edit().remove(nom).commit() }
}
