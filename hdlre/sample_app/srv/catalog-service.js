const cds = require('@sap/cds');

module.exports = async function() {
  const { Books, Authors, Genres } = this.entities;

  /**
   * Implementation of submitOrder action
   */
  this.on('submitOrder', async (req) => {
    const { book, amount } = req.data;
    
    if (!book || !amount || amount <= 0) {
      return req.error(400, 'Invalid order parameters');
    }

    // Get current book stock
    const bookData = await SELECT.one.from(Books).where({ ID: book });
    
    if (!bookData) {
      return req.error(404, `Book with ID ${book} not found`);
    }

    if (bookData.stock < amount) {
      return req.error(409, `Not enough stock. Available: ${bookData.stock}`);
    }

    // Reduce stock
    const newStock = bookData.stock - amount;
    await UPDATE(Books).set({ stock: newStock }).where({ ID: book });

    // Emit event
    await this.emit('OrderedBook', {
      book,
      amount,
      buyer: req.user.id || 'anonymous'
    });

    return { stock: newStock };
  });

  /**
   * Implementation of getBooksByGenre function
   */
  this.on('getBooksByGenre', async (req) => {
    const { genreId } = req.data;
    
    if (!genreId) {
      return req.error(400, 'Genre ID is required');
    }

    return await SELECT.from(Books).where({ genre_ID: genreId });
  });

  /**
   * Before READ handler to log queries
   */
  this.before('READ', 'Books', async (req) => {
    console.log('📖 Reading books with query:', JSON.stringify(req.query, null, 2));
  });

  /**
   * After READ handler to add computed fields
   */
  this.after('READ', 'Books', (books) => {
    if (!books) return;
    
    const booksArray = Array.isArray(books) ? books : [books];
    
    booksArray.forEach(book => {
      if (book.stock !== undefined) {
        book.availability = book.stock > 0 ? 'In Stock' : 'Out of Stock';
      }
    });
  });

  console.log('✅ CatalogService initialized');
};
