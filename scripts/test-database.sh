# Sourced by mise tasks. Each worktree gets its own test database, because the database tests empty the database they run in.
TEST_DATABASE_ADMIN_URL="postgres://spooled:spooled@localhost:5432/spooled"

test_database_name() {
	local worktree
	worktree="$(basename "$1" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '_')"
	echo "spooled_${worktree}_test"
}
