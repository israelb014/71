package com.ibfix.seventyone

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Length
import androidx.health.connect.client.units.Mass
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset

/** DEBUG BUILDS ONLY: writes sample records (like Garmin + app 70) into Health Connect on the emulator. */
@CapacitorPlugin(name = "DebugSeed")
class DebugSeedPlugin : Plugin() {
    @PluginMethod
    fun seed(call: PluginCall) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val c = HealthConnectClient.getOrCreate(context)
                val zone = ZoneId.systemDefault()
                val off: ZoneOffset = zone.rules.getOffset(java.time.Instant.now())
                val days = call.getInt("days", 1)!!
                val recs = mutableListOf<androidx.health.connect.client.records.Record>()
                for (i in 0 until days) {
                    val d = LocalDate.now(zone).minusDays(i.toLong())
                    val t = { h: Int, m: Int -> d.atTime(h, m).atZone(zone).toInstant() }
                    val md = Metadata.manualEntry()
                    recs += StepsRecord(t(8, 0), off, t(12, 0), off, 8420, md)
                    recs += SleepSessionRecord(t(0, 0).minusSeconds(3600), off, t(6, 0), off, md)
                    recs += NutritionRecord(t(13, 0), off, t(13, 20), off, protein = Mass.grams(112.0), metadata = md)
                    recs += ExerciseSessionRecord(t(17, 0), off, t(18, 0), off, md, ExerciseSessionRecord.EXERCISE_TYPE_BIKING)
                    recs += DistanceRecord(t(17, 0), off, t(18, 0), off, Length.kilometers(18.0), md)
                    recs += ExerciseSessionRecord(t(19, 0), off, t(19, 45), off, md, ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING)
                }
                c.insertRecords(recs)
                call.resolve(JSObject().put("ok", true))
            } catch (e: Exception) { call.reject(e.toString()) }
        }
    }
    @Suppress("unused") private val write = HealthPermission.getWritePermission(StepsRecord::class)
}
