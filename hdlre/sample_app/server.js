/**
 * Server entry point for HDLRE Sample Application
 * 
 * Usage:
 * 1. Source environment: source setup_env.sh
 * 2. Start server: node server.js
 * 3. Access services in browser at http://localhost:4004
 */

const cds = require('@sap/cds');

// Configure HDLRE database connection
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

// Configure HDLRE SQL dialect
cds.env.sql = cds.env.sql || {};
cds.env.sql.dialect = 'hana'; // Use HANA dialect for HDLRE (T-SQL compatible)

// Enable lean draft (required for HDLRE)
cds.env.fiori = cds.env.fiori || {};
cds.env.fiori.lean_draft = true;

// Start server
const PORT = process.env.PORT || 4004;

cds.on('bootstrap', (app) => {
  console.log('🚀 Bootstrapping HDLRE Sample Application...');
  console.log('📋 Database Configuration:');
  console.log(`   Host: ${process.env.HDLRE_HOST || 'NOT SET'}`);
  console.log(`   Port: ${process.env.HDLRE_PORT || 2638}`);
  console.log(`   User: ${process.env.HDLRE_USER || 'NOT SET'}`);
  console.log(`   Database: ${process.env.HDLRE_DATABASE || 'NOT SET'}`);
  console.log();
});

/*
// Deploy database schema before serving
cds.once('listening', async () => {
  try {
    console.log('📦 Deploying database schema test...');
    const db = await cds.connect.to('db');
    await cds.deploy(cds.model).to(db);
    console.log('✅ Database schema deployed successfully');
    console.log();
  } catch (error) {
    console.error('❌ Failed to deploy database schema:', error.message);
    console.error('   The application may not work correctly.');
    console.error('   Please check your database connection and try again.');
    console.error();
  }
});
*/

cds.on('served', (services) => {
  const hostname = require('os').hostname();
  const externalHost = `${hostname}.development.c.na-us-1.cloud.sap`;
  
  console.log('✅ Services started:');
  for (const service of services) {
    console.log(`   - ${service.name} at ${service.path || 'N/A'}`);
  }
  console.log(`\n🌐 Application running on:`);
  console.log(`   Local:    http://localhost:${PORT}`);
  console.log(`   External: http://${externalHost}:${PORT}`);
  console.log();
  console.log(`📖 Service endpoints:`);
  console.log(`   - Index:           http://localhost:${PORT}/`);
  console.log(`                      http://${externalHost}:${PORT}/`);
  console.log();
  console.log(`   - Catalog Service: http://localhost:${PORT}/browse`);
  console.log(`                      http://${externalHost}:${PORT}/browse`);
  console.log(`     • Books:         http://localhost:${PORT}/browse/Books`);
  console.log(`     • Authors:       http://localhost:${PORT}/browse/Authors`);
  console.log(`     • Genres:        http://localhost:${PORT}/browse/Genres`);
  console.log();
  console.log(`   - Admin Service:   http://localhost:${PORT}/admin`);
  console.log(`                      http://${externalHost}:${PORT}/admin`);
  console.log(`     • Books:         http://localhost:${PORT}/admin/Books`);
  console.log(`     • Authors:       http://localhost:${PORT}/admin/Authors`);
  console.log(`     • Orders:        http://localhost:${PORT}/admin/Orders`);
  console.log();
  console.log(`   - Metadata:        http://localhost:${PORT}/$metadata`);
  console.log();
  console.log('💡 Tip: Click on the external URLs to access from your browser');
  console.log();
});

module.exports = cds.server;
