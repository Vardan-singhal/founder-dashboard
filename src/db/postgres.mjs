import pg from 'pg';

const tables = [
  'crm_workspaces', 'crm_sessions', 'crm_rate_limits', 'crm_password_resets',
  'crm_push_subscriptions', 'crm_billing_documents', 'crm_billing_chunks',
  'crm_location_challenges', 'crm_location_otps', 'crm_location_audit', 'crm_location_devices',
];
const expiring = tables.filter((name) => !['crm_workspaces', 'crm_location_devices'].includes(name));
const dates = ['absoluteExpiresAt', 'expiresAt', 'createdAt', 'at', 'usedAt', 'boundAt', 'resetAt'];
const comparisons = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' };

function fieldPath(field) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/.test(field)) throw new Error('Invalid database field');
  return field.split('.');
}

function column(field, text = false) {
  return 'doc ' + (text ? '#>>' : '#>') + " '{" + fieldPath(field).join(',') + "}'";
}

function where(filter, values) {
  const param = (value) => '$' + values.push(value);
  const json = (value) => param(JSON.stringify(value)) + '::jsonb';
  return Object.entries(filter).map(([field, rule]) => {
    if (field === '$or') return '(' + rule.map((part) => where(part, values)).join(' OR ') + ')';
    if (field === 'state.websites.secret') return column('state.websites') + ' @> ' + json([{ secret: rule }]);
    const expr = column(field);
    const eq = (value) => {
      if (value == null) return '(' + expr + " IS NULL OR " + expr + " = 'null'::jsonb)";
      return field === '_id' ? '_id = ' + param(value) : expr + ' = ' + json(value);
    };
    if (rule == null || typeof rule !== 'object' || rule instanceof Date || Array.isArray(rule)) return eq(rule);
    if ('$in' in rule) return '(' + (rule.$in.map(eq).join(' OR ') || 'FALSE') + ')';
    if ('$exists' in rule) return expr + (rule.$exists ? ' IS NOT NULL' : ' IS NULL');
    if ('$regex' in rule) return column(field, true) + (rule.$options === 'i' ? ' ~* ' : ' ~ ') + param(rule.$regex);
    return Object.entries(rule).map(([op, value]) => {
      if (!Object.hasOwn(comparisons, op)) throw new Error('Unsupported database comparison');
      return expr + ' ' + comparisons[op] + ' ' + json(value);
    }).join(' AND ');
  }).join(' AND ') || 'TRUE';
}

function decode(row, projection) {
  if (!row) return null;
  const doc = row.doc;
  for (const field of dates) if (typeof doc[field] === 'string') doc[field] = new Date(doc[field]);
  if (row.bytes) doc.bytes = row.bytes;
  return projection ? Object.fromEntries(Object.entries(doc).filter(([key]) => key === '_id' || projection[key])) : doc;
}

function apply(doc, update, insert = false) {
  if (insert) Object.assign(doc, update.$setOnInsert);
  Object.assign(doc, update.$set);
  for (const key of Object.keys(update.$unset || {})) delete doc[key];
  for (const [key, amount] of Object.entries(update.$inc || {})) doc[key] = (doc[key] ?? 0) + amount;
  for (const [key, value] of Object.entries(update.$max || {})) {
    if (doc[key] == null || doc[key] < value) doc[key] = value;
  }
  return doc;
}

// PostgreSQL records for the CRM's existing aggregates. Binary PDF chunks are kept in bytea.
class Records {
  constructor(db, table) {
    this.db = db;
    this.name = db.schema + '.' + table;
    this.binary = table === 'crm_billing_chunks';
    this.columns = this.binary ? 'doc, bytes' : 'doc';
  }

  async select(filter, { session, projection, sort, limit, offset, lock } = {}) {
    const values = [];
    const predicate = where(filter, values);
    const order = sort && Object.entries(sort).map(([key, dir]) =>
      (key === '_id' ? '_id' : column(key)) + (dir < 0 ? ' DESC' : ' ASC')).join(', ');
    const page = (limit === undefined ? '' : ' LIMIT $' + values.push(limit)) +
      (offset === undefined ? '' : ' OFFSET $' + values.push(offset));
    const sql = 'SELECT ' + this.columns + ' FROM ' + this.name + ' WHERE ' + predicate +
      (order ? ' ORDER BY ' + order : '') + page + (lock ? ' FOR UPDATE' : '');
    const result = await this.db.query(sql, values, session);
    return result.rows.map((row) => decode(row, projection));
  }

  async findOne(filter, options) { return (await this.select(filter, { ...options, limit: 1 }))[0] ?? null; }

  find(filter, options) {
    const query = { ...options };
    const cursor = {
      sort(value) { query.sort = value; return cursor; },
      skip(value) { query.offset = value; return cursor; },
      limit(value) { query.limit = value; return cursor; },
      toArray: () => this.select(filter, query),
    };
    return cursor;
  }

  async countDocuments(filter = {}) {
    const values = [];
    const result = await this.db.query('SELECT count(*) AS count FROM ' + this.name + ' WHERE ' + where(filter, values), values);
    return Number(result.rows[0].count);
  }

  insertOne({ bytes, ...doc }, { session, ignoreConflict } = {}) {
    const values = [doc._id, JSON.stringify(doc)];
    if (this.binary) values.push(bytes);
    return this.db.query('INSERT INTO ' + this.name + (this.binary ? ' (_id, doc, bytes) VALUES ($1, $2, $3)' : ' (_id, doc) VALUES ($1, $2)') +
      (ignoreConflict ? ' ON CONFLICT (_id) DO NOTHING' : ''), values, session);
  }

  async insertMany(docs) {
    if (!docs.length) return;
    const values = [];
    const rows = docs.map((doc) => '($' + values.push(doc._id) + ', $' + values.push(JSON.stringify(doc)) + '::jsonb)');
    await this.db.query('INSERT INTO ' + this.name + ' (_id, doc) VALUES ' + rows.join(', ') + ' ON CONFLICT (_id) DO NOTHING', values);
  }

  async mutate(filter, update, { session, upsert, projection }) {
    if (Object.keys(update).some((op) => !['$set', '$setOnInsert', '$unset', '$inc', '$max'].includes(op))) {
      throw new Error('Unsupported database update');
    }
    const run = async (connection) => {
      const options = { session: connection, lock: true };
      let row = await this.findOne(filter, options);
      if (!row && upsert) {
        const inserted = apply({ _id: filter._id }, update, true);
        const result = await this.insertOne(inserted, { ...options, ignoreConflict: true });
        if (result.rowCount) return { modifiedCount: 0, document: decode({ doc: inserted }, projection) };
        row = await this.findOne(filter, options);
        if (!row) {
          // A competing write exists but does not satisfy the update predicate.
          // Raise PostgreSQL's unique-violation error instead of overwriting it.
          await this.insertOne(inserted, options);
          return { modifiedCount: 0, document: decode({ doc: inserted }, projection) };
        }
      }
      if (!row) return { modifiedCount: 0, document: null };
      if (Object.keys(update).some((key) => key !== '$setOnInsert')) {
        const { bytes, ...doc } = apply(row, update);
        await this.db.query('UPDATE ' + this.name + ' SET doc = $2 WHERE _id = $1', [doc._id, JSON.stringify(doc)], connection);
      }
      return { modifiedCount: 1, document: decode({ doc: row }, projection) };
    };
    return session ? run(session) : this.db.transaction(run, false);
  }

  updateOne(filter, update, options = {}) { return this.mutate(filter, update, options); }
  clearFields(filter, fields, { session } = {}) {
    const values = [fields];
    return this.db.query('UPDATE ' + this.name + ' SET doc = doc - $1::text[] WHERE ' + where(filter, values), values, session);
  }
  async findOneAndUpdate(filter, update, options = {}) { return (await this.mutate(filter, update, options)).document; }

  async remove(filter, session, one) {
    const values = [];
    const predicate = where(filter, values);
    const target = one ? '_id = (SELECT _id FROM ' + this.name + ' WHERE ' + predicate + ' LIMIT 1) AND (' + predicate + ')' : predicate;
    const result = await this.db.query('DELETE FROM ' + this.name + ' WHERE ' + target + (one ? ' RETURNING ' + this.columns : ''), values, session);
    return { deletedCount: result.rowCount, document: decode(result.rows[0]) };
  }

  deleteOne(filter, { session } = {}) { return this.remove(filter, session, true); }
  deleteMany(filter, { session } = {}) { return this.remove(filter, session, false); }
  async findOneAndDelete(filter) { return (await this.remove(filter, undefined, true)).document; }
}

class Postgres {
  constructor(connectionString, schema) {
    this.schemaName = schema;
    this.schema = '"' + schema + '"';
    this.pool = new pg.Pool({ connectionString, max: 6, connectionTimeoutMillis: 5000, statement_timeout: 30000 });
    this.pool.on('error', (error) => console.warn('Idle PostgreSQL connection failed', { code: error.code }));
  }

  collection(name) {
    if (!tables.includes(name)) throw new Error('Unknown CRM table');
    return new Records(this, name);
  }

  async initialize() {
    this.initialization ??= this.migrate().catch((error) => {
      this.initialization = undefined;
      throw error;
    });
    return this.initialization;
  }

  async migrate() {
    const client = await this.pool.connect();
    const schema = this.schema;
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['founder-crm-schema:' + schema]);
      await client.query('CREATE SCHEMA IF NOT EXISTS ' + schema);
      await client.query('CREATE TABLE IF NOT EXISTS ' + schema + '.crm_schema_versions (version integer PRIMARY KEY)');
      const migration = await client.query('SELECT version FROM ' + schema + '.crm_schema_versions WHERE version = 1');
      if (!migration.rowCount) {
        for (const table of tables) {
          const name = schema + '.' + table;
          await client.query('CREATE TABLE ' + name + ' (_id text PRIMARY KEY, doc jsonb NOT NULL' + (table === 'crm_billing_chunks' ? ', bytes bytea NOT NULL' : '') + ')');
          if (expiring.includes(table)) {
            await client.query('CREATE INDEX ON ' + name + " ((doc #> '{expiresAt}')) WHERE doc ? 'expiresAt'");
          }
          if (table !== 'crm_workspaces' && table !== 'crm_rate_limits') {
            await client.query('CREATE INDEX ON ' + name + " ((doc #> '{companyId}'))");
          }
        }
        const sql = `
          CREATE TABLE S.crm_account_emails (
            email text PRIMARY KEY, company_id text NOT NULL REFERENCES S.crm_workspaces(_id) ON DELETE CASCADE
          );
          CREATE INDEX ON S.crm_account_emails (company_id);
          CREATE INDEX ON S.crm_workspaces USING gin ((doc #> '{state,websites}'));
          CREATE INDEX ON S.crm_billing_chunks ((doc #> '{documentId}'), (doc #> '{index}'));
          CREATE INDEX ON S.crm_location_audit ((doc #> '{companyId}'), (doc #> '{employeeId}'), (doc #> '{at}'));
          CREATE FUNCTION S.sync_account_emails() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN
            IF TG_OP = 'UPDATE' THEN
              DELETE FROM S.crm_account_emails AS email WHERE email.company_id = NEW._id
                AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.doc #> '{state,users}') AS member WHERE member ->> 'email' = email.email);
            END IF;
            INSERT INTO S.crm_account_emails (email, company_id)
              SELECT member ->> 'email', NEW._id FROM jsonb_array_elements(NEW.doc #> '{state,users}') AS member
              WHERE NOT EXISTS (SELECT 1 FROM S.crm_account_emails AS email WHERE email.company_id = NEW._id AND email.email = member ->> 'email')
              ORDER BY member ->> 'email';
            RETURN NEW;
          END
          $$;
          CREATE TRIGGER crm_sync_account_emails AFTER INSERT OR UPDATE OF doc ON S.crm_workspaces
            FOR EACH ROW EXECUTE FUNCTION S.sync_account_emails();
          INSERT INTO S.crm_schema_versions VALUES (1);
        `;
        await client.query(sql.replaceAll('S.', schema + '.'));
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async query(sql, values, session) {
    await this.initialize();
    return (session || this.pool).query(sql, values);
  }

  async transaction(run, serializable = true) {
    await this.initialize();
    for (let attempt = 0; ; attempt++) {
      const client = await this.pool.connect();
      try {
        await client.query(serializable ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN');
        const result = await run(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (attempt >= 5 || !['40001', '40P01'].includes(error.code)) throw error;
      } finally {
        client.release();
      }
    }
  }

  async workspaceByEmail(email) {
    const result = await this.query('SELECT workspace.doc FROM ' + this.schema + '.crm_account_emails AS account JOIN ' +
      this.schema + '.crm_workspaces AS workspace ON workspace._id = account.company_id WHERE account.email = $1', [email]);
    return decode(result.rows[0]);
  }

  async latestShiftPings(companyId, shiftIds) {
    const result = await this.query('SELECT doc #>> \'{shiftId}\' AS shift_id, max(doc #>> \'{at}\') AS latest FROM ' +
      this.schema + ".crm_location_audit WHERE doc #> '{companyId}' = $1::jsonb AND doc #>> '{shiftId}' = ANY($2::text[]) " +
      "AND doc #>> '{type}' = 'report' AND doc #>> '{kind}' = 'ping' AND doc ? 'position' GROUP BY 1",
      [JSON.stringify(companyId), shiftIds]);
    return new Map(result.rows.map(({ shift_id, latest }) => [shift_id, new Date(latest)]));
  }

  async pruneExpired() {
    if ((this.nextCleanup || 0) > Date.now()) return;
    this.nextCleanup = Date.now() + 60000;
    try {
      const cutoff = JSON.stringify(new Date());
      for (const table of expiring) {
        await this.query('DELETE FROM ' + this.schema + '.' + table + " WHERE doc ? 'expiresAt' AND doc #> '{expiresAt}' <= $1::jsonb", [cutoff]);
      }
    } catch (error) {
      this.nextCleanup = 0;
      throw error;
    }
  }
}

export function getDb() {
  const url = process.env.DATABASE_URL?.trim();
  const schema = process.env.DATABASE_SCHEMA?.trim() || 'founder_crm';
  if (!url || !/^postgres(?:ql)?:\/\//.test(url)) throw new Error('Set DATABASE_URL to a PostgreSQL URL');
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema)) throw new Error('Invalid DATABASE_SCHEMA');
  const current = globalThis.founderCrmPostgres;
  if (current?.pool.options.connectionString === url && current.schemaName === schema) return current;
  globalThis.founderCrmPostgres = new Postgres(url, schema);
  return globalThis.founderCrmPostgres;
}
