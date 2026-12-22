-- name: CalendarEpisodes :many
-- Attacks touching [@from_ts, @to_ts): one that began before the month and
-- ran into it counts on its days inside the month.
SELECT id, start_time, end_time, is_ongoing, attack_type, intensity, pain_location, pain_location_other,
  pain_type, pain_type_other, symptoms, symptoms_other, triggers, triggers_other, notes
FROM episode
WHERE user_id = @user_id AND start_time < @to_ts
  AND (end_time > @from_ts OR start_time >= @from_ts OR (end_time IS NULL AND is_ongoing))
ORDER BY start_time ASC, id ASC;

-- name: CalendarDoses :many
-- Every acute medicine taken, once: acute doses with their answers, and intakes
-- that were not also saved as a dose (same medicine, same time).
SELECT d.taken_at, d.dose, d.unit, NULL::text AS medication_name, um.custom_name, mc.canonical_name, o.helped
FROM acute_doses d
INNER JOIN user_medications um ON d.medication_id = um.id AND um.user_id = d.user_id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
LEFT JOIN dose_outcomes o ON o.dose_id = d.id AND o.user_id = d.user_id
WHERE d.user_id = @user_id AND um.is_acute = true AND d.taken_at >= @from_ts AND d.taken_at < @to_ts
UNION ALL
SELECT mi.taken_at, mi.dose, mi.unit, mi.medication_name, um.custom_name, mc.canonical_name, NULL::text AS helped
FROM medication_intakes mi
LEFT JOIN user_medications um ON mi.user_medication_id = um.id AND um.user_id = mi.user_id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE mi.user_id = @user_id AND COALESCE(um.is_acute, true) AND mi.taken_at >= @from_ts AND mi.taken_at < @to_ts
  AND NOT EXISTS (SELECT 1 FROM acute_doses p WHERE p.user_id = mi.user_id AND p.medication_id = mi.user_medication_id AND p.taken_at = mi.taken_at)
ORDER BY taken_at ASC;

-- name: CalendarDiary :many
SELECT local_date, day_type, notes FROM daily_diary_entry
WHERE user_id = @user_id AND local_date >= @from_date AND local_date <= @to_date;
