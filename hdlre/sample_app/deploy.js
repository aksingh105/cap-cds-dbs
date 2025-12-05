/**
 * Deployment script for HDLRE Sample Application
 * 
 * This script:
 * 1. Loads the CDS model
 * 2. Compiles it to HDLRE-specific SQL
 * 3. Deploys to the configured HDLRE database
 * 4. Loads initial data from CSV files
 */

const cds = require('@sap/cds');
const path = require('path');

async function deploy() {
  console.log('🚀 Starting HDLRE deployment...\n');

  try {
    // Configure HDLRE dialect
    cds.env.sql = cds.env.sql || {};
    cds.env.sql.dialect = 'hana'; // Use HANA dialect for HDLRE (T-SQL compatible)

    // Ensure database configuration
    if (!process.env.HDLRE_HOST) {
      console.error('❌ Error: HDLRE connection environment variables not set!');
      console.error('   Please run: source ./setup_env.sh');
      process.exit(1);
    }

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

    console.log('📋 Deployment configuration:');
    console.log(`   Database: ${cds.env.requires.db.credentials.host}:${cds.env.requires.db.credentials.port}`);
    console.log(`   User: ${cds.env.requires.db.credentials.uid}`);
    console.log(`   Database: ${cds.env.requires.db.credentials.dbn}`);
    console.log(`   Dialect: ${cds.env.sql.dialect}\n`);

    // Load model
    console.log('📦 Loading CDS model...');
    const model = await cds.load(['db', 'srv']);
    console.log('✅ Model loaded\n');

    // Deploy to database
    console.log('🚀 Deploying to HDLRE database...');
    
    await cds.deploy(model).to('db');
    console.log('✅ Database schema deployed\n');

    // Load initial data
    console.log('📊 Initial data loaded from CSV files\n');
    console.log('   ✅ Data deployment complete');

    console.log('\n✅ Deployment completed successfully! 🎉\n');
    console.log('You can now start the application with:');
    console.log('   npm start\n');

    process.exit(0);

  } catch (error) {
    console.error('\n❌ Deployment failed:');
    console.error(error);
    console.error('\nTroubleshooting:');
    console.error('1. Ensure SAP IQ server is running');
    console.error('2. Verify credentials in environment variables');
    console.error('3. Check that LD_LIBRARY_PATH includes SAP IQ client libraries');
    console.error('4. Verify database user has CREATE TABLE permissions\n');
    process.exit(1);
  }
}

// Run deployment
deploy();
