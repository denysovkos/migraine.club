-- name: UserRole :one
SELECT role FROM "user" WHERE id = $1 LIMIT 1;

-- name: SetUserRole :many
UPDATE "user" SET role = @role, updated_at = @now WHERE id = @id RETURNING id;

-- name: UsersWithRoles :many
SELECT id, role, is_doctor, is_doctor_verified, created_at FROM "user"
WHERE id ILIKE @pattern ORDER BY created_at DESC LIMIT @lim;
