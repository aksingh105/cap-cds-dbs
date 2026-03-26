const cds = require('@sap/cds');

async function undeploy() {
  console.log('🗑️  Starting HDLRE undeploy...\n');

  try {
    if (!process.env.HDLRE_HOST) {
      console.error('❌ Error: HDLRE connection environment variables not set!');
      console.error('   Please run: source ./setup_env.sh');
      process.exit(1);
    }

    cds.env.sql = cds.env.sql || {};
    cds.env.sql.dialect = 'hana';

    cds.env.requires = cds.env.requires || {};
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
    };

    // Load the model to discover table names
    const model = await cds.load(['db', 'srv']);
    const db = await cds.connect.to('db');

    // Collect table names from db-level entities only (skip service projections)
    const entities = Object.entries(model.definitions)
      .filter(([, d]) => d.kind === 'entity' && !d['@cds.autoexposed'] && !d.query)
      .map(([name]) => name);
    const tableNames = entities.map(n => n.replace(/\./g, '_'));

    // Drop in reverse order to respect foreign key dependencies
    const dropOrder = tableNames.reverse();

    console.log(`📋 Tables to drop:\n   ${dropOrder.join('\n   ')}\n`);

    for (const table of dropOrder) {
      try {
        await db.run(`DROP TABLE ${table}`);
        console.log(`✅ Dropped table: ${table}`);
      } catch (err) {
        console.warn(`⚠️  Could not drop ${table}: ${err.message}`);
      }
    }

    console.log('\n✅ Undeploy completed.');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Undeploy failed:', error.message);
    process.exit(1);
  }
}

undeploy();
