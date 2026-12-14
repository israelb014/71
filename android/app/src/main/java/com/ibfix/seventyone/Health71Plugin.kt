package com.ibfix.seventyone

import android.app.Activity
import android.content.Intent
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.LocalDate

@CapacitorPlugin(name = "Health71")
class Health71Plugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var pendingExport: String? = null

    private suspend fun statusObj(): JSObject {
        val avail = HealthReader.availability(context)
        val g = if (avail == "available") runCatching { HealthReader.granted(context) }.getOrDefault(emptySet()) else emptySet()
        val reads = g.filter { it != HealthReader.BACKGROUND }
        return JSObject().put("available", avail).put("granted", JSArray(reads))
            .put("all", g.containsAll(HealthReader.ALL)).put("background", HealthReader.BACKGROUND in g)
    }

    @PluginMethod
    fun status(call: PluginCall) { scope.launch { call.resolve(statusObj()) } }

    @PluginMethod
    fun request(call: PluginCall) {
        if (HealthReader.availability(context) != "available") { scope.launch { call.resolve(statusObj()) }; return }
        val intent = PermissionController.createRequestPermissionResultContract().createIntent(context, HealthReader.ALL)
        startActivityForResult(call, intent, "permResult")
    }

    @ActivityCallback
    private fun permResult(call: PluginCall, result: ActivityResult) { scope.launch { call.resolve(statusObj()) } }

    @PluginMethod
    fun read(call: PluginCall) {
        val from = runCatching { LocalDate.parse(call.getString("from")) }.getOrNull() ?: return call.reject("bad date")
        scope.launch {
            try { call.resolve(JSObject().put("days", HealthReader.read(context, from))) }
            catch (e: Exception) { call.reject(e.message ?: "read failed") }
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        runCatching {
            activity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        }
        call.resolve()
    }

    @PluginMethod
    fun loadState(call: PluginCall) {
        val s = SyncCore.load(context)
        call.resolve(JSObject().apply { if (s != null) put("json", s) })
    }

    @PluginMethod
    fun saveState(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("no json")
        SyncCore.save(context, json)
        call.resolve()
    }

    @PluginMethod
    fun schedule(call: PluginCall) { SyncWorker.schedule(context); call.resolve() }

    @PluginMethod
    fun syncNow(call: PluginCall) { SyncWorker.runNow(context); call.resolve() }

    @PluginMethod
    fun exportFile(call: PluginCall) {
        pendingExport = call.getString("text") ?: ""
        val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name") ?: "71-backup.json")
        startActivityForResult(call, i, "exportResult")
    }

    @ActivityCallback
    private fun exportResult(call: PluginCall, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) { call.resolve(JSObject().put("saved", false)); return }
        val ok = runCatching { context.contentResolver.openOutputStream(uri)!!.use { it.write((pendingExport ?: "").toByteArray()) } }.isSuccess
        pendingExport = null
        call.resolve(JSObject().put("saved", ok))
    }
}
