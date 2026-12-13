/**
 * Safety guard: refuse to run unless the test database and Redis are the project's docker services
 * (postgres :5433/chess, redis :6380). Runs before every test file, including unit tests.
 */
const db = process.env['DATABASE_URL'] ?? ''
const redis = process.env['REDIS_URL'] ?? ''
if (!db.includes('@localhost:5433/chess')) throw new Error(`Refusing to run tests: DATABASE_URL is not the project test DB (:5433/chess)`)
if (!/^redis:\/\/localhost:6380\/?$/.test(redis)) throw new Error(`Refusing to run tests: REDIS_URL is not the project Redis (:6380)`)
