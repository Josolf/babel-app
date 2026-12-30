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

/** Le jeton GitHub, chiffré par une clé que le téléphone garde dans sa puce. Il n'est jamais rendu à l'interface. */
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
    fun lire(): String? = try {
        p.getString("jeton", null)?.let { Base64.decode(it, Base64.NO_WRAP) }?.let { o ->
            Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, o, 0, 12)); String(doFinal(o, 12, o.size - 12)) }
        }
    } catch (_: Exception) { null }
    fun ranger(jeton: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, cle()) }
        p.edit().putString("jeton", Base64.encodeToString(c.iv + c.doFinal(jeton.toByteArray()), Base64.NO_WRAP)).apply()
    }
    fun oublier() { p.edit().remove("jeton").apply() }
}
