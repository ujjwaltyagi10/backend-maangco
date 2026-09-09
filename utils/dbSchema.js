// Adds columns to an existing table only if they're not already there — safe to
// run on every boot. `columns` maps snake_case DB column names (matching each
// model's `underscored: true` convention) to Sequelize column specs.
//
// The describeTable-then-addColumn check isn't atomic, so two instances booting
// at the same time (e.g. concurrent serverless cold starts) can both decide a
// column is missing and race to add it — swallow the resulting "already exists"
// error (Postgres 42701) rather than crash startup over a harmless duplicate.
export async function ensureColumns(sequelize, tableName, columns) {
  const qi = sequelize.getQueryInterface();
  const existing = await qi.describeTable(tableName);
  for (const [name, spec] of Object.entries(columns)) {
    if (!existing[name]) {
      try {
        await qi.addColumn(tableName, name, spec);
      } catch (err) {
        if (err.parent?.code !== "42701") throw err;
      }
    }
  }
}
