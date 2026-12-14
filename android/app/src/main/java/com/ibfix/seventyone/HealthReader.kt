package com.ibfix.seventyone

import android.content.Context
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass

/** Reads Health Connect into per-day totals: s steps, p protein g, k strength workouts, w exercise sessions, z sleep min, c cycling km, m longest ride km. */
object HealthReader {
    val STEPS = HealthPermission.getReadPermission(StepsRecord::class)
    val SLEEP = HealthPermission.getReadPermission(SleepSessionRecord::class)
    val EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    val DISTANCE = HealthPermission.getReadPermission(DistanceRecord::class)
    val NUTRITION = HealthPermission.getReadPermission(NutritionRecord::class)
    const val BACKGROUND = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
    val ALL = setOf(STEPS, SLEEP, EXERCISE, DISTANCE, NUTRITION, BACKGROUND)

    private val STRENGTH = setOf(ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING)
    private val BIKING = setOf(ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY)

    fun availability(ctx: Context): String = when (HealthConnectClient.getSdkStatus(ctx)) {
        HealthConnectClient.SDK_AVAILABLE -> "available"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
        else -> "not_installed"
    }

    suspend fun granted(ctx: Context): Set<String> =
        if (availability(ctx) != "available") emptySet()
        else HealthConnectClient.getOrCreate(ctx).permissionController.getGrantedPermissions()

    private suspend fun <T : Record> readAll(client: HealthConnectClient, cls: KClass<T>, range: TimeRangeFilter): List<T> {
        val out = mutableListOf<T>()
        var token: String? = null
        do {
            val r = client.readRecords(ReadRecordsRequest(cls, range, pageToken = token))
            out += r.records
            token = r.pageToken
        } while (!token.isNullOrEmpty())
        return out
    }

    /** Days from [from] to today (local time). Missing permissions or data simply count as 0. */
    suspend fun read(ctx: Context, from: LocalDate): JSONObject {
        val client = HealthConnectClient.getOrCreate(ctx)
        val g = client.permissionController.getGrantedPermissions()
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val days = linkedMapOf<LocalDate, DoubleArray>()
        var d = from
        while (!d.isAfter(today)) { days[d] = DoubleArray(7); d = d.plusDays(1) }
        fun day(x: LocalDate) = days[x]
        val start = from.atStartOfDay()
        val end = today.plusDays(1).atStartOfDay()
        val fromI = start.atZone(zone).toInstant()
        val nowI = Instant.now()

        if (STEPS in g) runCatching {
            client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, end), Period.ofDays(1)))
                .forEach { r -> day(r.startTime.toLocalDate())?.let { it[0] = (r.result[StepsRecord.COUNT_TOTAL] ?: 0L).toDouble() } }
        }.onFailure { Log.w("71", "steps", it) }
        // Fallback when the source is not in Health Connect's priority list (aggregate = 0): raw records, best single source per day
        if (STEPS in g) runCatching {
            val bySrc = HashMap<Pair<LocalDate, String>, Double>()
            for (r in readAll(client, StepsRecord::class, TimeRangeFilter.between(fromI, nowI))) {
                val k = r.startTime.atZone(zone).toLocalDate() to r.metadata.dataOrigin.packageName
                bySrc[k] = (bySrc[k] ?: 0.0) + r.count
            }
            for ((k, v) in bySrc) day(k.first)?.let { it[0] = maxOf(it[0], v) }
        }.onFailure { Log.w("71", "steps raw", it) }
        if (NUTRITION in g) runCatching {
            client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(setOf(NutritionRecord.PROTEIN_TOTAL), TimeRangeFilter.between(start, end), Period.ofDays(1)))
                .forEach { r -> day(r.startTime.toLocalDate())?.let { it[1] = r.result[NutritionRecord.PROTEIN_TOTAL]?.inGrams ?: 0.0 } }
        }.onFailure { Log.w("71", "protein", it) }
        if (SLEEP in g) runCatching {
            // a night belongs to the day it ends on
            for (s in readAll(client, SleepSessionRecord::class, TimeRangeFilter.between(fromI.minus(Duration.ofHours(18)), nowI))) {
                val endDate = s.endTime.atZone(zone).toLocalDate()
                val dd = day(endDate) ?: continue
                var ms = Duration.between(s.startTime, s.endTime).toMillis()
                for (st in s.stages) if (st.stage == SleepSessionRecord.STAGE_TYPE_AWAKE || st.stage == SleepSessionRecord.STAGE_TYPE_OUT_OF_BED || st.stage == SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED)
                    ms -= Duration.between(st.startTime, st.endTime).toMillis()
                dd[4] += maxOf(0L, ms) / 60000.0
            }
        }
        if (EXERCISE in g) runCatching {
            val seen = mutableListOf<ExerciseSessionRecord>()
            for (s in readAll(client, ExerciseSessionRecord::class, TimeRangeFilter.between(fromI, nowI))) {
                // the same workout written by two apps counts once
                if (seen.any { it.exerciseType == s.exerciseType && Duration.between(it.startTime, s.startTime).abs() < Duration.ofMinutes(10) }) continue
                seen += s
                val dd = day(s.startTime.atZone(zone).toLocalDate()) ?: continue
                dd[3] += 1.0
                if (s.exerciseType in STRENGTH) dd[2] += 1.0
                if (s.exerciseType in BIKING && DISTANCE in g) {
                    val km = runCatching {
                        client.aggregate(AggregateRequest(setOf(DistanceRecord.DISTANCE_TOTAL), TimeRangeFilter.between(s.startTime, s.endTime)))[DistanceRecord.DISTANCE_TOTAL]?.inKilometers ?: 0.0
                    }.onFailure { Log.w("71", "distance", it) }.getOrDefault(0.0).let { agg ->
                        if (agg > 0) agg else runCatching {
                            readAll(client, DistanceRecord::class, TimeRangeFilter.between(s.startTime, s.endTime))
                                .groupBy { it.metadata.dataOrigin.packageName }.values.maxOfOrNull { l -> l.sumOf { it.distance.inKilometers } } ?: 0.0
                        }.getOrDefault(0.0)
                    }
                    dd[5] += km
                    dd[6] = maxOf(dd[6], km)
                }
            }
        }
        val out = JSONObject()
        for ((k, v) in days) out.put(k.toString(), JSONObject()
            .put("s", Math.round(v[0])).put("p", Math.round(v[1] * 10) / 10.0).put("k", v[2].toInt()).put("w", v[3].toInt())
            .put("z", Math.round(v[4])).put("c", Math.round(v[5] * 100) / 100.0).put("m", Math.round(v[6] * 100) / 100.0))
        return out
    }
}
