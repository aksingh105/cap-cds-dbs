// Usage:
// 1) cd hdlre/sample-app
// 2) Source environment: . ./setup_env.sh
//    Required vars set by setup_env.sh: HDLRE_HOST, HDLRE_PORT, HDLRE_USER, HDLRE_PASSWORD, HDLRE_DATABASE, IQDIR17, IQ_DBCAPI_DIR, LD_LIBRARY_PATH
// 3) Install deps (first run): npm install
// 4) Run the test: npm test
//
// What this test does:
// - Configures CDS to use the HDLRE database service (@cap-js/hdlre) with env credentials
// - Connects to SAP IQ/HDLRE
// - Creates a table `Books` if it does not exist
// - Inserts a sample row (with timestamp formatted for SAP IQ)
// - Reads the row back and prints it
// - Runs simple aggregations (COUNT, MAX, MIN)
// - Deletes the sample row
// - Disconnects

const cds = require('@sap/cds')

async function run() {
  // Explicitly set HDLRE SQL dialect
  cds.env.sql = cds.env.sql || {}
  cds.env.sql.dialect = 'hdlre'

  // Always use environment variables from setup_env.sh
  cds.env.requires = cds.env.requires || {}
  cds.env.requires.db = {
    kind: 'hdlre',
    impl: '@cap-js/hdlre',
    credentials: {
      host: process.env.HDLRE_HOST,
      port: Number(process.env.HDLRE_PORT || 2638),
      uid: process.env.HDLRE_USER,
      pwd: process.env.HDLRE_PASSWORD,
      dbn: process.env.HDLRE_DATABASE
    }
  }

  console.log('Using HDLRE credentials:', {
    host: cds.env.requires.db.credentials.host,
    port: cds.env.requires.db.credentials.port,
    uid: cds.env.requires.db.credentials.uid,
    dbn: cds.env.requires.db.credentials.dbn
  })

  const db = await cds.connect.to('db')

  // Create table via raw SQL using SAP IQ syntax
  await db.run(`
    CREATE TABLE IF NOT EXISTS Books (
      ID CHAR(36) PRIMARY KEY,
      title VARCHAR(100),
      author VARCHAR(100),
      price DECIMAL(9,2),
      createdAt TIMESTAMP
    );
  `)

  const now = new Date()
  // SAP IQ expects timestamp strings like 'YYYY-MM-DD HH:MM:SS'
  const ts = new Date(now.getTime() - now.getTimezoneOffset()*60000)
    .toISOString()
    .replace('T',' ')
    .replace('Z','')
    .split('.')[0]

  const book = { ID: cds.utils.uuid(), title: 'HDLRE Intro', author: 'SAP', price: 19.99, createdAt: ts }

  // INSERT using raw SQL with values
  await db.run(
    'INSERT INTO Books (ID, title, author, price, createdAt) VALUES (?, ?, ?, ?, ?)',
    [book.ID, book.title, book.author, book.price, book.createdAt]
  )

  // SELECT using raw SQL
  const rows = await db.run('SELECT ID, title, author, price, createdAt FROM Books WHERE ID = ?', [book.ID])
  console.log('Read rows:', rows)

  // Aggregations using raw SQL
  const agg = await db.run('SELECT COUNT(*) AS cnt, MAX(price) AS maxPrice, MIN(price) AS minPrice FROM Books')
  console.log('Agg:', agg)

  // DELETE using raw SQL
  await db.run('DELETE FROM Books WHERE ID = ?', [book.ID])

  await db.disconnect()
}

run().catch(e => {
  console.error(e)
  process.exit(1)
})
