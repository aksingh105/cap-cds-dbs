/**
 * CQN to SQL converter for HDLRE (SAP IQ)
 * Extends the base CQN2SQL class with SAP IQ specific SQL generation
 */

const { SQLService } = require('@cap-js/db-service')

class CQN2HDLRE extends SQLService.CQN2SQL {
  
  /**
   * Override expr to handle SAP IQ limitation with LIMIT in scalar subqueries
   * SAP IQ doesn't support LIMIT/TOP in scalar subqueries (subqueries used as column expressions)
   */
  expr(x) {
    // If this is a SELECT expression (scalar subquery), we need to remove LIMIT
    if (x && typeof x === 'object' && 'SELECT' in x) {
      const originalLimit = x.SELECT.limit
      const originalOne = x.SELECT.one
      
      try {
        // Temporarily remove limit to prevent LIMIT from being added in scalar subquery
        x.SELECT.limit = undefined
        x.SELECT.one = undefined
        
        // Call parent expr which will render the SELECT
        return super.expr(x)
      } finally {
        // Restore original values
        x.SELECT.limit = originalLimit
        x.SELECT.one = originalOne
      }
    }
    
    return super.expr(x)
  }
  
  /**
   * Override SELECT_expand to disable object mode (json_insert/jsonb_insert)
   * SAP IQ doesn't support these JSON functions, so we always use simple column selection
   */
  SELECT_expand(q, sql) {
    // For SAP IQ, always use simple mode - no JSON wrapping
    // This prevents json_insert/jsonb_insert from being used
    if (!('elements' in q)) return sql

    const SELECT = q.SELECT
    if (!SELECT.columns) return sql

    const isRoot = SELECT.expand === 'root'
    
    // Always use simple column mode for SAP IQ
    const cols = SELECT.columns.map(x => {
      const name = this.column_name(x)
      const escaped = `${name.replace(/"/g, '""')}`
      return `${this.output_converter4(x.element, this.quote(name))} AS "${escaped}"`
    }).flat()

    // SAP IQ requires an alias for subqueries in FROM clause
    // Add LIMIT to outer query (removed from inner by SELECT override)
    let outerLimit = ''
    if (SELECT.limit !== undefined) {
      outerLimit = ` LIMIT ${SELECT.limit.rows?.val ?? SELECT.limit}`
    } else if (SELECT.one) {
      outerLimit = ' LIMIT 1'
    }
    
    return `SELECT ${cols} FROM (${sql}) AS _SUBQ${outerLimit}`
  }
  
  /**
   * Override to avoid PostgreSQL-specific JSON functions for bulk inserts
   * SAP IQ doesn't support json_array_elements or ->> operators
   */
  managed_extract(name, element, converter) {
    const { UPSERT, INSERT } = this.cqn
    
    // For SAP IQ, avoid PostgreSQL JSON operators
    // Use array index for rows, or key for entries
    const extract = !(INSERT?.entries || UPSERT?.entries) && (INSERT?.rows || UPSERT?.rows)
      ? `?` // Will be replaced with actual values
      : `?` // For entries, also use placeholders
    const sql = converter?.(extract) || extract
    return { extract, sql }
  }

  /**
   * Override INSERT to use simple VALUES syntax instead of JSON functions
   */
  INSERT(q) {
    const { INSERT } = q
    
    // Handle entries (single or multiple objects)
    if (INSERT.entries && INSERT.entries.length > 0) {
      const alias = INSERT.into.as
      const entity = this.name(q._target?.name || INSERT.into.ref[0], q)
      const target = q._target
      const elements = target?.elements || {}
      
      // Get columns from first entry
      const columns = Object.keys(INSERT.entries[0])
      
      // Build VALUES clauses for all entries with literal values
      const valueClauses = INSERT.entries.map(entry => {
        const values = columns.map((col) => {
          const value = entry[col]
          const element = elements[col]
          
          // Convert to SQL literal (not parameter placeholder)
          if (value === null || value === undefined) return 'NULL'
          
          // Check if this is a UUID/String column
          const isString = element && (
            element.type === 'cds.UUID' ||
            element.type === 'cds.String' ||
            element.type?.startsWith('cds.String') ||
            element.type === 'cds.LargeString' ||
            element.type?.includes('VARCHAR') ||
            element.type?.includes('CHAR')
          )
          
          // Check if this is a datetime/timestamp column
          const isDateTime = element && (
            element.type === 'cds.DateTime' ||
            element.type === 'cds.Timestamp' ||
            element.type === 'cds.Date' ||
            element.type === 'cds.Time' ||
            element.type?.includes('TIMESTAMP') ||
            element.type?.includes('DATETIME')
          )
          
          // Numbers - check if they should be strings (UUIDs, etc.)
          if (typeof value === 'number') {
            // If target is a string column, convert number to string
            if (isString) {
              return `'${String(value)}'`
            }
            return String(value)
          }
          
          if (typeof value === 'boolean') return value ? '1' : '0'
          
          // DateTime values - format for SAP IQ
          if (isDateTime && typeof value === 'string') {
            // Convert ISO 8601 format to SAP IQ format: YYYY-MM-DD HH:MM:SS.mmm
            let formatted = value.replace('T', ' ').replace('Z', '')
            const dotIndex = formatted.lastIndexOf('.')
            if (dotIndex > 0) {
              const fractional = formatted.substring(dotIndex + 1)
              if (fractional.length > 3) {
                formatted = formatted.substring(0, dotIndex + 4)
              }
            }
            return `'${formatted}'`
          }
          
          // String values - escape single quotes
          return `'${String(value).replace(/'/g, "''")}'`
        })
        return `(${values.join(',')})`
      }).join(',\n')
      
      return (this.sql = `INSERT INTO ${this.quote(entity)}${alias ? ' as ' + this.quote(alias) : ''} (${columns.map(c => this.quote(c))}) VALUES ${valueClauses}`)
    }
    
    // If we have multiple rows, build a simple multi-row VALUES statement with literal values
    if (INSERT.rows && INSERT.rows.length > 0) {
      const alias = INSERT.into.as
      const entity = this.name(q._target?.name || INSERT.into.ref[0], q)
      const columns = INSERT.columns || Object.keys(INSERT.rows[0])
      
      // Get column types from target entity to properly format values
      const target = q._target
      const elements = target?.elements || {}
      
      // Build VALUES clauses for all rows with literal values
      const valueClauses = INSERT.rows.map(row => {
        const values = columns.map((col, idx) => {
          const value = row[idx]
          const element = elements[col]
          
          // Convert to SQL literal (not parameter placeholder)
          if (value === null || value === undefined) return 'NULL'
          
          // Check if this is a UUID/String column
          const isString = element && (
            element.type === 'cds.UUID' ||
            element.type === 'cds.String' ||
            element.type?.startsWith('cds.String') ||
            element.type === 'cds.LargeString' ||
            element.type?.includes('VARCHAR') ||
            element.type?.includes('CHAR')
          )
          
          // Check if this is a datetime/timestamp column
          const isDateTime = element && (
            element.type === 'cds.DateTime' ||
            element.type === 'cds.Timestamp' ||
            element.type === 'cds.Date' ||
            element.type === 'cds.Time' ||
            element.type?.includes('TIMESTAMP') ||
            element.type?.includes('DATETIME')
          )
          
          // Numbers - check if they should be strings (UUIDs, etc.)
          if (typeof value === 'number') {
            // If target is a string column, convert number to string
            if (isString) {
              return `'${String(value)}'`
            }
            return String(value)
          }
          
          if (typeof value === 'boolean') return value ? '1' : '0'
          
          // DateTime values - format for SAP IQ
          if (isDateTime && typeof value === 'string') {
            // Convert ISO 8601 format to SAP IQ format: YYYY-MM-DD HH:MM:SS.mmm
            // Remove 'Z' and 'T', keep fractional seconds to 3 digits
            let formatted = value.replace('T', ' ').replace('Z', '')
            // Truncate fractional seconds to 3 digits if longer
            const dotIndex = formatted.lastIndexOf('.')
            if (dotIndex > 0) {
              const fractional = formatted.substring(dotIndex + 1)
              if (fractional.length > 3) {
                formatted = formatted.substring(0, dotIndex + 4)
              }
            }
            return `'${formatted}'`
          }
          
          // String values - escape single quotes
          return `'${String(value).replace(/'/g, "''")}'`
        })
        return `(${values.join(',')})`
      }).join(',\n')
      
      return (this.sql = `INSERT INTO ${this.quote(entity)}${alias ? ' as ' + this.quote(alias) : ''} (${columns.map(c => this.quote(c))}) VALUES ${valueClauses}`)
    }
    
    // For entries or single row, use default implementation
    return super.INSERT(q)
  }

  /**
   * Override SELECT to handle LIMIT positioning for SAP IQ
   * SAP IQ doesn't support LIMIT in subqueries, so we remove it and let SELECT_expand add it
   */
  SELECT(q) {
    const SELECT = q.SELECT
    const hasExpand = 'elements' in q && SELECT?.columns
    
    // If this query will be wrapped by SELECT_expand, temporarily remove LIMIT
    // SELECT_expand will add it to the outer query
    if (hasExpand && (SELECT?.limit !== undefined || SELECT?.one)) {
      const originalLimit = SELECT.limit
      const originalOne = SELECT.one
      
      try {
        SELECT.limit = undefined
        SELECT.one = undefined
        return super.SELECT(q)
      } finally {
        SELECT.limit = originalLimit
        SELECT.one = originalOne
      }
    }
    
    return super.SELECT(q)
  }

  /**
   * Override orderBy to remove COLLATE NOCASE which SAP IQ doesn't support
   * SAP IQ does not support the COLLATE clause in ORDER BY
   */
  orderBy(orderBy, localized) {
    return orderBy.map(c => {
      // Build order by expression without COLLATE
      const expr = this.expr(c)
      const sort = c.sort?.toLowerCase() === 'desc' || c.sort === -1 ? ' DESC' : ' ASC'
      const o = expr + sort
      
      // Add NULLS clause if specified
      if (c.nulls) return o + ' NULLS ' + (c.nulls.toLowerCase() === 'first' ? 'FIRST' : 'LAST')
      return o
    })
  }

  /**
   * SAP IQ specific type mappings
   */
  static TypeMap = {
    ...SQLService.CQN2SQL.TypeMap,
    // SAP IQ uses VARCHAR instead of NVARCHAR
    UUID: () => `VARCHAR(36)`,
    String: e => `VARCHAR(${e.length || 5000})`,
    LargeString: () => `CLOB`,
    Binary: e => `VARBINARY(${e.length || 5000})`,
    LargeBinary: () => `BLOB`,
    Boolean: () => `TINYINT`,
    UInt8: () => `SMALLINT`,
    Int16: () => `SMALLINT`,
    Int32: () => `INTEGER`,
    Int64: () => `BIGINT`,
    Integer: () => `INTEGER`,
    Integer64: () => `BIGINT`,
    Decimal: e => `DECIMAL(${e.precision || 38},${e.scale || 0})`,
    Double: () => `DOUBLE`,
    Float: () => `REAL`,
    Date: () => `DATE`,
    Time: () => `TIME`,
    DateTime: () => `TIMESTAMP`,
    Timestamp: () => `TIMESTAMP`,
    
    // HANA types - map to SAP IQ equivalents
    'cds.hana.TINYINT': () => `SMALLINT`,
    'cds.hana.SMALLINT': () => `SMALLINT`,
    'cds.hana.INTEGER': () => `INTEGER`,
    'cds.hana.BIGINT': () => `BIGINT`,
    'cds.hana.REAL': () => `REAL`,
    'cds.hana.DOUBLE': () => `DOUBLE`,
    'cds.hana.DECIMAL': e => `DECIMAL(${e.precision || 38},${e.scale || 0})`,
    'cds.hana.VARCHAR': e => `VARCHAR(${e.length || 5000})`,
    'cds.hana.NVARCHAR': e => `VARCHAR(${e.length || 5000})`,
    'cds.hana.CLOB': () => `CLOB`,
    'cds.hana.BINARY': e => `VARBINARY(${e.length || 5000})`,
    'cds.hana.BLOB': () => `BLOB`,
    'cds.hana.DATE': () => `DATE`,
    'cds.hana.TIME': () => `TIME`,
    'cds.hana.TIMESTAMP': () => `TIMESTAMP`,
  }

  /**
   * SAP IQ reserved words
   */
  static ReservedWords = {
    ...SQLService.CQN2SQL.ReservedWords,
    // Add SAP IQ specific reserved words if needed
  }
}

module.exports = CQN2HDLRE
