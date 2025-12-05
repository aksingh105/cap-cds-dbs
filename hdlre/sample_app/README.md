# HDLRE Sample Application

A sample CAP (Cloud Application Programming) application demonstrating integration with SAP HANA Data Lake Relational Engine (HDLRE).

## Overview

This sample application showcases a bookshop service built with SAP CAP framework, using HDLRE as the database backend. It demonstrates:

- **CDS Data Modeling**: Entity definitions for Books, Authors, Genres, and Orders
- **Service Exposure**: Public catalog service and administrative service
- **CRUD Operations**: Full create, read, update, and delete operations via OData
- **Database Integration**: Native HDLRE connectivity using `@cap-js/hdlre`
- **Service Actions**: Custom business logic implementation

## Architecture

```
sample_app/
├── db/                     # Data model
│   ├── schema.cds         # Entity definitions
│   └── data/              # Initial data (CSV files)
├── srv/                    # Service layer
│   ├── catalog-service.cds # Public catalog service (read-only)
│   ├── admin-service.cds  # Admin service (full CRUD)
│   └── catalog-service.js # Custom service handlers
├── server.js              # Application entry point
├── deploy.js              # Database deployment script
└── setup_env.sh           # Environment configuration
```

## Data Model

### Entities

- **Books**: Book catalog with title, description, price, stock, and relationships to Authors and Genres
- **Authors**: Author information including biographical details
- **Genres**: Book categories/classifications
- **Orders**: Customer orders with order items
- **OrderItems**: Individual line items in orders

## Services

### Catalog Service (`/browse`)
Read-only public API for browsing the bookshop:
- **Books**: Browse books with author names
- **Authors**: View author information
- **Genres**: Browse book categories
- **Actions**: `submitOrder` - Submit book orders
- **Functions**: `getBooksByGenre` - Query books by genre

### Admin Service (`/admin`)
Full CRUD operations for administrative tasks:
- **Books**: Manage book catalog
- **Authors**: Manage author records
- **Genres**: Manage genres
- **Orders**: View and manage orders
- **OrderItems**: Manage order line items

## Prerequisites

1. **Node.js**: Version 18 or higher
2. **SAP IQ Server**: Running HDLRE database instance
3. **SAP IQ Client Libraries**: IQ 17.2 client libraries installed
4. **Environment Variables**: HDLRE connection credentials

## Setup

### 1. Configure Environment

Edit `setup_env.sh` with your HDLRE connection details:

```bash
export HDLRE_HOST=your-server.example.com
export HDLRE_PORT=2638
export HDLRE_USER=your-username
export HDLRE_PASSWORD=your-password
export HDLRE_DATABASE=your-database

export IQDIR17=/path/to/iq-client/IQ-17_2
export IQ_DBCAPI_DIR=/path/to/iq-client/IQ-17_2/lib64
export LD_LIBRARY_PATH=$IQ_DBCAPI_DIR:$LD_LIBRARY_PATH
```

Then source the environment:

```bash
source ./setup_env.sh
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Deploy Database Schema

Deploy the CDS model to HDLRE and load initial data:

```bash
npm run deploy
```

This will:
- Create database tables from CDS entities
- Load sample data from CSV files
- Set up database relationships

## Running the Application

### Start the Server

```bash
npm start
```

The application will be available at:
- **Local**: http://localhost:4004
- **Service Index**: http://localhost:4004/
- **Catalog Service**: http://localhost:4004/browse
- **Admin Service**: http://localhost:4004/admin

### Development Mode (with auto-reload)

```bash
npm run watch
```

## Testing

### Integration Test

Test the HDLRE integration with basic database operations:

```bash
npm run test:integration
```

This test demonstrates:
- Database connectivity to HDLRE
- Basic SQL operations (CREATE, INSERT, SELECT, DELETE)
- Data type handling
- Connection management

### End-to-End Test

Test basic HDLRE operations with raw SQL:

```bash
npm run test:e2e
```

This test demonstrates:
- Direct SQL table creation
- INSERT/SELECT/DELETE operations
- Aggregation queries (COUNT, MAX, MIN)
- Proper timestamp handling for HDLRE

## API Endpoints

### Catalog Service (Public)

```
GET  /browse/Books              # List all books
GET  /browse/Books({id})        # Get book details
GET  /browse/Authors            # List all authors
GET  /browse/Genres             # List all genres
POST /browse/submitOrder        # Submit a book order
GET  /browse/getBooksByGenre    # Get books by genre
```

### Admin Service (Administrative)

```
GET    /admin/Books             # List books
POST   /admin/Books             # Create book
PATCH  /admin/Books({id})       # Update book
DELETE /admin/Books({id})       # Delete book
GET    /admin/Orders            # List orders
GET    /admin/OrderItems        # List order items
```

### Metadata

```
GET /$metadata                  # OData service metadata
```

## Configuration

### CDS Configuration (package.json)

The application uses the following CDS configuration:

- **Database Kind**: `hdlre`
- **Implementation**: `@cap-js/hdlre`
- **SQL Dialect**: `hana` (T-SQL compatible)
- **Lean Draft**: Enabled (required for HDLRE)

### Connection Pooling

Connection details are managed through environment variables, allowing easy switching between development, staging, and production environments.

## Troubleshooting

### Connection Issues

If you encounter connection errors:

1. **Verify HDLRE server is running**:
   ```bash
   telnet $HDLRE_HOST $HDLRE_PORT
   ```

2. **Check environment variables**:
   ```bash
   echo $HDLRE_HOST
   echo $IQ_DBCAPI_DIR
   echo $LD_LIBRARY_PATH
   ```

3. **Verify client library path**:
   ```bash
   ls -la $IQ_DBCAPI_DIR
   ```

### Deployment Failures

If deployment fails:

1. Ensure database user has CREATE TABLE permissions
2. Check SQL dialect is set to `hana`
3. Verify CSV data files match entity definitions
4. Review deployment logs for specific SQL errors

### Runtime Errors

- **"Module not found"**: Run `npm install`
- **"Cannot connect to database"**: Source `setup_env.sh`
- **"Permission denied"**: Check database user permissions

## Learn More

- [SAP CAP Documentation](https://cap.cloud.sap/)
- [@cap-js/hdlre Package](../README.md)
- [SAP IQ Documentation](https://help.sap.com/viewer/product/SAP_IQ/)

## License

Apache-2.0
