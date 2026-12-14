package com.ibfix.seventyone

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.LocalDate
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Background side of the game (mirror of logic.ts, crypto.ts and ntfy.ts in src, kept minimal):
 * merge Health Connect days, apply PC commands, auto-claim past days, publish the encrypted view to ntfy.
 */
object SyncCore {
    private const val PREFS = "seventyone"
    private const val KEY = "state"
    private const val NTFY = "https://ntfy.sh/"

    fun load(ctx: Context): String? = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
    fun save(ctx: Context, json: String) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply() }

    // ---------- rules ----------
    private fun n(o: JSONObject?, k: String) = o?.optDouble(k, 0.0)?.takeIf { it.isFinite() && it > 0 } ?: 0.0
    fun points(d: JSONObject?): IntArray = intArrayOf(
        floor(n(d, "s") / 100).toInt(),
        floor(n(d, "p") / 2).toInt() + 30 * floor(n(d, "k")).toInt(),
        min(90, floor(n(d, "z") / 60 * 10 + 1e-9).toInt()),
        floor(n(d, "c") * 5 + 1e-9).toInt(),
    )
    private val PK = arrayOf("e", "p", "r", "s")
    private val DK = arrayOf("s", "p", "k", "w", "z", "c", "m")

    fun mergeDays(state: JSONObject, incoming: JSONObject) {
        val install = state.getString("install")
        val days = state.getJSONObject("days")
        for (k in incoming.keys()) {
            if (k < install) continue
            val old = days.optJSONObject(k) ?: JSONObject()
            val inc = incoming.getJSONObject(k)
            val o = JSONObject()
            for (f in DK) o.put(f, max(n(old, f), n(inc, f)))
            days.put(k, o)
        }
    }
    fun claimDay(state: JSONObject, key: String): Int {
        if (key < state.getString("install")) return 0
        val claimed = state.getJSONObject("claimed")
        val before = claimed.optJSONObject(key) ?: JSONObject()
        val p = points(state.getJSONObject("days").optJSONObject(key))
        var gained = 0
        val after = JSONObject()
        for (i in 0..3) {
            val b = n(before, PK[i]).toInt()
            val a = max(b, p[i])
            gained += a - b
            after.put(PK[i], a)
        }
        claimed.put(key, after)
        return gained
    }
    fun autoClaim(state: JSONObject, today: String) {
        for (k in state.getJSONObject("days").keys().asSequence().toList()) if (k < today) claimDay(state, k)
    }
    private fun xpFor(level: Int): Int { val k = level - 1; return if (k <= 0) 0 else 200 * k + 25 * k * (k + 1) }
    private fun level(xp: Int): Int { var l = 1; while (xp >= xpFor(l + 1)) l++; return l }

    fun view(state: JSONObject, today: String): JSONObject {
        val claimed = state.getJSONObject("claimed")
        val tot = IntArray(4)
        for (k in claimed.keys()) { val c = claimed.getJSONObject(k); for (i in 0..3) tot[i] += n(c, PK[i]).toInt() }
        val xp = tot.sum()
        val badges = JSONObject(state.optJSONObject("badges")?.toString() ?: "{}")
        val lvl = level(xp)
        for ((id, need) in listOf("crystal-horn" to 10, "fire-wings" to 25, "legend" to 50, "level-100" to 100)) if (lvl >= need && !badges.has(id)) badges.put(id, today)
        val totals = JSONObject(); for (i in 0..3) totals.put(PK[i], tot[i])
        val day = state.getJSONObject("days").optJSONObject(today) ?: JSONObject().apply { for (f in DK) put(f, 0) }
        val cl = claimed.optJSONObject(today) ?: JSONObject().apply { for (p in PK) put(p, 0) }
        return JSONObject().put("t", "state").put("v", 1).put("at", System.currentTimeMillis()).put("install", state.getString("install"))
            .put("name", state.getJSONObject("name").getString("v")).put("aura", state.getJSONObject("aura").getString("v"))
            .put("hatched", state.optBoolean("hatched")).put("xp", xp).put("totals", totals).put("today", today)
            .put("day", day).put("cl", cl).put("badges", badges)
    }

    // ---------- crypto (same as src/sync/crypto.ts) ----------
    fun topic(code: String): String =
        MessageDigest.getInstance("SHA-256").digest(code.toByteArray()).joinToString("") { "%02x".format(it) }.substring(0, 32)
    private fun key(code: String): SecretKeySpec {
        val spec = PBEKeySpec(code.toCharArray(), "71-sync-v1".toByteArray(), 150000, 256)
        return SecretKeySpec(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded, "AES")
    }
    fun seal(code: String, text: String): String {
        val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, key(code), GCMParameterSpec(128, iv))
        return "71." + Base64.encodeToString(iv + c.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }
    fun open(code: String, msg: String): JSONObject? = runCatching {
        if (!msg.startsWith("71.")) return null
        val raw = Base64.decode(msg.substring(3), Base64.NO_WRAP)
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(code), GCMParameterSpec(128, raw, 0, 12))
        JSONObject(String(c.doFinal(raw, 12, raw.size - 12)))
    }.getOrNull()

    // ---------- ntfy ----------
    fun publish(code: String, obj: JSONObject): Boolean = runCatching {
        val con = URL(NTFY + topic(code)).openConnection() as HttpURLConnection
        con.requestMethod = "POST"; con.doOutput = true; con.connectTimeout = 15000; con.readTimeout = 20000
        con.outputStream.use { it.write(seal(code, obj.toString()).toByteArray()) }
        val ok = con.responseCode in 200..299
        con.disconnect(); ok
    }.getOrDefault(false)

    private fun applyCommands(state: JSONObject, code: String, today: String) {
        val since = state.optLong("since", 0)
        val url = NTFY + topic(code) + "/json?poll=1&since=" + (if (since > 0) (since - 60).toString() else "all")
        val body = runCatching {
            val con = URL(url).openConnection() as HttpURLConnection
            con.connectTimeout = 15000; con.readTimeout = 20000
            con.inputStream.bufferedReader().use { it.readText() }.also { con.disconnect() }
        }.getOrNull() ?: return
        var newest = since
        for (line in body.lines()) {
            val m = runCatching { JSONObject(line) }.getOrNull() ?: continue
            if (m.optString("event") != "message") continue
            newest = max(newest, m.optLong("time"))
            val c = open(code, m.optString("message")) ?: continue
            if (c.optString("t") != "cmd") continue
            val ts = c.optLong("ts")
            when (c.optString("c")) {
                "claim" -> { val d = c.optString("d"); if (Regex("\\d{4}-\\d\\d-\\d\\d").matches(d) && d <= today) claimDay(state, d) }
                "name" -> if (ts > state.getJSONObject("name").optLong("ts")) state.put("name", JSONObject().put("v", c.optString("v").take(24)).put("ts", ts))
                "aura" -> if (ts > state.getJSONObject("aura").optLong("ts")) state.put("aura", JSONObject().put("v", c.optString("v")).put("ts", ts))
            }
        }
        state.put("since", newest)
    }

    /** The 4-hour job. Returns true when a state was published. */
    suspend fun runBackground(ctx: Context): Boolean {
        val json = load(ctx) ?: return false
        val state = JSONObject(json)
        val today = LocalDate.now().toString()
        val install = LocalDate.parse(state.getString("install"))
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cursor = prefs.getString("bgCursor", null)?.let { LocalDate.parse(it).minusDays(2) }
        val from = if (cursor != null && cursor.isAfter(install)) cursor else install
        runCatching {
            if (HealthReader.availability(ctx) == "available" && HealthReader.granted(ctx).isNotEmpty()) {
                mergeDays(state, HealthReader.read(ctx, from))
                prefs.edit().putString("bgCursor", today).apply()
            }
        }
        val code = state.optString("code")
        if (code.isNotEmpty()) applyCommands(state, code, today)
        autoClaim(state, today)
        save(ctx, state.toString())
        return code.isNotEmpty() && publish(code, view(state, today))
    }
}
