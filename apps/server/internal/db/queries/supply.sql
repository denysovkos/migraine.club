-- name: MedicationSupplyRows :many
SELECT um.id, um.custom_name, mc.canonical_name, um.medication_class, um.stock_count, um.stock_counted_at,
  um.low_stock_threshold, um.monthly_dose_limit,
  (SELECT count(*) FROM acute_doses d
    WHERE d.user_id = um.user_id AND d.medication_id = um.id
      AND um.stock_counted_at IS NOT NULL AND d.taken_at > um.stock_counted_at)::int AS doses_since_count,
  (SELECT count(*) FROM acute_doses d
    WHERE d.user_id = um.user_id AND d.medication_id = um.id
      AND d.taken_at >= @month_start AND d.taken_at < @month_end)::int AS doses_this_month
FROM user_medications um
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE um.user_id = @user_id
  AND (sqlc.narg('id')::uuid IS NULL OR um.id = sqlc.narg('id')::uuid)
  AND (sqlc.narg('id')::uuid IS NOT NULL OR um.stock_count IS NOT NULL OR um.monthly_dose_limit IS NOT NULL)
ORDER BY lower(COALESCE(NULLIF(um.custom_name, ''), mc.canonical_name, '')), um.id;

-- name: MedicationSupplySettings :one
SELECT id, stock_count, stock_counted_at, low_stock_threshold, monthly_dose_limit
FROM user_medications WHERE user_id = @user_id AND id = @id;

-- name: SetMedicationSupply :exec
UPDATE user_medications SET
  stock_count = sqlc.narg('stock_count'),
  stock_counted_at = sqlc.narg('stock_counted_at'),
  low_stock_threshold = sqlc.narg('low_stock_threshold'),
  monthly_dose_limit = sqlc.narg('monthly_dose_limit')
WHERE user_id = @user_id AND id = @id;
