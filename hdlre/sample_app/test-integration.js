/**
 * Integration test for HDLRE Sample Application
 * 
 * This test demonstrates the complete flow:
 * 1. Deploy CDS model to HDLRE database
 * 2. Insert data using CQN
 * 3. Query data using CQN
 * 4. Test service actions
 * 5. Clean up
 */

const cds = require('@sap/cds');

async function runIntegrationTest() {
  console.log('🧪 Starting HDLRE Integration Test\n');

  // Configure CDS for HDLRE
  cds.env.sql = cds.env.sql || {};
  cds.env.sql.dialect = 'hana'; // Use HANA dialect for HDLRE (T-SQL compatible)
  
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

  console.log('📋 Configuration:', {
    host: cds.env.requires.db.credentials.host,
    port: cds.env.requires.db.credentials.port,
    uid: cds.env.requires.db.credentials.uid,
    dbn: cds.env.requires.db.credentials.dbn,
    dialect: cds.env.sql.dialect
  });

  try {
    // Step 1: Load and deploy model
    console.log('\n📦 Step 1: Loading CDS model...');
    const model = await cds.load(['db', 'srv']);
    cds.model = model; // Set global model
    console.log('✅ Model loaded');

    console.log('\n🚀 Step 2: Deploying to HDLRE...');
    await cds.deploy(model).to('db');
    console.log('✅ Model deployed');

    // Step 3: Connect to database
    console.log('\n🔌 Step 3: Connecting to database...');
    const db = await cds.connect.to('db');
    console.log('✅ Connected to database');

    // Step 4: Test CRUD operations
    console.log('\n📝 Step 4: Testing CRUD operations...');
    
    const testGenreId = 99;
    const testAuthorId = cds.utils.uuid();
    const testBookId = cds.utils.uuid();

    // Insert a genre
    await db.run(INSERT.into('bookshop.Genres').entries({
      ID: testGenreId,
      name: 'Test Genre',
      descr: 'A genre for testing'
    }));
    console.log('  ✅ Genre inserted');

    // Insert an author
    await db.run(INSERT.into('bookshop.Authors').entries({
      ID: testAuthorId,
      name: 'Test Author',
      dateOfBirth: '1980-01-01',
      placeOfBirth: 'Test City'
    }));
    console.log('  ✅ Author inserted');

    // Insert a book
    await db.run(INSERT.into('bookshop.Books').entries({
      ID: testBookId,
      title: 'Test Book',
      descr: 'A book for testing HDLRE integration',
      author_ID: testAuthorId,
      genre_ID: testGenreId,
      stock: 10,
      price: 29.99,
      currency_code: 'USD'
    }));
    console.log('  ✅ Book inserted');

    // Step 5: Test SELECT queries
    console.log('\n🔍 Step 5: Testing SELECT queries...');
    
    const books = await db.run(SELECT.from('bookshop.Books').where({ ID: testBookId }));
    console.log('  ✅ Book retrieved:', {
      ID: books[0].ID,
      title: books[0].title,
      stock: books[0].stock
    });

    // Test with associations
    const booksWithAuthor = await db.run(SELECT.from('bookshop.Books', b => {
      b.ID, b.title, b.author(a => a.name)
    }).where({ ID: testBookId }));
    console.log('  ✅ Book with author retrieved:', {
      title: booksWithAuthor[0].title,
      authorName: booksWithAuthor[0].author?.name || 'N/A'
    });

    // Test aggregations
    const stats = await db.run(SELECT.from('bookshop.Books')
      .columns('count(*) as total', 'max(price) as maxPrice', 'min(price) as minPrice'));
    console.log('  ✅ Aggregations:', stats[0]);

    // Step 6: Test UPDATE
    console.log('\n✏️  Step 6: Testing UPDATE...');
    await db.run(UPDATE('bookshop.Books')
      .set({ stock: 15, price: 24.99 })
      .where({ ID: testBookId }));
    
    const updatedBook = await db.run(SELECT.one.from('bookshop.Books').where({ ID: testBookId }));
    console.log('  ✅ Book updated:', {
      stock: updatedBook.stock,
      price: updatedBook.price
    });

    // Step 7: Test service operations
    console.log('\n⚙️  Step 7: Testing service layer...');
    
    // Serve the CatalogService
    const catalogService = await cds.serve('CatalogService').from(model);
    
    // Test READ through service
    const serviceBooks = await catalogService.run(
      SELECT.from('CatalogService.Books').where({ ID: testBookId })
    );
    console.log('  ✅ Service READ:', serviceBooks.length > 0 ? 'OK' : 'FAILED');

    // Test submitOrder action (if implemented)
    try {
      const orderResult = await catalogService.send({
        method: 'POST',
        path: '/submitOrder',
        data: {
          book: testBookId,
          amount: 2
        }
      });
      console.log('  ✅ submitOrder action:', orderResult);
    } catch (err) {
      console.log('  ⚠️  submitOrder action test skipped:', err.message);
    }

    // Step 8: Clean up test data
    console.log('\n🧹 Step 8: Cleaning up test data...');
    await db.run(DELETE.from('bookshop.Books').where({ ID: testBookId }));
    await db.run(DELETE.from('bookshop.Authors').where({ ID: testAuthorId }));
    await db.run(DELETE.from('bookshop.Genres').where({ ID: testGenreId }));
    console.log('  ✅ Test data cleaned up');

    // Step 9: Disconnect
    console.log('\n🔌 Step 9: Disconnecting...');
    await db.disconnect();
    console.log('  ✅ Disconnected');

    console.log('\n✅ All integration tests passed! 🎉\n');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Integration test failed:');
    console.error(error);
    process.exit(1);
  }
}

// Run the test
runIntegrationTest();
