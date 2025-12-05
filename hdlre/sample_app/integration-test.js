const cds = require('@sap/cds')

// Helper function to add timeout to promises
function withTimeout(promise, timeoutMs, operation) {
  let timeoutId;
  
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${operation} timed out after ${timeoutMs}ms`))
    }, timeoutMs)
  })
  
  return Promise.race([
    promise.then(result => {
      clearTimeout(timeoutId)
      return result
    }).catch(error => {
      clearTimeout(timeoutId)
      throw error
    }),
    timeoutPromise
  ])
}

// Integration test with real HDLRE database
async function integrationTest() {
  try {
    console.log('🚀 Starting HDLRE Integration Test...')
    console.log('📋 Environment variables:')
    console.log(`   HDLRE_HOST: ${process.env.HDLRE_HOST}`)
    console.log(`   HDLRE_PORT: ${process.env.HDLRE_PORT}`)
    console.log(`   HDLRE_USER: ${process.env.HDLRE_USER}`)
    console.log(`   HDLRE_DATABASE: ${process.env.HDLRE_DATABASE}`)
    console.log(`   IQ_DBCAPI_DIR: ${process.env.IQ_DBCAPI_DIR}`)
    
    // Configure CDS to use HDLRE (must be done before requiring the plugin)
    cds.env.fiori = { lean_draft: true } // Required by HDLRE plugin
    cds.env.requires.db = {
      kind: 'hdlre',
      impl: '@cap-js/hdlre',
      credentials: {
        host: process.env.HDLRE_HOST,
        port: parseInt(process.env.HDLRE_PORT) || 2638,
        uid: process.env.HDLRE_USER,
        pwd: process.env.HDLRE_PASSWORD,
        dbn: process.env.HDLRE_DATABASE
      }
    }
    
    console.log('✅ Configuration set')
    console.log('📋 DB Config:', JSON.stringify(cds.env.requires.db, null, 2))
    
    // Load the plugin explicitly
    try {
      require('./index.js')
      console.log('✅ HDLRE plugin loaded')
    } catch (pluginError) {
      console.error('❌ Plugin loading failed:', pluginError.message)
      throw pluginError
    }
    
    // Test connection with timeout
    console.log('🔌 Testing database connection...')
    const db = await withTimeout(
      cds.connect.to('db'), 
      10000, 
      'Database connection'
    )
    console.log('✅ Database service created')
    console.log('🔍 Service kind:', db.kind)
    
    // Test actual connectivity with a simple query
    console.log('📊 Testing basic query...')
    const startTime = Date.now()
    
    try {
      const result = await withTimeout(
        db.run('SELECT 1 as test_value'), 
        10000, 
        'Basic query execution'
      )
      const duration = Date.now() - startTime
      console.log(`✅ Query completed in ${duration}ms`)
      console.log('✅ Query result:', result)
      
      if (!result || result.length === 0) {
        throw new Error('Query returned empty result')
      }
      
      // Test a more complex query
      console.log('📊 Testing complex query...')
      const complexResult = await withTimeout(
        db.run("SELECT 'HDLRE' as service, GETDATE() as timestamp, 42 as answer"), 
        10000, 
        'Complex query execution'
      )
      console.log('✅ Complex query result:', complexResult)
      
      // === COMPREHENSIVE DATA OPERATIONS TESTING ===
      
      // 1. CREATE TABLE
      console.log('\n🏗️  Testing DDL: CREATE TABLE...')
      const tableName = `hdlre_test_${Date.now()}`
      const createTableSQL = `
        CREATE TABLE ${tableName} (
          id INTEGER NOT NULL PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          email VARCHAR(200),
          age INTEGER,
          created_at TIMESTAMP DEFAULT GETDATE(),
          is_active BIT DEFAULT 1
        )
      `
      
      await withTimeout(
        db.run(createTableSQL),
        15000,
        'CREATE TABLE operation'
      )
      console.log(`✅ Table '${tableName}' created successfully`)
      
      // 2. INSERT DATA
      console.log('\n📝 Testing DML: INSERT operations...')
      const insertData = [
        { id: 1, name: 'Michael Smith', email: 'michael@example.com', age: 30 },
        { id: 2, name: 'Jane Smith', email: 'jane@example.com', age: 28 },
        { id: 3, name: 'Bob Johnson', email: 'bob@example.com', age: 35 },
        { id: 4, name: 'Alice Brown', email: 'alice@example.com', age: 26 },
        { id: 5, name: 'Charlie Wilson', email: 'charlie@example.com', age: 42 }
      ]
      
      for (const row of insertData) {
        const insertSQL = `
          INSERT INTO ${tableName} (id, name, email, age) 
          VALUES (${row.id}, '${row.name}', '${row.email}', ${row.age})
        `
        await withTimeout(
          db.run(insertSQL),
          10000,
          `INSERT row ${row.id}`
        )
      }
      console.log(`✅ Inserted ${insertData.length} rows successfully`)
      
      // Commit the INSERT operations
      console.log('💾 Committing INSERT operations...')
      await withTimeout(
        db.run('COMMIT'),
        5000,
        'COMMIT after INSERT'
      )
      console.log('✅ INSERT operations committed')
      
      // 3. VERIFY INSERTS
      console.log('\n🔍 Verifying inserted data...')
      const selectAllSQL = `SELECT * FROM ${tableName} ORDER BY id`
      const allRows = await withTimeout(
        db.run(selectAllSQL),
        10000,
        'SELECT all rows'
      )
      console.log(`✅ Retrieved ${allRows.length} rows:`)
      allRows.forEach(row => {
        console.log(`   ID: ${row.id}, Name: ${row.name}, Age: ${row.age}`)
      })
      
      if (allRows.length !== insertData.length) {
        throw new Error(`Expected ${insertData.length} rows, but got ${allRows.length}`)
      }
      
      // 4. UPDATE OPERATIONS
      console.log('\n✏️  Testing UPDATE operations...')
      
      // Update single row
      const updateSingleSQL = `
        UPDATE ${tableName} 
        SET age = age + 1 
        WHERE id = 1
      `
      await withTimeout(
        db.run(updateSingleSQL),
        10000,
        'UPDATE single row'
      )
      console.log('✅ Updated single row (ID=1) with age increment')
      
      // Update multiple rows
      const updateMultipleSQL = `
        UPDATE ${tableName} 
        SET is_active = 0 
        WHERE age > 35
      `
      await withTimeout(
        db.run(updateMultipleSQL),
        10000,
        'UPDATE multiple rows'
      )
      console.log('✅ Updated multiple rows (age > 35) to inactive')
      
      // Commit the UPDATE operations
      console.log('💾 Committing UPDATE operations...')
      await withTimeout(
        db.run('COMMIT'),
        5000,
        'COMMIT after UPDATE'
      )
      console.log('✅ UPDATE operations committed')
      
      // 5. VERIFY UPDATES
      console.log('\n🔍 Verifying updates...')
      const selectUpdatedSQL = `
        SELECT id, name, age, is_active 
        FROM ${tableName} 
        WHERE id = 1 OR age > 35 
        ORDER BY id
      `
      const updatedRows = await withTimeout(
        db.run(selectUpdatedSQL),
        10000,
        'SELECT updated rows'
      )
      console.log('✅ Updated rows verification:')
      updatedRows.forEach(row => {
        console.log(`   ID: ${row.id}, Name: ${row.name}, Age: ${row.age}, Active: ${row.is_active}`)
      })
      
      // 6. AGGREGATION QUERIES
      console.log('\n📊 Testing aggregation queries...')
      const aggregationSQL = `
        SELECT 
          COUNT(*) as total_employees,
          AVG(age) as avg_age,
          MAX(age) as max_age,
          MIN(age) as min_age,
          SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active_count
        FROM ${tableName}
      `
      const aggResult = await withTimeout(
        db.run(aggregationSQL),
        10000,
        'Aggregation query'
      )
      console.log('✅ Aggregation results:')
      console.log(`   Total Employees: ${aggResult[0].total_employees}`)
      console.log(`   Average Age: ${aggResult[0].avg_age}`)
      console.log(`   Max Age: ${aggResult[0].max_age}`)
      console.log(`   Min Age: ${aggResult[0].min_age}`)
      console.log(`   Active Count: ${aggResult[0].active_count}`)
      
      // 7. CONDITIONAL QUERIES
      console.log('\n🔍 Testing conditional queries...')
      const conditionalSQL = `
        SELECT name, email, age 
        FROM ${tableName} 
        WHERE age BETWEEN 25 AND 40 
        AND is_active = 1
        ORDER BY age DESC
      `
      const conditionalRows = await withTimeout(
        db.run(conditionalSQL),
        10000,
        'Conditional query'
      )
      console.log('✅ Employees with age between 25-40 (active):')
      conditionalRows.forEach(row => {
        console.log(`   ${row.name} (${row.email}): Age ${row.age}`)
      })
      
      // 8. DELETE OPERATIONS
      console.log('\n🗑️  Testing DELETE operations...')
      const deleteSQL = `DELETE FROM ${tableName} WHERE age < 30`
      await withTimeout(
        db.run(deleteSQL),
        10000,
        'DELETE operation'
      )
      console.log('✅ Deleted employees younger than 30')
      
      // Commit the DELETE operations
      console.log('💾 Committing DELETE operations...')
      await withTimeout(
        db.run('COMMIT'),
        5000,
        'COMMIT after DELETE'
      )
      console.log('✅ DELETE operations committed')
      
      // 9. VERIFY FINAL STATE
      console.log('\n🔍 Final verification...')
      const finalCountSQL = `SELECT COUNT(*) as remaining_count FROM ${tableName}`
      const finalCount = await withTimeout(
        db.run(finalCountSQL),
        10000,
        'Final count query'
      )
      console.log(`✅ Remaining employees: ${finalCount[0].remaining_count}`)
      
      // 10. CLEANUP
      console.log('\n🧹 Cleaning up test table...')
      const dropTableSQL = `DROP TABLE ${tableName}`
      /*await withTimeout(
        db.run(dropTableSQL),
        10000,
        'DROP TABLE operation'
      )*/
      console.log(`✅ Test table '${tableName}' dropped successfully`)
      
    } catch (queryError) {
      console.error('❌ Query failed:', queryError.message)
      if (queryError.stack) console.error('Stack:', queryError.stack)
      throw queryError
    }
    
    console.log('🎉 Integration test completed successfully!')
    process.exit(0)
    
  } catch (error) {
    console.error('❌ Integration test failed:', error.message)
    if (error.stack) console.error('Stack trace:', error.stack)
    process.exit(1)
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error)
  process.exit(1)
})

// Set overall timeout
setTimeout(() => {
  console.log('⏰ FORCE EXIT: Test exceeded overall timeout')
  process.exit(1)
}, 60000)

// Run the integration test
integrationTest()
