using { bookshop } from '../db/schema';

/**
 * Catalog Service - Public API for browsing books
 */
service CatalogService @(path: '/browse') {
  
  /**
   * Books entity for browsing
   * Read-only access with author name expanded
   */
  @readonly 
  entity Books as projection on bookshop.Books {
    *,
    author.name as authorName
  } excluding { 
    createdBy, 
    modifiedBy 
  };

  /**
   * Authors entity for browsing
   */
  @readonly
  entity Authors as projection on bookshop.Authors;

  /**
   * Genres for categorization
   */
  @readonly
  entity Genres as projection on bookshop.Genres;

  /**
   * Action to submit a book order
   * Returns the remaining stock
   */
  action submitOrder (
    book: Books:ID, 
    amount: Integer
  ) returns {
    stock: Integer;
  };

  /**
   * Function to get books by genre
   */
  function getBooksByGenre(genreId: Integer) returns array of Books;

  /**
   * Event emitted when a book is ordered
   */
  event OrderedBook {
    book: Books:ID;
    amount: Integer;
    buyer: String;
  }
}
