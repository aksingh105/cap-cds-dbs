const { SQLService } = require('@cap-js/db-service')
const cds = require('@sap/cds')
const { Readable } = require('stream')
const sessionVariableMap = require('./session.json')
const CQN2HDLRE = require('./cqn2sql-hdlre')

const DEBUG = cds.debug('sql|db')

/**
 * HDLRE (HANA Datalake Relational Engine) Database Service
 * 
 * This service provides SAP IQ database connectivity using the official @sap/iq-client driver.
 * It extends the base SQLService with SAP IQ specific functionality and connection pooling.
 */
class HDLREService extends SQLService {
  
  // Use custom CQN2SQL converter for SAP IQ specific SQL generation
  static CQN2SQL = CQN2HDLRE
  
  init() {
    // Set database kind for CDS
    this.kind = 'hdlre'
    this._queryCache = {}

    // Set up event handlers for transactions
    console.log('🔍 HDLRE init() called, about to call super.init()')
    
    const result = super.init()
    
    console.log('🔍 After super.init(), this.pool =', !!this.pool)
    return result
  }

  get factory() {
    console.log('🔍 FACTORY getter called')
    
    if (this._factory) return this._factory

    // Don't load @sap/iq-client here - do it lazily in the create function
    // This allows the service to be instantiated even if the library isn't available
    this._factory = {
      options: {
        min: 0,
        max: 10,
        acquireTimeoutMillis: 30000,
        createTimeoutMillis: 30000,
        destroyTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
        ...this.options?.pool
      },
      create: async (tenant) => {
        console.log('🏭 Factory.create called for tenant:', tenant)
        
        // Lazy-load SAP IQ client only when actually creating a connection
        let iqClient
        try {
          iqClient = require('@sap/iq-client')
        } catch (error) {
          throw new Error(`Failed to load @sap/iq-client: ${error.message}`)
        }
        
        const options = this.options?.credentials || this.options || {}
        console.log('🔍 FACTORY: credentials =', JSON.stringify({
          host: options.host,
          port: options.port,
          uid: options.uid || options.user,
          pwd: options.pwd || options.password ? '***' : 'NOT SET',
          dbn: options.dbn || options.database
        }, null, 2))
        
        // Prepare SAP IQ connection configuration
        const iqConfig = {
            uid: options.uid || options.user,
            pwd: options.pwd || options.password,
            dbn: options.dbn || options.database,
            host: `${options.host || 'localhost'}:${options.port || 2638}`
        };
        
        // Only add optional parameters if they are defined
        if (options.engine) iqConfig.eng = options.engine;
        
        console.log('🔗 Creating SAP IQ connection with config:', {
          uid: iqConfig.uid,
          pwd: iqConfig.pwd ? '***' : 'NOT SET',
          dbn: iqConfig.dbn,
          host: iqConfig.host,
          eng: iqConfig.eng
        })
        
        try {
          // SAP IQ client API: createConnection returns connection object, then call connect()
          return new Promise((resolve, reject) => {
            const connection = iqClient.createConnection()
            
            connection.connect(iqConfig, (err) => {
              if (err) {
                console.error('❌ SAP IQ connection failed:', err.message)
                reject(err)
              } else {
                console.log('✅ SAP IQ connection created successfully')
                resolve(connection)
              }
            })
          })
        } catch (error) {
          console.error('❌ SAP IQ connection error:', error.message)
          throw error
        }
      },
      
      destroy: (connection) => {
        if (connection && typeof connection.disconnect === 'function') {
          connection.disconnect(() => {})
        }
      },
      
      validate: (connection) => connection && connection.connected
    }

    return this._factory
  }

  // Required by cds.deploy() to display deployment target
  url4(tenant) {
    const creds = this.options?.credentials || this.options || {};
    return `hdlre://${creds.host}:${creds.port || 2638}/${creds.dbn || creds.database}`;
  }

  async set(variables) {
    // SAP IQ supports session variables similar to HANA
    // For now, we'll implement a minimal version that doesn't fail
    // In a full implementation, you might want to use temporary tables or connection-level variables
    console.log('🔧 set() called with variables:', Object.keys(variables || {}));
    
    // Map CDS session context variables to SAP IQ equivalents if needed
    const env = {}
    for (let name in variables) {
      env[sessionVariableMap[name] || name] = variables[name]
    }
    
    // For SAP IQ, we don't have direct SESSION_CONTEXT support like HANA
    // But we can store these in memory for this connection
    if (!this.dbc) {
      console.log('⚠️  No connection yet, session variables will be set when connection is established');
      return
    }
    
    // Store session context in the connection object for later use
    this.dbc._sessionContext = this.dbc._sessionContext || {}
    Object.assign(this.dbc._sessionContext, env)
    
    console.log('✅ Session variables stored:', Object.keys(env));
  }

  async ensureDBC() {
    if (!this.dbc) {
      console.log('🔍 No this.dbc found, trying to create connection...')
      try {
        this.dbc = await this.factory.create()
        console.log('✅ Connection created and assigned to this.dbc')
      } catch (error) {
        console.error('❌ Failed to create connection:', error.message)
        throw cds.error`Database connection failed: ${error.message}`
      }
    }
    return this.dbc
  }

  async run(sql, values = []) {
    // If sql is a function, it's a transaction callback - delegate to parent
    if (typeof sql === 'function') {
      console.log('🔧 run() detected function, delegating to super.run()');
      return super.run(sql, values);
    }
    
    // If sql is a CQN object (INSERT, SELECT, etc.), delegate to parent
    // Parent class will convert CQN to SQL using cqn2sql, then call exec()
    if (typeof sql === 'object' && sql !== null && !Array.isArray(sql)) {
      console.log('🔧 run() detected CQN object, delegating to super.run()');
      console.log('🔧 CQN:', JSON.stringify(sql).substring(0, 200));
      try {
        const result = await super.run(sql, values);
        console.log('✅ super.run() succeeded for CQN');
        return result;
      } catch (error) {
        console.error('❌ super.run() failed for CQN:', error);
        console.error('❌ Error stack:', error?.stack);
        throw error;
      }
    }
    
    // Handle array of SQL statements
    if (Array.isArray(sql)) {
      const results = [];
      for (const stmt of sql) {
        const result = await this.run(stmt, values);
        results.push(result);
      }
      return results;
    }
    
    // For plain SQL strings with parameters, use prepare()
    if (typeof sql === 'string' && values && values.length > 0) {
      console.log('🔧 run() detected SQL string with parameters, using prepare()');
      const stmt = await this.prepare(sql);
      // Determine if this is a SELECT query or a mutation
      const isSelect = sql.trim().toUpperCase().startsWith('SELECT');
      return isSelect ? stmt.all(values) : stmt.run(values);
    }
    
    // For plain SQL strings without parameters, call exec()
    console.log('🔧 run() detected SQL string, calling exec()');
    return this.exec(sql);
  }
  
  async exec(sql) {
    console.log('🔧 exec() called with:', typeof sql, sql?.substring ? sql.substring(0, 100) + '...' : sql);
    
    try {
      let sqlStr = typeof sql === 'string' ? sql : String(sql);
      
      // Handle transaction events
      if (sqlStr === 'BEGIN') sqlStr = 'BEGIN TRANSACTION';
      if (sqlStr === 'COMMIT') sqlStr = 'COMMIT';
      if (sqlStr === 'ROLLBACK') sqlStr = 'ROLLBACK';
      
      // Convert HANA-specific types to SAP IQ compatible types
      sqlStr = sqlStr.replace(/\bNVARCHAR\b/gi, 'VARCHAR');
      sqlStr = sqlStr.replace(/\bNVARCHAR2\b/gi, 'VARCHAR');
      sqlStr = sqlStr.replace(/\bNCLOB\b/gi, 'CLOB');
      
      // Replace HANA-specific SESSION_CONTEXT with a default value for SAP IQ
      // SESSION_CONTEXT('LOCALE') is used for i18n - default to 'en' if not supported
      sqlStr = sqlStr.replace(/SESSION_CONTEXT\s*\(\s*'LOCALE'\s*\)/gi, "'en'");
      sqlStr = sqlStr.replace(/SESSION_CONTEXT\s*\(\s*'[^']+'\s*\)/gi, "NULL");
      
      console.log('🚀 exec() will execute:', sqlStr.substring(0, 100) + '...')
      
      // Ensure we have a connection
      await this.ensureDBC()
      
      if (!this.dbc) {
        // Maybe the connection is stored somewhere else
        console.log('❌ No this.dbc found, trying to acquire from pool...')
        if (this.pool) {
          const connection = await this.pool.acquire()
          try {
            return new Promise((resolve, reject) => {
              connection.exec(sqlStr, [], (err, result) => {
                if (err) {
                  console.error('❌ Connection exec failed:', err.message)
                  reject(err)
                } else {
                  console.log('✅ Connection exec succeeded:', result)
                  resolve(result)
                }
              })
            })
          } finally {
            await this.pool.release(connection)
          }
        } else {
          throw new Error('No database connection or pool available')
        }
      }
      
      // Execute SQL query using callback-based API
      return new Promise((resolve, reject) => {
        this.dbc.exec(sqlStr, [], (err, result) => {
          if (err) {
            console.error('❌ this.dbc exec failed:', err.message)
            reject(err)
          } else {
            console.log('✅ this.dbc exec succeeded:', result)
            resolve(result)
          }
        })
      })
    } catch (error) {
      console.error('❌ EXEC method error:', error.message)
      throw error
    }
  }

  async prepare(sql) {
    console.log('🔧 prepare() called with SQL length:', sql?.length);
    console.log('🔧 prepare() FULL SQL:', sql);
    
    // Convert SQL types before preparing
    let sqlStr = typeof sql === 'string' ? sql : String(sql);
    sqlStr = sqlStr.replace(/\bNVARCHAR\b/gi, 'VARCHAR');
    sqlStr = sqlStr.replace(/\bNVARCHAR2\b/gi, 'VARCHAR');
    sqlStr = sqlStr.replace(/\bNCLOB\b/gi, 'CLOB');
    sqlStr = sqlStr.replace(/SESSION_CONTEXT\s*\(\s*'LOCALE'\s*\)/gi, "'en'");
    sqlStr = sqlStr.replace(/SESSION_CONTEXT\s*\(\s*'[^']+'\s*\)/gi, "NULL");
    
    console.log('🔧 prepare() converted FULL SQL:', sqlStr);
    
    return {
      sql: sqlStr,
      run: async (values) => {
        console.log('🚀 PreparedStatement.run() called with values:', values)
        await this.ensureDBC()
        return new Promise((resolve, reject) => {
          this.dbc.exec(sqlStr, values || [], (err, result) => {
            if (err) {
              console.error('❌ PreparedStatement exec failed:', err.message)
              reject(err)
            } else {
              console.log('✅ PreparedStatement exec succeeded, returning:', { changes: this.dbc.changes || 0 })
              resolve({ changes: this.dbc.changes || 0 })
            }
          })
        })
      },
      all: async (values) => {
        console.log('🚀 PreparedStatement.all() called with values:', values)
        await this.ensureDBC()
        return new Promise((resolve, reject) => {
          this.dbc.exec(sqlStr, values || [], (err, result) => {
            if (err) {
              console.error('❌ PreparedStatement exec failed:', err.message)
              reject(err)
            } else {
              console.log('✅ PreparedStatement exec succeeded with rows:', result?.length || 0)
              resolve(result || [])
            }
          })
        })
      },
      get: async (values) => {
        const rows = await this.all(values)
        return rows?.[0]
      }
    }
  }

  // Override DELETE to use simple delete instead of deep_delete
  // deep_delete requires full model context which may not be available in all scenarios
  async onDELETE(req) {
    const { query } = req
    const sql = this.cqn2sql(query, req.user)
    return this.run(sql, query.DELETE)
  }

  // Transaction support
  async onBEGIN() {
    console.log('🔧 onBEGIN() called');
    return this.exec('BEGIN TRANSACTION')
  }

  async onCOMMIT() {
    console.log('🔧 onCOMMIT() called');
    return this.exec('COMMIT')
  }

  async onROLLBACK() {
    console.log('🔧 onROLLBACK() called');
    return this.exec('ROLLBACK')
  }

  // Health check
  async ping() {
    try {
      await this.run('SELECT 1 as ping')
      return true
    } catch (error) {
      return false
    }
  }

  // Override base class disconnect
  async disconnect() {
    if (this.pool) {
      await this.pool.clear()
    }
  }
}

module.exports = HDLREService
