---
marp: true
theme: default
paginate: true
backgroundColor: #fff
---

# CAP HDLRE: Browser to Database
## How a Click Becomes a SQL Query

**SAP Cloud Application Programming Model**
**with HANA Data Lake Relational Engine**

---

# Overview

```
🖱️ Browser Click
      ↓
🌐 HTTP Request
      ↓
⚙️ CDS Runtime
      ↓
📝 CQN Query
      ↓
🔄 SQL Translation
      ↓
🗄️ SAP IQ Database
```

---

# Step 1: Browser Request

**User clicks:** `http://localhost:4004/browse/Books`

```
GET /browse/Books HTTP/1.1
Host: localhost:4004
Accept: application/json
```

**Route registered from CDS service definition:**
```cds
service CatalogService @(path: '/browse') {
  @readonly entity Books as projection on bookshop.Books;
}
```

---

# Step 2: OData Protocol Adapter

**URL Parsing Example:**
```
/browse/Books?$filter=price gt 10&$orderby=title&$top=10
```

**Extracts:**
| Parameter | Value |
|-----------|-------|
| Service | CatalogService |
| Entity | Books |
| Filter | price gt 10 |
| Order By | title |
| Limit | 10 |

---

# Step 3: CQN Query Object

**CDS Query Notation (CQN)** - Database-agnostic query representation

```javascript
{
  SELECT: {
    from: { ref: ['CatalogService.Books'] },
    columns: ['*'],
    where: [
      { ref: ['price'] }, 
      '>', 
      { val: 10 }
    ],
    orderBy: [{ ref: ['title'], sort: 'asc' }],
    limit: { rows: { val: 10 } }
  }
}
```

---

# Step 4: Service Handlers

**catalog-service.js** - Custom business logic hooks

```javascript
// Before handler - logging, validation
this.before('READ', 'Books', async (req) => {
  console.log('📖 Reading books:', req.query);
});

// After handler - computed fields
this.after('READ', 'Books', (books) => {
  books.forEach(book => {
    book.availability = book.stock > 0 
      ? 'In Stock' : 'Out of Stock';
  });
});
```

---

# Step 5: HDLREService

**HDLREService.js** - Database service layer

```javascript
async run(sql, values = []) {
  // Detects CQN object
  if (typeof sql === 'object') {
    // Delegates to parent SQLService
    // which calls CQN2SQL translator
    return super.run(sql, values);
  }
}
```

**Key Responsibilities:**
- Connection pooling
- Transaction management  
- Query execution

---

# Step 6: CQN to SQL Translation

**CQN2HDLRE** - SAP IQ specific SQL generation

| CQN Input | SQL Output |
|-----------|------------|
| `{ ref: ['ID'] }` | `"ID"` |
| `{ val: 10 }` | `?` (parameter) |
| `limit: { rows: 10 }` | `LIMIT 10` |

**Generated SQL:**
```sql
SELECT "ID", "title", "price", "author_ID" 
FROM "bookshop_Books" 
WHERE "price" > ? 
ORDER BY "title" ASC 
LIMIT 10
```

---

# Step 7: SAP IQ Adaptations

**cqn2sql-hdlre.js** handles SAP IQ limitations:

| HANA/Standard | SAP IQ Equivalent |
|---------------|-------------------|
| `NVARCHAR(100)` | `VARCHAR(100)` |
| `NCLOB` | `CLOB` |
| `SESSION_CONTEXT('LOCALE')` | `'en'` |
| `COLLATE NOCASE` | *(removed)* |
| `LIMIT` in subqueries | *(moved to outer)* |
| `Boolean` | `TINYINT` (0/1) |

---

# Step 8: Query Execution

**@sap/iq-client** - Native SAP IQ driver

```javascript
// Connection from pool
const connection = await pool.acquire();

// Execute prepared statement
connection.exec(
  'SELECT "ID", "title" FROM "bookshop_Books" WHERE "price" > ?',
  [10],  // Parameter values
  (err, rows) => {
    // rows = [{ ID: '...', title: 'Book 1' }, ...]
  }
);
```

---

# Step 9: Result Transformation

**Raw Database Result:**
```javascript
[
  { ID: 'uuid-1', title: 'Wuthering Heights', price: 11.11, stock: 5 },
  { ID: 'uuid-2', title: 'Jane Eyre', price: 12.34, stock: 0 }
]
```

**After Service Handler:**
```javascript
[
  { ID: 'uuid-1', title: 'Wuthering Heights', price: 11.11, 
    availability: 'In Stock' },
  { ID: 'uuid-2', title: 'Jane Eyre', price: 12.34, 
    availability: 'Out of Stock' }
]
```

---

# Step 10: JSON Response

**OData JSON Format:**

```json
{
  "@odata.context": "$metadata#Books",
  "value": [
    { 
      "ID": "uuid-1", 
      "title": "Wuthering Heights", 
      "price": 11.11, 
      "availability": "In Stock" 
    },
    { 
      "ID": "uuid-2", 
      "title": "Jane Eyre", 
      "price": 12.34, 
      "availability": "Out of Stock" 
    }
  ]
}
```

---

# Complete Architecture

```
┌─────────────────────────────────────────────────────┐
│  Browser: GET /browse/Books                         │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  CDS Server (Express.js)                            │
│  • Route matching: /browse → CatalogService         │
│  • OData parsing                                    │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  Service Layer                                      │
│  • Before/After handlers                            │
│  • Business logic                                   │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  HDLREService                                       │
│  • Connection pooling                               │
│  • CQN → SQL via CQN2HDLRE                          │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  SAP IQ Database                                    │
│  • Execute SQL                                      │
│  • Return rows                                      │
└─────────────────────────────────────────────────────┘
```

---

# Key Components

| File | Purpose |
|------|---------|
| **cds-plugin.js** | Auto-registers HDLRE adapter |
| **HDLREService.js** | Connection & query management |
| **cqn2sql-hdlre.js** | SAP IQ SQL dialect |
| **utils.js** | Cloud Foundry credentials |
| **catalog-service.cds** | Service definition |
| **catalog-service.js** | Business logic |

---

# Benefits of This Architecture

✅ **Database Agnostic** - CQN works with any adapter

✅ **Type Safety** - CDS models ensure data integrity

✅ **Connection Pooling** - Efficient resource usage

✅ **OData Compliance** - Standard REST API

✅ **Extensible** - Easy to add before/after handlers

✅ **Cloud Ready** - Works with VCAP_SERVICES

---

# Thank You!

**Resources:**
- [SAP CAP Documentation](https://cap.cloud.sap/)
- [@cap-js/hdlre Package](../README.md)
- [Sample Application](../README.md)

**Questions?**

